// English UI strings — the SOURCE dictionary. Every other locale (tr.ts, …) is typed `Dict`,
// so a missing or extra key fails `npm run check`. Placeholders: `{name}` → `fmt(t.x, { name })`.
export const en = {
	meta: {
		siteName: 'Kibo',
		title: 'Kibo — typing speed test',
		description:
			'Kibo: a fast, clean typing speed test. Dozens of languages, friendly to every layout, no account needed.',
		skipToContent: 'Skip to content'
	},
	nav: {
		label: 'Main navigation',
		test: 'test',
		settings: 'settings',
		about: 'about',
		privacy: 'privacy',
		home: 'Kibo home',
		language: 'Language',
		languageMenu: 'Interface language: {lang}',
		commandPalette: 'Command palette'
	},
	footer: {
		privacy: 'privacy',
		madeWith: 'free · no account needed',
		version: 'version {v}'
	},
	modes: {
		label: 'Test mode',
		time: 'time',
		words: 'words',
		quote: 'quote',
		zen: 'zen',
		custom: 'custom',
		practice: 'practice'
	},
	practiceKind: {
		label: 'Practice kind',
		weak: 'weak spots',
		missed: 'missed words'
	},
	modeBar: {
		label: 'Test options',
		punctuation: 'punctuation',
		numbers: 'numbers',
		timeLabel: 'Duration (seconds)',
		wordsLabel: 'Word count',
		quoteLabel: 'Quote length',
		customValue: 'custom',
		customTimePrompt: 'Duration (seconds):',
		customWordsPrompt: 'Word count:',
		editCustomText: 'edit text',
		language: 'language',
		wordlist: 'list',
		seconds: '{n}s',
		short: 'short',
		medium: 'medium',
		long: 'long',
		all: 'all'
	},
	quoteLength: {
		short: 'short',
		medium: 'medium',
		long: 'long',
		all: 'all'
	},
	wordlist: {
		'200': 'top 200',
		'1k': 'top 1000',
		'5k': 'top 5000',
		'10k': 'top 10000'
	},
	localeBanner: {
		label: 'Language suggestion',
		text: 'This page is also available in {lang}.',
		switch: 'Switch to {lang}',
		dismiss: 'Dismiss'
	},
	test: {
		inputLabel: 'Typing area',
		loading: 'loading words…',
		loadError: 'Could not load the word list. Check your connection and try again.',
		retryLoad: 'try again',
		focusOverlay: 'click or press any key to focus',
		capsLock: 'Caps Lock is on',
		practiceNoData: 'Not enough data for practice yet; it gets personal after a few tests.',
		timeLeft: '{n}s left',
		wordsProgress: '{done}/{total}',
		zenHint: 'shift + enter to finish',
		failed: 'test failed',
		failedExpert: 'expert mode: a wrong word was submitted',
		failedMaster: 'master mode: wrong key',
		restart: 'restart',
		customEmpty: 'Custom text is empty. Enter some text in settings or the mode bar.',
		customTextLabel: 'Custom text',
		customTextPlaceholder: 'Paste the text you want to type here…',
		customTextSave: 'save and start',
		cancel: 'cancel',
		quoteBy: '— {source}',
		liveWpm: 'live wpm',
		liveAcc: 'live accuracy',
		progress: 'progress'
	},
	result: {
		title: 'Result',
		wpm: 'wpm',
		wpmLong: 'words per minute',
		raw: 'raw',
		rawLong: 'raw speed (including deleted keys)',
		accuracy: 'accuracy',
		consistency: 'consistency',
		characters: 'characters',
		charactersHint: 'correct / incorrect / extra / missed',
		correct: 'correct',
		incorrect: 'incorrect',
		extra: 'extra',
		missed: 'missed',
		time: 'time',
		seconds: '{n}s',
		testType: 'test type',
		words: 'words',
		correctWords: 'correct words',
		newPb: 'new personal best!',
		pb: 'personal best',
		pbPrevious: 'previous best: {wpm} wpm',
		failed: 'failed',
		invalid: 'invalid test (too short)',
		tryAgain: 'try again',
		tryAgainHint: 'same text again',
		nextTest: 'next test',
		nextTestHint: 'start with new text',
		pressAnyKey: 'press any key for a new test',
		chartLabel: 'Per-second wpm, raw and error chart',
		chartWpm: 'wpm',
		chartRaw: 'raw',
		chartErrors: 'errors',
		chartSecond: 'second',
		asciiTolerant: 'ascii-tolerant',
		saved: 'result saved in this browser'
	},
	difficulty: {
		normal: 'normal',
		expert: 'expert',
		master: 'master'
	},
	hints: {
		restartTab: 'tab + enter — restart',
		restartTabOnly: 'tab — restart',
		restartEsc: 'esc — restart',
		palette: 'ctrl + k — command palette',
		zenFinish: 'shift + enter — finish zen mode',
		deleteWord: 'ctrl + backspace — delete word',
		key: 'key'
	},
	settings: {
		title: 'Settings',
		intro: 'All settings are stored in this browser and applied instantly.',
		reset: 'reset all settings',
		resetConfirm: 'Reset all settings to their defaults?',
		resetDone: 'Settings were reset.',
		on: 'on',
		off: 'off',
		groups: {
			test: 'Test',
			behavior: 'Behaviour',
			appearance: 'Appearance',
			sound: 'Sound',
			data: 'Data'
		},
		mode: { label: 'mode', desc: 'Default test mode.' },
		language: { label: 'test language', desc: 'Language of the words and quotes.' },
		wordlist: {
			label: 'word list',
			desc: 'Frequency list used in time and words modes.'
		},
		time: { label: 'duration', desc: 'Test length in time mode (seconds).' },
		words: { label: 'word count', desc: 'Number of words to type in words mode.' },
		quoteLength: { label: 'quote length', desc: 'Length of the text in quote mode.' },
		punctuation: {
			label: 'punctuation',
			desc: 'Adds capitals, full stops, commas and quotes to the words.'
		},
		numbers: { label: 'numbers', desc: 'Mixes random numbers into the text.' },
		customText: {
			label: 'custom text',
			desc: 'Text to type in custom mode. Split into words by whitespace.'
		},
		difficulty: {
			label: 'difficulty',
			desc: 'Normal: mistakes allowed. Expert: submitting a wrong word fails the test. Master: a single wrong key fails the test.'
		},
		stopOnError: {
			label: 'stop on error',
			desc: 'Letter: wrong letters cannot be typed. Word: space is not accepted until the word is correct.',
			off: 'off',
			letter: 'letter',
			word: 'word'
		},
		confidence: {
			label: 'confidence mode',
			desc: 'On: you cannot go back to previous words. Max: backspace is disabled entirely.',
			off: 'off',
			on: 'on',
			max: 'max'
		},
		blind: { label: 'blind mode', desc: 'Mistakes are hidden while typing; shown in the result.' },
		asciiTolerant: {
			label: 'ascii-tolerant',
			desc: 'Accepts ı→i, ş→s, ğ→g, ü→u, ö→o, ç→c, İ→I. For keyboards without Turkish letters; marked in the result.'
		},
		quickRestart: {
			label: 'quick restart',
			desc: 'Restart the test instantly with this key. With tab selected, tab + enter works too.',
			tab: 'tab',
			esc: 'esc'
		},
		focusMode: {
			label: 'focus mode',
			desc: 'Fades the header and footer while you type.'
		},
		liveWpm: { label: 'live wpm', desc: 'Show your current speed while typing.' },
		liveAcc: { label: 'live accuracy', desc: 'Show your current accuracy while typing.' },
		showProgress: {
			label: 'progress indicator',
			desc: 'Show remaining time or the number of words typed.'
		},
		paceCaret: {
			label: 'pace caret',
			desc: 'A second caret moving at a chosen speed: your best, your average or a custom speed.',
			off: 'off',
			pb: 'best',
			average: 'average',
			custom: 'custom',
			ghost: 'best ghost'
		},
		paceWpm: { label: 'pace speed', desc: 'Speed of the custom pace caret (wpm).' },
		showKeyboard: {
			label: 'on-screen keyboard',
			desc: 'Show pressed keys on an on-screen keyboard during the test.'
		},
		layout: {
			label: 'keyboard layout',
			desc: 'Used by lessons and the on-screen keyboard. Auto: detected while you type.',
			auto: 'auto',
			'tr-q': 'Turkish Q',
			'tr-f': 'Turkish F',
			us: 'English (US)'
		},
		practiceKind: {
			label: 'practice type',
			desc: 'Weak spots: the keys and pairs you struggle with most. Missed: spaced repetition of words you got wrong.'
		},
		theme: { label: 'theme', desc: 'Every theme passes a contrast check for high readability.' },
		font: {
			label: 'font',
			desc: 'Font of the test text. If it is not installed, a similar font is used.',
			jetbrains: 'JetBrains Mono',
			roboto: 'Roboto Mono',
			plex: 'IBM Plex Mono',
			system: 'system',
			lexend: 'Lexend (reading-friendly)'
		},
		fontSize: { label: 'font size', desc: 'Size of the test text (rem).' },
		caretStyle: {
			label: 'caret style',
			desc: 'Shape of the typing caret.',
			line: 'line',
			block: 'block',
			underline: 'underline',
			outline: 'outline'
		},
		smoothCaret: { label: 'smooth caret', desc: 'The caret glides between letters.' },
		sound: {
			label: 'key sound',
			desc: 'Plays a short sound, generated in the browser, on every key.',
			off: 'off',
			click: 'click',
			soft: 'soft',
			typewriter: 'typewriter'
		},
		errorSound: { label: 'error sound', desc: 'Play a separate warning sound on wrong keys.' },
		previewSound: 'preview',
		data: {
			export: 'export history (JSON)',
			exportDesc: 'Download every test result stored in this browser as a JSON file.',
			clear: 'clear history',
			clearDesc: 'Permanently delete all test results and personal bests stored in this browser.',
			clearConfirm: 'Permanently delete your entire test history? This cannot be undone.',
			cleared: 'History cleared.',
			exported: 'Exported.',
			count: '{n} saved results',
			empty: 'No saved results yet.'
		}
	},
	palette: {
		open: 'open command palette',
		title: 'Command palette',
		placeholder: 'search for a command…',
		empty: 'no matching commands',
		back: 'back',
		hint: '↑↓ navigate · enter select · esc close',
		restart: 'restart test',
		repeat: 'repeat the same test',
		theme: 'choose theme…',
		themePrefix: 'theme',
		language: 'interface language',
		goTo: 'go to',
		reset: 'reset all settings',
		set: '{label}: {value}',
		toggle: '{label}: toggle'
	},
	about: {
		title: 'About',
		lead: 'Kibo is a calm, fast and clean typing speed test.',
		purposeTitle: 'Purpose',
		purpose:
			'Measuring typing speed is easy; measuring it correctly and improving it is harder. Kibo treats Turkish as a first-class language: the İ/ı distinction works properly, F and Q layouts are taken into account, and an ascii-tolerant mode helps keyboards without Turkish letters.',
		measureTitle: 'How we measure',
		measure:
			'wpm is the characters of correctly typed words (including the spaces between them) ÷ 5 ÷ minutes. raw counts every key you pressed, including deleted ones. Accuracy is the share of correct keystrokes. Consistency shows how little your per-second speed fluctuates.',
		openSourceTitle: 'Feedback',
		openSource: 'Your suggestions and bug reports help us improve Kibo.',
		creditsTitle: 'Credits',
		credits: [
			'Interface: SvelteKit and Svelte (MIT).',
			'Charts: uPlot (MIT).',
			'Local storage: idb-keyval (Apache-2.0).',
			'Word lists: derived from openly licensed frequency corpora; see the licence file in the repository.',
			'Quotes: public-domain works only, in their original language.',
			'Key sounds are synthesised in the browser; no audio files are used.'
		],
		contactTitle: 'Contact',
		contact: 'Open an issue on GitHub for suggestions and bug reports.'
	},
	privacy: {
		title: 'Privacy',
		lead: 'In short: no account, no tracking, your data stays in your browser.',
		localTitle: 'Where is data stored?',
		local:
			'Your settings are stored in the browser’s local storage (localStorage); your test results and keystroke timing logs in the browser’s IndexedDB database. None of this is sent to any server.',
		keylogTitle: 'Keystroke timing data',
		keylog:
			'For result charts and future analysis, each test records which key you pressed and when. Because such data can be personal, it is kept only on your device.',
		analyticsTitle: 'Analytics and cookies',
		analytics:
			'There are currently no analytics tools, ads or tracking cookies. If analytics are added later, a cookieless tool that does not collect personal data will be chosen and this page will be updated.',
		controlTitle: 'You are in control',
		control:
			'On the settings page you can export your history as JSON or delete it entirely. Clearing your browser data also removes all Kibo data.',
		lawTitle: 'KVKK and GDPR',
		law: 'Without an account we do not process or transfer personal data; it stays on your device, under your control. When optional accounts are added, data will be hosted in the EU, and this page will explain your rights of access, correction and erasure under KVKK and GDPR in detail.',
		updated: 'Last updated: {date}'
	},
	share: {
		title: 'share',
		cardTagline: 'typing speed test',
		previewAlt: 'Result card: {wpm} wpm, {acc} accuracy, {mode}',
		rendering: 'preparing card…',
		download: 'download PNG',
		copyImage: 'copy image',
		share: 'share',
		copyText: 'copy text',
		downloaded: 'PNG downloaded.',
		imageCopied: 'Image copied to clipboard.',
		textCopied: 'Text copied to clipboard.',
		shared: 'Shared.',
		failed: 'Could not complete that.',
		percent: '{n}%',
		failedBadge: 'failed',
		shareTitle: 'My Kibo result',
		text: '{wpm} wpm at {acc} accuracy on Kibo ({mode}). How fast do you type? {url}'
	},
	pwa: {
		updateReady: 'New version ready',
		reload: 'reload',
		dismiss: 'not now',
		dismissLabel: 'Dismiss update notice'
	},
	ui: {
		nav: {
			test: 'Test',
			stats: 'Stats',
			lessons: 'Lessons',
			settings: 'Settings',
			about: 'About',
			privacy: 'Privacy'
		},
		footerNote: 'Free, no account needed.',
		notifications: 'Notifications',
		dismiss: 'Dismiss notification',
		paletteHint: 'Use the arrow keys to move, enter to choose, esc to close.',
		settingsSections: 'Settings sections',
		notFoundHint: 'The address may be mistyped, or the page has moved.',
		errorHint: 'Try reloading the page. If it keeps happening, report it on GitHub.',
		details: 'Details'
	},
	keyboard: {
		label: '{layout} keyboard',
		labelNext: '{layout} keyboard. Next key: {key}, {finger}.',
		heatLabel: 'Error heatmap per key on the {layout} keyboard. Details in the list below.',
		heatList: 'Error rate per key',
		heatItem: '{key}: {rate}% errors ({errors}/{attempts})',
		heatItemMs: '{key}: {rate}% errors ({errors}/{attempts}), {ms} ms on average',
		heatLow: 'few errors',
		heatHigh: 'many errors',
		fingersTitle: 'Finger colours',
		layouts: {
			'tr-q': 'Turkish Q',
			'tr-f': 'Turkish F',
			us: 'English (US)'
		},
		fingers: {
			pinky: 'pinky',
			ring: 'ring',
			middle: 'middle',
			index: 'index',
			thumb: 'thumb'
		},
		fingerFull: {
			'l-pinky': 'left pinky',
			'l-ring': 'left ring finger',
			'l-middle': 'left middle finger',
			'l-index': 'left index finger',
			'r-index': 'right index finger',
			'r-middle': 'right middle finger',
			'r-ring': 'right ring finger',
			'r-pinky': 'right pinky',
			thumb: 'thumb'
		},
		withShift: '{finger}, with the shift on the other hand',
		keys: {
			backspace: 'bksp',
			tab: 'tab',
			caps: 'caps',
			enter: 'enter',
			shift: 'shift',
			ctrl: 'ctrl',
			meta: 'win',
			alt: 'alt',
			altgr: 'alt gr',
			menu: 'menu',
			space: 'space'
		},
		layoutDetected: 'Looks like you’re typing on a {layout} layout.',
		layoutSwitch: 'switch to it',
		panel: {
			empty: 'No key details for this result. Key analysis is recorded for new tests.',
			weakest: 'Keys you struggled with',
			slowest: 'Slowest letter pairs',
			noKeys: 'This test was too short to rank keys.',
			noBigrams: 'Not enough letter pairs yet; try a longer test.',
			errors: '{errors}/{attempts} errors',
			avgMs: '{ms} ms on average',
			ms: '{ms} ms',
			times: '{n} times'
		}
	},
	lessons: {
		title: 'Lessons',
		metaTitle: 'Touch typing lessons — Kibo',
		metaDescription:
			'Step-by-step touch typing lessons for Turkish F, Turkish Q and US English keyboards. Free, no account needed.',
		lead: 'Learn touch typing one step at a time: the home row first, then the top and bottom rows, and finally capitals, punctuation and numbers.',
		layoutLabel: 'Keyboard layout',
		groups: {
			home: 'Home row',
			top: 'Top row',
			bottom: 'Bottom row',
			symbols: 'Capitals, punctuation and numbers',
			words: 'Words and sentences'
		},
		lessonN: 'Lesson {n}',
		start: 'Start the first lesson',
		continue: 'Continue',
		continueTo: 'Next up: {title}',
		allDone: 'You’ve finished every lesson for this layout. Replay any of them whenever you like.',
		progress: '{done} of {total} lessons done',
		stars: '{n} of 3 stars',
		best: 'best {wpm} wpm',
		notTried: 'not tried yet',
		current: 'next lesson',
		moreKeys: '+{n}',
		newKeys: 'New keys',
		reviewKeys: 'Review: every key so far',
		target: 'Goal: {wpm} wpm and {acc}% accuracy',
		backToMap: 'Course map',
		loading: 'Preparing the drill…',
		inputLabel: 'Lesson drill typing field',
		focus: 'Click or press any key to start',
		nextKey: 'Next key',
		space: 'space',
		progressWords: '{done}/{total} words',
		restart: 'Restart the drill',
		escHint: 'restart',
		result: {
			title: 'Lesson result',
			wpm: 'wpm',
			accuracy: 'accuracy',
			zero: 'A star needs at least {wpm} wpm and {acc}% accuracy. Give it another go.',
			earned: 'You earned {n} of 3 stars this time.',
			best: 'Your best here: {wpm} wpm, {stars} of 3 stars',
			again: 'again',
			next: 'next lesson',
			map: 'course map',
			last: 'That was the last lesson for this layout.',
			notSaved: 'Lesson results don’t count towards your test history or records.'
		}
	},
	resultTabs: {
		label: 'Result view',
		summary: 'Summary',
		keys: 'Keys',
		replay: 'Replay',
		share: 'Share'
	},
	stats: {
		title: 'Stats',
		intro: 'What your tests saved in this browser add up to. No data leaves your device.',
		metaDescription:
			'Your typing speed over time, an activity calendar, personal bests and weak keys.',
		loading: 'loading stats…',
		emptyTitle: 'No saved tests yet',
		emptyBody:
			'Finish your first test and your speed, streak, personal bests and weak keys will start showing up here.',
		emptyCta: 'start your first test',
		summaryLabel: 'Summary',
		tests: 'tests',
		totalTime: 'total time',
		bestWpm: 'best wpm',
		avg10: 'average of last 10',
		streak: 'current streak',
		longestStreak: 'longest streak',
		days: '{n} days',
		hm: '{h} h {m} min',
		m: '{m} min',
		s: '{s} s',
		chartTitle: 'Speed over time',
		chartDesc:
			'Each dot is a test; the line is the average of the last 10. Failed tests are left out.',
		chartLabel: 'Words per minute by test order',
		chartTest: 'test',
		chartWpm: 'wpm',
		chartAvg: '10-test average',
		chartEmpty: 'No tests match these filters.',
		chartTooltip: 'test {n}, {date}',
		filterMode: 'Mode filter',
		filterLanguage: 'Language filter',
		all: 'all',
		other: 'other',
		calendarTitle: 'Activity',
		calendarDesc: 'The last 52 weeks. Each square is a day; darker means more tests that day.',
		calendarLabel: 'Daily test calendar for the last 52 weeks',
		calendarDay: '{date}: {n} tests, {m} min',
		calendarNone: '{date}: no tests',
		calendarActive: '{n} active days',
		less: 'less',
		more: 'more',
		pbTitle: 'Personal bests',
		pbDesc: 'Your best result per category in time, words and quote modes.',
		pbCategory: 'category',
		pbWpm: 'wpm',
		pbAcc: 'accuracy',
		pbTests: 'tests',
		pbDate: 'date',
		pbEmpty:
			'Finish a test in time, words or quote mode and your personal bests will be listed here.',
		keysTitle: 'Keys',
		keysDesc: 'Key data gathered from your recent tests, slowly fading as it ages.',
		keysLanguage: 'Key data language',
		weakTitle: 'Weak keys',
		weakHint: 'Ranked by error rate and slowness.',
		bigramTitle: 'Slowest pairs',
		bigramHint: 'Time to move from one letter to the next.',
		keysEmpty: 'Type a few more tests and your weak keys will show up here.',
		errorRate: '{n}% errors',
		ms: '{n} ms',
		heatmapLabel: 'Key heat map',
		practiceCta: 'practise weak spots',
		recentTitle: 'Recent tests',
		recentDesc: 'Your last 20 tests. Tests with a recording can be replayed.',
		recentWhen: 'when',
		recentMode: 'test',
		replay: 'replay',
		replayLabel: 'Replay the test from {date}',
		failed: 'failed',
		dialogTitle: 'Replay',
		close: 'close'
	},
	replay: {
		label: 'Replay player',
		play: 'play',
		pause: 'pause',
		again: 'play again',
		speed: 'Playback speed',
		seek: 'Timeline',
		position: '{cur} / {total}',
		empty: 'This result has no replay. Replays work for newer tests that save their target words.',
		hint: 'On the timeline, arrow keys scrub back and forth.'
	},
	goal: {
		title: 'Daily goal',
		desc: 'How long or how many tests you want to type each day. When off, no indicator shows in the top bar.',
		kind: 'Goal type',
		minutes: 'minutes',
		tests: 'tests',
		off: 'off',
		value: 'Goal value',
		custom: 'Custom value',
		progress: 'Daily goal: {done} / {target} {unit}',
		unitMinutes: 'min',
		unitTests: 'tests',
		reached: 'You hit today’s goal. Nice work!',
		todayDone: 'done for today',
		todayLeft: '{n} {unit} left today'
	},
	data: {
		title: 'Your data',
		desc: 'Everything lives in this browser only. Export it to keep a backup or move to another device.',
		import: 'import history',
		importDesc:
			'Add a JSON file you exported earlier. Results that are already saved are not added twice.',
		imported: '{added} results added, {duplicates} duplicates skipped, {invalid} invalid.',
		importFailed: 'Could not read the file. Choose a JSON file exported from Kibo.',
		clearKeys: 'clear key data',
		clearKeysDesc: 'Delete weak key, pair and missed word records. Your test history stays.',
		clearKeysConfirm: 'Delete key stats and missed words? This cannot be undone.',
		keysCleared: 'Key data deleted.',
		confirmTitle: 'Are you sure?',
		confirm: 'delete',
		cancel: 'cancel'
	},
	common: {
		close: 'close',
		yes: 'yes',
		no: 'no',
		loading: 'loading…',
		error: 'Something went wrong.',
		backHome: 'back to the test',
		notFound: 'Page not found.'
	},
	// Faz C — test dili seçici (LanguagePicker)
	langPicker: {
		title: 'Test language',
		open: 'change test language ({current})',
		search: 'search languages — name, native name or code',
		recent: 'recent',
		all: 'all languages',
		empty: 'no matching languages',
		sizes: 'word list size',
		hint: '↑↓ language · ←→ size · enter select · esc close',
		paletteSearch: 'search all languages…',
		paletteCommand: 'test language…',
		rtl: 'right-to-left',
		count: '{n} languages'
	}
};

/** Dictionary shape; all string leaves are plain `string`, so translations can differ. */
export type Dict = typeof en;
