<!--
	Sonuç ekranında çevrim içi (sunucu doğrulamalı) sonuç şeridi: doğrulanıyor / doğrulandı ✓ /
	inceleniyor / işaretlendi, yeni doğrulanmış PB, XP, seviye atlama, sıra (genel + ülke).
	Yerel sonuç ve yerel PB bundan bağımsızdır.
-->
<script lang="ts">
	import { fmt, type Dict } from '#lib/i18n/index.ts';
	import type { SubmitResultResponse } from '#lib/supabase/contracts.ts';
	import { LEADERBOARD_MIN_VERIFIED } from '#lib/supabase/boards.ts';
	import { formatRank, leveledUp, verifyErrorKey, type VerifyState } from '#lib/supabase/ranked.ts';
	import { countryFlag, countryName } from '#lib/supabase/countries.ts';

	let {
		t,
		lang,
		state,
		res = null,
		ranks = null,
		prevLevel = null,
		country = null,
		notRanked = false,
		onsignin
	}: {
		t: Dict;
		lang: string;
		state: VerifyState | null;
		res?: SubmitResultResponse | null;
		ranks?: { global: number | null; country: number | null } | null;
		prevLevel?: number | null;
		country?: string | null;
		/** Girişli, dereceli ayar ama jeton alınamadı: hata kodu (false → yok). */
		notRanked?: string | false;
		/** Girişsiz + backend açık: "sıralamaya girmek için giriş yap". */
		onsignin?: () => void;
	} = $props();

	const V = $derived(t.account.verify);

	function notRankedText(code: string): string {
		if (code === 'timeout') return V.notRankedTimeout;
		if (code === 'rate_limited') return V.notRankedRateLimited;
		if (code === 'network' || code === 'offline') return V.notRanked;
		return fmt(V.notRankedServer, { code });
	}
	const status = $derived(state?.kind === 'done' ? state.status : null);
</script>

{#if state || notRanked || onsignin}
	<div
		class="verify"
		class:verified={status === 'verified'}
		class:bad={status === 'flagged' || state?.kind === 'error'}
		role="status"
		aria-live="polite"
		aria-label={V.label}
	>
		{#if state?.kind === 'pending'}
			<span class="chip pending"><span class="spin" aria-hidden="true"></span>{V.pending}</span>
		{:else if state?.kind === 'done'}
			<span class="chip {state.status}" title={V[`${state.status}Hint`]}>
				{#if state.status === 'verified'}<span aria-hidden="true">✓</span>{/if}
				{V[state.status]}
			</span>
			{#if res && state.status === 'verified'}
				{#if res.isPb}<span class="chip pb">{V.newPb}</span>{/if}
				{#if res.xpGained > 0}<span class="xp">{fmt(V.xp, { n: res.xpGained })}</span>{/if}
				{#if leveledUp(prevLevel, res.level)}
					<span class="chip level">{fmt(V.levelUp, { n: res.level })}</span>
				{/if}
				{#if ranks?.global}
					<span class="rank">
						<b>{formatRank(ranks.global, lang)}</b>
						{V.rankGlobal}
					</span>
				{/if}
				{#if ranks?.country && country}
					<span class="rank">
						<b>{formatRank(ranks.country, lang)}</b>
						<span aria-hidden="true">{countryFlag(country)}</span>
						{countryName(country, lang)}
					</span>
				{/if}
				{#if !res.leaderboardEligible && res.verifiedTests < LEADERBOARD_MIN_VERIFIED}
					<span class="note">
						{fmt(V.eligibility, { n: LEADERBOARD_MIN_VERIFIED, done: res.verifiedTests })}
					</span>
				{/if}
			{:else}
				<span class="note">{V[`${state.status}Hint`]}</span>
			{/if}
		{:else if state?.kind === 'error'}
			<span class="note">{V[verifyErrorKey(state.code)]}</span>
		{:else if notRanked}
			<span class="note">{notRankedText(notRanked)}</span>
		{:else if onsignin}
			<button type="button" class="keycap sm" onclick={onsignin}>{t.leaderboard.signInCta}</button>
		{/if}
	</div>
{/if}

<style>
	.verify {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--sp-2) var(--sp-3);
		min-height: 2.5rem;
		padding: var(--sp-2) var(--sp-3);
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--text-dim) 10%, transparent);
		font-size: var(--fs-sm);
	}

	.verify.verified {
		background: color-mix(in srgb, var(--accent) 10%, transparent);
		box-shadow: inset 3px 0 0 var(--accent);
	}

	.verify.bad {
		box-shadow: inset 3px 0 0 var(--error);
	}

	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		height: 1.75rem;
		padding-inline: 0.65em;
		border-radius: var(--radius-sm);
		background: var(--surface);
		box-shadow: 0 2px 0 var(--keycap-edge);
		font-size: var(--fs-xs);
		font-weight: 600;
	}

	.chip.verified {
		background: var(--accent);
		color: var(--on-accent);
		box-shadow: 0 2px 0 color-mix(in srgb, var(--accent) 45%, var(--keycap-edge));
	}

	.chip.flagged {
		color: var(--error);
	}

	.chip.review {
		color: var(--accent-2);
	}

	.chip.pb,
	.chip.level {
		background: var(--accent-2);
		color: var(--bg);
		box-shadow: 0 2px 0 color-mix(in srgb, var(--accent-2) 45%, var(--keycap-edge));
	}

	.chip.pending {
		color: var(--text-dim);
	}

	.spin {
		width: 0.8em;
		height: 0.8em;
		border: 2px solid currentColor;
		border-inline-end-color: transparent;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	.xp {
		font-weight: 600;
		color: var(--accent);
		font-variant-numeric: tabular-nums;
	}

	.rank {
		color: var(--text-dim);
	}

	.rank b {
		color: var(--text);
		font-variant-numeric: tabular-nums;
	}

	.note {
		color: var(--text-dim);
	}
</style>
