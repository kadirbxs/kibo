// Ülke listesi (ISO 3166-1 alfa-2) — saf TS. Adlar arayüz dilinde `Intl.DisplayNames` ile,
// bayraklar bölgesel gösterge emojisiyle (ek dosya yok). profiles.country CHECK: ^[A-Z]{2}$.

// prettier-ignore
export const COUNTRY_CODES: readonly string[] = [
	'AD','AE','AF','AG','AI','AL','AM','AO','AQ','AR','AS','AT','AU','AW','AX','AZ','BA','BB','BD','BE',
	'BF','BG','BH','BI','BJ','BL','BM','BN','BO','BQ','BR','BS','BT','BV','BW','BY','BZ','CA','CC','CD',
	'CF','CG','CH','CI','CK','CL','CM','CN','CO','CR','CU','CV','CW','CX','CY','CZ','DE','DJ','DK','DM',
	'DO','DZ','EC','EE','EG','EH','ER','ES','ET','FI','FJ','FK','FM','FO','FR','GA','GB','GD','GE','GF',
	'GG','GH','GI','GL','GM','GN','GP','GQ','GR','GS','GT','GU','GW','GY','HK','HM','HN','HR','HT','HU',
	'ID','IE','IL','IM','IN','IO','IQ','IR','IS','IT','JE','JM','JO','JP','KE','KG','KH','KI','KM','KN',
	'KP','KR','KW','KY','KZ','LA','LB','LC','LI','LK','LR','LS','LT','LU','LV','LY','MA','MC','MD','ME',
	'MF','MG','MH','MK','ML','MM','MN','MO','MP','MQ','MR','MS','MT','MU','MV','MW','MX','MY','MZ','NA',
	'NC','NE','NF','NG','NI','NL','NO','NP','NR','NU','NZ','OM','PA','PE','PF','PG','PH','PK','PL','PM',
	'PN','PR','PS','PT','PW','PY','QA','RE','RO','RS','RU','RW','SA','SB','SC','SD','SE','SG','SH','SI',
	'SJ','SK','SL','SM','SN','SO','SR','SS','ST','SV','SX','SY','SZ','TC','TD','TF','TG','TH','TJ','TK',
	'TL','TM','TN','TO','TR','TT','TV','TW','TZ','UA','UG','UM','US','UY','UZ','VA','VC','VE','VG','VI',
	'VN','VU','WF','WS','XK','YE','YT','ZA','ZM','ZW'
];

const CODE_SET = new Set(COUNTRY_CODES);

export function isCountryCode(code: unknown): code is string {
	return typeof code === 'string' && CODE_SET.has(code);
}

/** 'TR' → 🇹🇷 (iki bölgesel gösterge harfi). Geçersiz kodda boş dize. */
export function countryFlag(code: string | null | undefined): string {
	if (!code || !/^[A-Z]{2}$/.test(code)) return '';
	return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const namers = new Map<string, Intl.DisplayNames | null>();

function namer(locale: string): Intl.DisplayNames | null {
	let n = namers.get(locale);
	if (n === undefined) {
		try {
			n = new Intl.DisplayNames([locale, 'en'], { type: 'region', fallback: 'code' });
		} catch {
			n = null;
		}
		namers.set(locale, n);
	}
	return n;
}

/** Ülkenin arayüz dilindeki adı ('TR', 'tr' → 'Türkiye'); Intl yoksa kod. */
export function countryName(code: string, locale: string): string {
	try {
		return namer(locale)?.of(code) ?? code;
	} catch {
		return code;
	}
}

export interface CountryOption {
	code: string;
	name: string;
	flag: string;
}

/** Arama için sadeleştirme: aksan/büyük harf/Türkçe İ farkı yok. */
export function foldSearch(s: string): string {
	return s
		.replace(/[İI]/g, 'i')
		.replace(/ı/g, 'i')
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.trim();
}

/** Tüm ülkeler arayüz dilindeki ada göre sıralı. */
export function countryOptions(locale: string): CountryOption[] {
	const collator = new Intl.Collator(locale);
	return COUNTRY_CODES.map((code) => ({
		code,
		name: countryName(code, locale),
		flag: countryFlag(code)
	})).sort((a, b) => collator.compare(a.name, b.name));
}

/**
 * Arama: yerel ad, İngilizce ad ya da kod. Ad başında eşleşenler önce, sonra kelime başı,
 * sonra herhangi bir yerde. Boş sorguda liste aynen döner.
 */
export function searchCountries(
	options: CountryOption[],
	query: string,
	locale = 'en'
): CountryOption[] {
	const q = foldSearch(query);
	if (!q) return options;
	const scored: { o: CountryOption; s: number }[] = [];
	for (const o of options) {
		const names = [foldSearch(o.name)];
		if (locale !== 'en') names.push(foldSearch(countryName(o.code, 'en')));
		let s = -1;
		if (o.code.toLowerCase() === q) s = 0;
		for (const n of names) {
			if (n.startsWith(q)) s = s < 0 ? 1 : Math.min(s, 1);
			else if (n.split(/[\s\-(),.']+/).some((w) => w.startsWith(q))) s = s < 0 ? 2 : Math.min(s, 2);
			else if (n.includes(q)) s = s < 0 ? 3 : Math.min(s, 3);
		}
		if (s >= 0) scored.push({ o, s });
	}
	return scored.sort((a, b) => a.s - b.s).map((x) => x.o);
}
