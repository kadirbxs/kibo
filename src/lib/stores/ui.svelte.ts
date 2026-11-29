// Geçici arayüz durumu (kalıcı değil).
export const ui = $state({
	/** Komut paleti açık mı (Header düğmesi ve Ctrl+K kullanır). */
	paletteOpen: false,
	/** Test dili seçici açık mı (mod çubuğu, komut paleti, ayarlar sayfası açar). */
	langPickerOpen: false
});

export function openPalette(): void {
	ui.paletteOpen = true;
}

export function closePalette(): void {
	ui.paletteOpen = false;
}

export function openLanguagePicker(): void {
	ui.langPickerOpen = true;
}

export function closeLanguagePicker(): void {
	ui.langPickerOpen = false;
}
