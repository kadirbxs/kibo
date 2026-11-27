<main>
	<h1>tuş<span>la</span></h1>
	<p class="tag">yazma hızı testi · yakında</p>
	<!-- prettier-ignore -->
	<p class="sample" aria-hidden="true"><span class="ok">harfi harfine yaz</span><span class="caret"></span><span class="rest">, hızını ölç, zayıf tuşlarını bul.</span></p>
</main>

<style>
	main {
		min-height: 100dvh;
		display: grid;
		place-content: center;
		gap: 0.75rem;
		padding: 1rem;
		text-align: center;
	}
	h1 {
		margin: 0;
		font-family: var(--font-mono);
		font-size: clamp(3rem, 12vw, 6rem);
		letter-spacing: -0.04em;
		font-weight: 700;
	}
	h1 span {
		color: var(--accent);
	}
	.tag {
		margin: 0;
		color: var(--text-dim);
		letter-spacing: 0.08em;
	}
	.sample {
		margin-top: 2rem;
		font-family: var(--font-mono);
		font-size: clamp(1rem, 3vw, 1.4rem);
	}
	.ok {
		color: var(--text);
	}
	.rest {
		color: var(--text-dim);
	}
	.caret {
		display: inline-block;
		width: 2px;
		height: 1.2em;
		vertical-align: text-bottom;
		background: var(--accent);
		animation: blink 1s steps(1) infinite;
	}
	@keyframes blink {
		50% {
			opacity: 0;
		}
	}
</style>
