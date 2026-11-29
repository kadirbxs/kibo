# Word lists derived from wordfreq — CC BY-SA 4.0

Files `static/words/<code>_5k.json`, `<code>_10k.json` (all languages) and `<code>_200.json`,
`<code>_1k.json` (all languages except the hand-compiled `tr_*` / `en_*` 200 and 1k lists) are
derived from the **wordfreq** data by Robyn Speer and contributors
(https://github.com/rspeer/wordfreq), licensed under the
Creative Commons Attribution-ShareAlike 4.0 International licence
(https://creativecommons.org/licenses/by-sa/4.0/).

wordfreq aggregates Wikipedia, OpenSubtitles (opensubtitles.org), the Leeds Internet Corpus,
Google Books Ngrams, SUBTLEX, Twitter, Reddit, Common Crawl/OSCAR and other sources; see its
README for full attribution.

Changes made: lowercase NFC normalisation, filtering to each language's alphabet/script,
removal of digits/punctuation, profanity filtering (LDNOOBW list, CC BY 4.0), removal of
probable English loanwords, removal of manually reviewed garbage (names, brands, foreign words,
abbreviations, fragments, vulgarities; per-language lists in `scripts/wordlists/exclude/`),
Greek word-final sigma restored (ς), truncation to the most frequent N words.
Generator: `scripts/wordlists/build.py`.

These derived lists are distributed under the same CC BY-SA 4.0 licence. This licence applies
only to the word-list data, not to the Kibo application code.
