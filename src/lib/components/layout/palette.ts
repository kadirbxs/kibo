// Komut paleti — saf yardımcılar (bulanık arama). Bileşenden ayrı, test edilebilir.

export interface Command {
	id: string;
	label: string;
	/** Sağda gösterilen ek bilgi (geçerli değer vb.). */
	detail?: string;
	/** Seçili seçenek işareti. */
	checked?: boolean;
	/** Ek arama kelimeleri (diğer dildeki ad vb.). */
	keywords?: string;
	run?: () => void;
	/** Varsa seçildiğinde alt liste açılır. */
	children?: () => Command[];
	/** Etkin öğe olduğunda çağrılır (ör. tema önizlemesi). */
	preview?: () => void;
}

const FOLD: Record<string, string> = {
	ı: 'i',
	ş: 's',
	ğ: 'g',
	ü: 'u',
	ö: 'o',
	ç: 'c',
	â: 'a',
	î: 'i',
	û: 'u'
};

/** Türkçe kurallarıyla küçült ve aksanları katla: 'İŞLEM' → 'islem'. */
export function fold(s: string): string {
	return s
		.normalize('NFC')
		.toLocaleLowerCase('tr')
		.replace(/[ışğüöçâîû]/g, (c) => FOLD[c] ?? c)
		.replace(/̇/g, '');
}

/** Tek bir parçanın metinde alt-dizi eşleşme puanı; eşleşmezse -1. */
function tokenScore(token: string, text: string): number {
	let score = 0;
	let ti = 0;
	let prev = -2;
	for (const ch of token) {
		const idx = text.indexOf(ch, ti);
		if (idx === -1) return -1;
		score += 1;
		if (idx === prev + 1) score += 3; // ardışık
		if (idx === 0 || /[\s:›/-]/.test(text[idx - 1])) score += 4; // kelime başı
		score -= Math.min(3, idx - ti) * 0.1; // boşluk cezası
		prev = idx;
		ti = idx + 1;
	}
	if (text.includes(token)) score += token.length * 2; // düz alt dizgi bonusu
	return score;
}

/** Sorgu metne uyuyorsa pozitif puan, uymuyorsa -1. Boş sorgu → 0. */
export function fuzzyScore(query: string, text: string): number {
	const tokens = fold(query).split(/\s+/).filter(Boolean);
	if (tokens.length === 0) return 0;
	const hay = fold(text);
	let total = 0;
	for (const tok of tokens) {
		const s = tokenScore(tok, hay);
		if (s < 0) return -1;
		total += s;
	}
	return total - hay.length * 0.01;
}

/** Komutları sorguya göre süzer ve sıralar (kararlı). */
export function filterCommands(cmds: Command[], query: string): Command[] {
	if (!query.trim()) return cmds;
	return cmds
		.map((c, i) => ({ c, i, s: fuzzyScore(query, `${c.label} ${c.keywords ?? ''}`) }))
		.filter((x) => x.s >= 0)
		.sort((a, b) => b.s - a.s || a.i - b.i)
		.map((x) => x.c);
}

/** Kök listeyi alt listelerle birlikte düzleştirir ('Tema › gece'). Arama için. */
export function flattenCommands(cmds: Command[]): Command[] {
	const out: Command[] = [];
	for (const c of cmds) {
		if (c.children) {
			out.push(c);
			const parent = c.label.replace(/…$/, '');
			for (const child of c.children()) {
				out.push({
					...child,
					id: `${c.id}/${child.id}`,
					label: `${parent} › ${child.label}`,
					keywords: `${c.keywords ?? ''} ${child.keywords ?? ''}`
				});
			}
		} else {
			out.push(c);
		}
	}
	return out;
}
