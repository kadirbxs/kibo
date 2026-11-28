// Türkçe arayüz metinleri — KAYNAK sözlük. en.ts aynı anahtarlara sahip olmak zorundadır.
// Yer tutucular `{ad}` biçimindedir; `fmt(t.x, { ad: değer })` ile doldurun.
export const tr = {
	meta: {
		lang: 'tr',
		langName: 'Türkçe',
		siteName: 'Tuşla',
		title: 'Tuşla — yazma hızı testi',
		description:
			'Tuşla: Türkçe ve İngilizce yazma hızı testi. Reklamsız, hızlı, F ve Q klavye dostu. Hesap gerekmez.',
		skipToContent: 'İçeriğe geç'
	},
	nav: {
		label: 'Ana gezinme',
		test: 'test',
		settings: 'ayarlar',
		about: 'hakkında',
		privacy: 'gizlilik',
		home: 'Tuşla ana sayfa',
		language: 'Dil',
		switchTo: 'English',
		switchToLabel: 'Switch to English',
		commandPalette: 'Komut paleti'
	},
	footer: {
		github: 'GitHub',
		githubLabel: 'Kaynak kodu GitHub’da',
		privacy: 'gizlilik',
		madeWith: 'açık kaynak · reklamsız · hesapsız',
		version: 'sürüm {v}'
	},
	modes: {
		label: 'Test modu',
		time: 'süre',
		words: 'kelime',
		quote: 'alıntı',
		zen: 'zen',
		custom: 'özel',
		practice: 'pratik'
	},
	practiceKind: {
		label: 'Pratik türü',
		weak: 'zayıf noktalar',
		missed: 'kaçırılanlar'
	},
	modeBar: {
		label: 'Test seçenekleri',
		punctuation: 'noktalama',
		numbers: 'sayılar',
		timeLabel: 'Süre (saniye)',
		wordsLabel: 'Kelime sayısı',
		quoteLabel: 'Alıntı uzunluğu',
		customValue: 'özel',
		customTimePrompt: 'Süre (saniye):',
		customWordsPrompt: 'Kelime sayısı:',
		editCustomText: 'metni düzenle',
		language: 'dil',
		wordlist: 'liste',
		seconds: '{n} sn',
		short: 'kısa',
		medium: 'orta',
		long: 'uzun',
		all: 'tümü'
	},
	quoteLength: {
		short: 'kısa',
		medium: 'orta',
		long: 'uzun',
		all: 'tümü'
	},
	testLanguage: {
		tr: 'Türkçe',
		en: 'İngilizce'
	},
	wordlist: {
		'200': 'en yaygın 200',
		'1k': 'en yaygın 1000'
	},
	test: {
		inputLabel: 'Yazma alanı',
		loading: 'kelimeler yükleniyor…',
		loadError: 'Kelime listesi yüklenemedi. Bağlantını kontrol edip yeniden dene.',
		retryLoad: 'yeniden dene',
		focusOverlay: 'odaklanmak için tıkla veya bir tuşa bas',
		capsLock: 'Caps Lock açık',
		practiceNoData: 'Pratik için henüz yeterli veri yok; birkaç test sonra kişiselleşir.',
		timeLeft: '{n} sn kaldı',
		wordsProgress: '{done}/{total}',
		zenHint: 'bitirmek için shift + enter',
		failed: 'test başarısız',
		failedExpert: 'uzman modu: yanlış kelime gönderildi',
		failedMaster: 'usta modu: yanlış tuş',
		restart: 'yeniden başlat',
		customEmpty: 'Özel metin boş. Ayarlardan veya mod çubuğundan bir metin gir.',
		customTextLabel: 'Özel metin',
		customTextPlaceholder: 'Yazmak istediğin metni buraya yapıştır…',
		customTextSave: 'kaydet ve başla',
		cancel: 'vazgeç',
		quoteBy: '— {source}',
		liveWpm: 'canlı wpm',
		liveAcc: 'canlı doğruluk',
		progress: 'ilerleme'
	},
	result: {
		title: 'Sonuç',
		wpm: 'wpm',
		wpmLong: 'dakikada kelime',
		raw: 'raw',
		rawLong: 'ham hız (silinenler dahil)',
		accuracy: 'doğruluk',
		consistency: 'tutarlılık',
		characters: 'karakterler',
		charactersHint: 'doğru / yanlış / fazla / eksik',
		correct: 'doğru',
		incorrect: 'yanlış',
		extra: 'fazla',
		missed: 'eksik',
		time: 'süre',
		seconds: '{n} sn',
		testType: 'test türü',
		words: 'kelimeler',
		correctWords: 'doğru kelime',
		newPb: 'yeni kişisel rekor!',
		pb: 'kişisel rekor',
		pbPrevious: 'önceki rekor: {wpm} wpm',
		failed: 'başarısız',
		invalid: 'geçersiz test (çok kısa)',
		tryAgain: 'tekrar dene',
		tryAgainHint: 'aynı metinle tekrar',
		nextTest: 'sonraki test',
		nextTestHint: 'yeni metinle başla',
		pressAnyKey: 'yeni test için bir tuşa bas',
		chartLabel: 'Saniyelik wpm, raw ve hata grafiği',
		chartWpm: 'wpm',
		chartRaw: 'raw',
		chartErrors: 'hatalar',
		chartSecond: 'saniye',
		asciiTolerant: 'ascii-tolere',
		saved: 'sonuç bu tarayıcıya kaydedildi'
	},
	difficulty: {
		normal: 'normal',
		expert: 'uzman',
		master: 'usta'
	},
	hints: {
		restartTab: 'tab + enter — yeniden başlat',
		restartTabOnly: 'tab — yeniden başlat',
		restartEsc: 'esc — yeniden başlat',
		palette: 'ctrl + k — komut paleti',
		zenFinish: 'shift + enter — zen modunu bitir',
		deleteWord: 'ctrl + backspace — kelimeyi sil',
		key: 'tuş'
	},
	settings: {
		title: 'Ayarlar',
		intro: 'Tüm ayarlar bu tarayıcıda saklanır ve anında uygulanır.',
		reset: 'tüm ayarları sıfırla',
		resetConfirm: 'Tüm ayarlar varsayılana dönsün mü?',
		resetDone: 'Ayarlar sıfırlandı.',
		on: 'açık',
		off: 'kapalı',
		groups: {
			test: 'Test',
			behavior: 'Davranış',
			appearance: 'Görünüm',
			sound: 'Ses',
			data: 'Veri'
		},
		mode: { label: 'mod', desc: 'Varsayılan test modu.' },
		language: { label: 'test dili', desc: 'Kelimelerin ve alıntıların dili.' },
		wordlist: {
			label: 'kelime listesi',
			desc: 'Süre ve kelime modlarında kullanılan sıklık listesi.'
		},
		time: { label: 'süre', desc: 'Süre modunda test uzunluğu (saniye).' },
		words: { label: 'kelime sayısı', desc: 'Kelime modunda yazılacak kelime sayısı.' },
		quoteLength: { label: 'alıntı uzunluğu', desc: 'Alıntı modunda gelen metnin uzunluğu.' },
		punctuation: {
			label: 'noktalama',
			desc: 'Kelimelere büyük harf, nokta, virgül ve tırnak ekler.'
		},
		numbers: { label: 'sayılar', desc: 'Metne rastgele sayılar karıştırır.' },
		customText: {
			label: 'özel metin',
			desc: 'Özel modda yazılacak metin. Boşluklarla kelimelere ayrılır.'
		},
		difficulty: {
			label: 'zorluk',
			desc: 'Normal: hata serbest. Uzman: yanlış kelime gönderirsen test biter. Usta: tek yanlış tuş testi bitirir.'
		},
		stopOnError: {
			label: 'hatada dur',
			desc: 'Harf: yanlış harf yazılamaz. Kelime: kelime doğru olmadan boşluk kabul edilmez.',
			off: 'kapalı',
			letter: 'harf',
			word: 'kelime'
		},
		confidence: {
			label: 'güven modu',
			desc: 'Açık: önceki kelimelere dönülemez. Tam: geri silme tamamen kapalı.',
			off: 'kapalı',
			on: 'açık',
			max: 'tam'
		},
		blind: { label: 'kör mod', desc: 'Hatalar yazarken gösterilmez; sonuçta görünür.' },
		asciiTolerant: {
			label: 'ascii-tolere',
			desc: 'ı→i, ş→s, ğ→g, ü→u, ö→o, ç→c, İ→I kabul edilir. Türkçe karakteri olmayan klavyeler için; sonuçta işaretlenir.'
		},
		quickRestart: {
			label: 'hızlı yeniden başlatma',
			desc: 'Testi bu tuşla anında yeniden başlat. Tab seçiliyken tab + enter da çalışır.',
			tab: 'tab',
			esc: 'esc'
		},
		focusMode: {
			label: 'odak modu',
			desc: 'Yazarken üst ve alt menüler soluklaşır.'
		},
		liveWpm: { label: 'canlı wpm', desc: 'Yazarken anlık hızı göster.' },
		liveAcc: { label: 'canlı doğruluk', desc: 'Yazarken anlık doğruluğu göster.' },
		showProgress: {
			label: 'ilerleme göstergesi',
			desc: 'Kalan süreyi veya yazılan kelime sayısını göster.'
		},
		paceCaret: {
			label: 'tempo imleci',
			desc: 'Seçilen hızda ilerleyen ikinci bir imleç: rekorun, ortalaman veya özel bir hız.',
			off: 'kapalı',
			pb: 'rekor',
			average: 'ortalama',
			custom: 'özel',
			ghost: 'rekor hayaleti'
		},
		paceWpm: { label: 'tempo hızı', desc: 'Özel tempo imlecinin hızı (wpm).' },
		showKeyboard: {
			label: 'ekran klavyesi',
			desc: 'Test sırasında basılan tuşları ekran klavyesinde göster.'
		},
		layout: {
			label: 'klavye düzeni',
			desc: 'Dersler ve ekran klavyesi için. Otomatik: yazarken algılanır.',
			auto: 'otomatik',
			'tr-q': 'Türkçe Q',
			'tr-f': 'Türkçe F',
			us: 'İngilizce (ABD)'
		},
		practiceKind: {
			label: 'pratik türü',
			desc: 'Zayıf noktalar: en çok zorlandığın tuş ve ikililer. Kaçırılanlar: yanlış yazdığın kelimelerin aralıklı tekrarı.'
		},
		theme: {
			label: 'tema',
			desc: 'Tüm temalar yüksek okunabilirlik için kontrast denetiminden geçer.'
		},
		font: {
			label: 'yazı tipi',
			desc: 'Test metninin yazı tipi. Bilgisayarında kurulu değilse benzer bir yazı tipi kullanılır.',
			jetbrains: 'JetBrains Mono',
			roboto: 'Roboto Mono',
			plex: 'IBM Plex Mono',
			system: 'sistem',
			lexend: 'Lexend (okuma dostu)'
		},
		fontSize: { label: 'yazı boyutu', desc: 'Test metninin boyutu (rem).' },
		caretStyle: {
			label: 'imleç stili',
			desc: 'Yazma imlecinin biçimi.',
			line: 'çizgi',
			block: 'blok',
			underline: 'alt çizgi',
			outline: 'çerçeve'
		},
		smoothCaret: { label: 'yumuşak imleç', desc: 'İmleç harfler arasında kayarak ilerler.' },
		sound: {
			label: 'tuş sesi',
			desc: 'Her tuşta tarayıcıda üretilen kısa bir ses çalar.',
			off: 'kapalı',
			click: 'tık',
			soft: 'yumuşak',
			typewriter: 'daktilo'
		},
		errorSound: { label: 'hata sesi', desc: 'Yanlış tuşta ayrı bir uyarı sesi çal.' },
		previewSound: 'dinle',
		data: {
			export: 'geçmişi dışa aktar (JSON)',
			exportDesc: 'Bu tarayıcıdaki tüm test sonuçlarını bir JSON dosyası olarak indir.',
			clear: 'geçmişi temizle',
			clearDesc: 'Bu tarayıcıdaki tüm test sonuçlarını ve kişisel rekorları kalıcı olarak sil.',
			clearConfirm: 'Tüm test geçmişi kalıcı olarak silinsin mi? Bu işlem geri alınamaz.',
			cleared: 'Geçmiş silindi.',
			exported: 'Dışa aktarıldı.',
			count: '{n} kayıtlı sonuç',
			empty: 'Henüz kayıtlı sonuç yok.'
		}
	},
	palette: {
		open: 'komut paletini aç',
		title: 'Komut paleti',
		placeholder: 'bir komut ara…',
		empty: 'eşleşen komut yok',
		back: 'geri',
		hint: '↑↓ gez · enter seç · esc kapat',
		restart: 'testi yeniden başlat',
		repeat: 'aynı testi tekrarla',
		theme: 'tema seç…',
		themePrefix: 'tema',
		language: 'arayüz dili',
		goTo: 'git',
		reset: 'tüm ayarları sıfırla',
		set: '{label}: {value}',
		toggle: '{label}: aç/kapa'
	},
	about: {
		title: 'Hakkında',
		lead: 'Tuşla, Türkçe ve İngilizce için sakin, hızlı ve reklamsız bir yazma hızı testidir.',
		purposeTitle: 'Amaç',
		purpose:
			'Yazma hızını ölçmek kolay; doğru ölçmek ve geliştirmek daha zor. Tuşla, Türkçe’yi birinci sınıf bir dil olarak ele alır: İ/ı ayrımı doğru çalışır, F ve Q klavyeler düşünülerek tasarlanır, Türkçe karakteri olmayan klavyeler için ascii-tolere modu vardır.',
		measureTitle: 'Nasıl ölçüyoruz?',
		measure:
			'wpm, doğru yazılmış kelimelerin karakterleri (aradaki boşluklar dahil) ÷ 5 ÷ dakikadır. raw, silinenler dahil basılan tüm tuşlardır. Doğruluk, doğru tuş vuruşlarının oranıdır. Tutarlılık, saniyelik hızındaki dalgalanmanın ne kadar az olduğunu gösterir.',
		openSourceTitle: 'Açık kaynak',
		openSource:
			'Tuşla’nın kaynak kodu açıktır; hata bildirimleri ve katkılar GitHub’da memnuniyetle karşılanır.',
		creditsTitle: 'Atıflar',
		credits: [
			'Arayüz: SvelteKit ve Svelte (MIT).',
			'Grafikler: uPlot (MIT).',
			'Yerel depolama: idb-keyval (Apache-2.0).',
			'Kelime listeleri: açık lisanslı sıklık derlemlerinden türetilmiştir; ayrıntılar depodaki lisans dosyasındadır.',
			'Alıntılar: yalnızca kamu malı eserlerden, özgün dilinde.',
			'Tuş sesleri tarayıcıda sentezlenir; ses dosyası kullanılmaz.'
		],
		contactTitle: 'İletişim',
		contact: 'Öneri ve hata bildirimleri için GitHub’da bir konu (issue) açabilirsin.'
	},
	privacy: {
		title: 'Gizlilik',
		lead: 'Kısaca: hesap yok, takip yok, verin tarayıcında kalır.',
		localTitle: 'Veriler nerede tutulur?',
		local:
			'Ayarların tarayıcının yerel depolamasında (localStorage), test sonuçların ve tuş zamanlama kayıtların tarayıcının IndexedDB veritabanında saklanır. Bu veriler hiçbir sunucuya gönderilmez.',
		keylogTitle: 'Tuş zamanlama verisi',
		keylog:
			'Sonuç grafikleri ve gelecekteki analizler için her testte hangi tuşa ne zaman bastığın kaydedilir. Bu tür veriler kişisel olabileceği için yalnızca senin cihazında tutulur.',
		analyticsTitle: 'Analitik ve çerezler',
		analytics:
			'Şu anda hiçbir analitik aracı, reklam ya da takip çerezi kullanılmıyor. İleride eklenirse çerezsiz ve kişisel veri toplamayan bir araç seçilecek ve bu sayfa güncellenecektir.',
		controlTitle: 'Kontrol sende',
		control:
			'Ayarlar sayfasından geçmişini JSON olarak dışa aktarabilir veya tamamen silebilirsin. Tarayıcı verilerini temizlemek de tüm Tuşla verisini siler.',
		lawTitle: 'KVKK ve GDPR',
		law: 'Hesapsız kullanımda kişisel veri işlemiyor ve aktarmıyoruz; veriler yalnızca senin cihazında, senin kontrolünde durur. İleride isteğe bağlı hesaplar eklendiğinde veriler AB bölgesinde barındırılacak, KVKK ve GDPR kapsamındaki erişim, düzeltme ve silme hakların için bu sayfada ayrıntılı bilgi verilecektir.',
		updated: 'Son güncelleme: {date}'
	},
	share: {
		title: 'paylaş',
		cardTagline: 'yazma hızı testi',
		previewAlt: 'Sonuç kartı: {wpm} wpm, {acc} doğruluk, {mode}',
		rendering: 'kart hazırlanıyor…',
		download: 'PNG indir',
		copyImage: 'görseli kopyala',
		share: 'paylaş',
		copyText: 'metni kopyala',
		downloaded: 'PNG indirildi.',
		imageCopied: 'Görsel panoya kopyalandı.',
		textCopied: 'Metin panoya kopyalandı.',
		shared: 'Paylaşıldı.',
		failed: 'İşlem tamamlanamadı.',
		percent: '%{n}',
		failedBadge: 'başarısız',
		shareTitle: 'Tuşla sonucum',
		text: 'Tuşla’da {wpm} wpm, {acc} doğruluk ({mode}). Sen kaç yazıyorsun? {url}'
	},
	pwa: {
		updateReady: 'Yeni sürüm hazır',
		reload: 'yenile',
		dismiss: 'şimdi değil',
		dismissLabel: 'Güncelleme bildirimini kapat'
	},
	ui: {
		nav: {
			test: 'Test',
			stats: 'İstatistik',
			lessons: 'Dersler',
			settings: 'Ayarlar',
			about: 'Hakkında',
			privacy: 'Gizlilik'
		},
		footerNote: 'Açık kaynak, reklamsız, hesap gerektirmez.',
		notifications: 'Bildirimler',
		dismiss: 'Bildirimi kapat',
		paletteHint: 'Oklarla gez, enter ile seç, esc ile kapat.',
		settingsSections: 'Ayar bölümleri',
		notFoundHint: 'Adres yanlış yazılmış ya da sayfa taşınmış olabilir.',
		errorHint: 'Sayfayı yenilemeyi dene. Sorun sürerse GitHub’da bildir.',
		details: 'Ayrıntılar'
	},
	resultTabs: {
		label: 'Sonuç görünümü',
		summary: 'Özet',
		keys: 'Tuşlar',
		replay: 'Tekrar izle',
		share: 'Paylaş'
	},
	common: {
		close: 'kapat',
		yes: 'evet',
		no: 'hayır',
		loading: 'yükleniyor…',
		error: 'Bir şeyler ters gitti.',
		backHome: 'teste dön',
		notFound: 'Sayfa bulunamadı.'
	}
};

export type Dict = typeof tr;
