import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// GitHub Pages: repo adı `<kullanıcı>.github.io` ise BASE_PATH boş kalır,
// başka bir repo adıysa CI `BASE_PATH=/<repo>` verir.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	// PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY istemciye girer (herkese açık anahtarlar; RLS korur).
	envPrefix: ['VITE_', 'PUBLIC_'],
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({
				pages: 'build',
				assets: 'build',
				// Yalnızca dinamik rotalar (/u/[username] vb.) için SPA yedeği.
				fallback: '404.html',
				precompress: false,
				strict: true
			}),
			paths: { base }
		})
	],
	test: {
		include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts']
	}
});
