// `[[lang=lang]]` eşleştiricisi: yalnızca 'en' eşleşir (Türkçe öneksiz varsayılan).
export function lang(param: string): 'en' | undefined {
	return param === 'en' ? 'en' : undefined;
}
