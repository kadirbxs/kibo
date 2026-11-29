-- Kibo — 6/7: Storage (avatarlar) ve Realtime (canlı yarış odaları, özel kanallar).
-- Supabase dışı (düz Postgres) ortamda şemalar yoksa sessizce atlanır.

-- ---------------------------------------------------------------- avatars bucket
-- Herkese açık okuma (public URL); yazma yalnız sahibine, tek nesne: `<uid>.webp`,
-- ≤ 100 KB, yalnız image/webp (istemci 256 px ≤ 60 KB üretir).
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage şeması yok — avatars atlandı';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 102400, array['image/webp'])
  on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  execute 'drop policy if exists avatars_read on storage.objects';
  execute $p$
    create policy avatars_read on storage.objects for select to anon, authenticated
      using (bucket_id = 'avatars')
  $p$;

  execute 'drop policy if exists avatars_insert_own on storage.objects';
  execute $p$
    create policy avatars_insert_own on storage.objects for insert to authenticated
      with check (
        bucket_id = 'avatars'
        and name = (select auth.uid())::text || '.webp'
        and coalesce(lower(metadata ->> 'mimetype'), 'image/webp') = 'image/webp'
      )
  $p$;

  execute 'drop policy if exists avatars_update_own on storage.objects';
  execute $p$
    create policy avatars_update_own on storage.objects for update to authenticated
      using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.webp')
      with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '.webp')
  $p$;

  execute 'drop policy if exists avatars_delete_own on storage.objects';
  execute $p$
    create policy avatars_delete_own on storage.objects for delete to authenticated
      using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.webp')
  $p$;
end
$$;

-- ---------------------------------------------------------------- Realtime yetkilendirmesi
-- İstemci `supabase.channel('room:ABC123', { config: { private: true } })` açar. Yalnız
-- room_players'ta olan kullanıcı o konuyu dinleyebilir / yayın + presence gönderebilir.
-- Dashboard → Realtime → Settings: "Allow public access" KAPALI olmalı (yalnız özel kanallar).
do $$
begin
  if to_regclass('realtime.messages') is null then
    raise notice 'realtime.messages yok — oda politikaları atlandı';
    return;
  end if;

  execute 'drop policy if exists room_members_receive on realtime.messages';
  execute $p$
    create policy room_members_receive on realtime.messages for select to authenticated
      using (
        realtime.messages.extension in ('broadcast', 'presence')
        and (select realtime.topic()) ~ '^room:[A-Z0-9]{6}$'
        and (select private.is_room_member(substr((select realtime.topic()), 6)))
      )
  $p$;

  execute 'drop policy if exists room_members_send on realtime.messages';
  execute $p$
    create policy room_members_send on realtime.messages for insert to authenticated
      with check (
        realtime.messages.extension in ('broadcast', 'presence')
        and (select realtime.topic()) ~ '^room:[A-Z0-9]{6}$'
        and (select private.is_room_member(substr((select realtime.topic()), 6)))
      )
  $p$;
end
$$;
