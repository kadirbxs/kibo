import { describe, expect, it } from 'vitest';

// Faz 0 duman testi: motorun dayanacağı Türkçe harf davranışlarını sabitler.
describe('Türkçe büyük/küçük harf', () => {
	it('varsayılan toLowerCase İ harfini iki karaktere böler (kaçınılacak tuzak)', () => {
		expect('İ'.toLowerCase().length).toBe(2);
	});

	it('tr yerel ayarı İ/ı dönüşümlerini doğru yapar', () => {
		expect('İSTANBUL'.toLocaleLowerCase('tr')).toBe('istanbul');
		expect('IŞIK'.toLocaleLowerCase('tr')).toBe('ışık');
		expect('iğne'.toLocaleUpperCase('tr')).toBe('İĞNE');
	});

	it('NFC normalizasyonu birleşik ve ayrık biçimleri eşitler', () => {
		const decomposed = 'ş'; // s + birleştirici çengel
		expect(decomposed.normalize('NFC')).toBe('ş');
	});
});
