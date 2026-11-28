// Geçici arayüz durumu (kalıcı değil).
export const ui = $state({
	/** Komut paleti açık mı (Header düğmesi ve Ctrl+K kullanır). */
	paletteOpen: false
});

export function openPalette(): void {
	ui.paletteOpen = true;
}

export function closePalette(): void {
	ui.paletteOpen = false;
}
