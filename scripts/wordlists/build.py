#!/usr/bin/env python3
"""
Kibo kelime listesi üreticisi (Faz C).

Kaynak: wordfreq (Robyn Speer ve katkıcılar) verisi — CC-BY-SA 4.0.
  https://github.com/rspeer/wordfreq  (çoklu kaynak: Wikipedia, OpenSubtitles, Reddit, Google Books, ...)
Küfür filtresi: LDNOOBW (CC-BY 4.0), yoksa yerel ek liste.

Çıktı: static/words/<code>_<size>.json  ({language, name, version, words}) ve
       static/words/manifest.json      (dil başına üretilebilen boyutlar)
Elle derlenmiş tr/en 200 ve 1k listelerine DOKUNMAZ (yalnızca 5k/10k üretir).

Kullanım (scratch venv):
  python -m venv .venv-wf && .venv-wf/Scripts/pip install wordfreq
  .venv-wf/Scripts/python scripts/wordlists/build.py [--only tr,de] [--dry]
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import unicodedata
import urllib.request
from pathlib import Path

import regex  # wordfreq bağımlılığı; \p{...} desteği için
import wordfreq

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "static" / "words"
CACHE = Path(os.environ.get("KIBO_WF_CACHE", ROOT / ".cache" / "wordlists"))

VERSION = 1
SIZES = {"200": 200, "1k": 1000, "5k": 5000, "10k": 10000}
HAND_MADE = {("tr", "200"), ("tr", "1k"), ("en", "200"), ("en", "1k")}
# Bu Zipf frekansının altındaki kelimeler gürültü sayılır (≈ milyar kelimede 1 kez = 0).
MIN_ZIPF = 1.5

# code: (id, nativeName, dir, caseLocale, alphabet-or-script, ldnoobw-code)
# alphabet: Latin diller için izinli küçük harfler (yabancı kelimeleri eler);
# "\p{Script=...}" ile başlıyorsa betik sınıfı + işaretler (\p{M}) kullanılır.
LAT = "abcdefghijklmnopqrstuvwxyz"
LANGS: dict[str, tuple[str, str, str, str, str, str | None]] = {
    "en": ("english", "English", "ltr", "en", LAT, "en"),
    "tr": ("turkish", "Türkçe", "ltr", "tr", "abcçdefgğhıijklmnoöprsştuüvyz", "tr"),
    "de": ("german", "Deutsch", "ltr", "de", LAT + "äöüß", "de"),
    "fr": ("french", "Français", "ltr", "fr", LAT + "àâæçéèêëîïôœùûüÿ", "fr"),
    "es": ("spanish", "Español", "ltr", "es", LAT + "áéíñóúü", "es"),
    "pt": ("portuguese", "Português", "ltr", "pt", LAT + "áâãàçéêíóôõú", "pt"),
    "it": ("italian", "Italiano", "ltr", "it", LAT + "àèéìíîòóùú", "it"),
    "nl": ("dutch", "Nederlands", "ltr", "nl", LAT + "éëïöüè", "nl"),
    "pl": ("polish", "Polski", "ltr", "pl", LAT + "ąćęłńóśźż", "pl"),
    "cs": ("czech", "Čeština", "ltr", "cs", LAT + "áčďéěíňóřšťúůýž", "cs"),
    "sk": ("slovak", "Slovenčina", "ltr", "sk", LAT + "áäčďéíĺľňóôŕšťúýž", None),
    "sl": ("slovenian", "Slovenščina", "ltr", "sl", LAT + "čšž", None),
    "sh": ("serbo-croatian", "Srpskohrvatski", "ltr", "hr", LAT + "čćđšž", None),
    "hu": ("hungarian", "Magyar", "ltr", "hu", LAT + "áéíóöőúüű", "hu"),
    "ro": ("romanian", "Română", "ltr", "ro", LAT + "ăâîșț", None),
    "sv": ("swedish", "Svenska", "ltr", "sv", LAT + "åäö", "sv"),
    "da": ("danish", "Dansk", "ltr", "da", LAT + "æøå", "da"),
    "nb": ("norwegian", "Norsk bokmål", "ltr", "nb", LAT + "æøå", "no"),
    "fi": ("finnish", "Suomi", "ltr", "fi", LAT + "äöå", "fi"),
    "is": ("icelandic", "Íslenska", "ltr", "is", LAT + "áðéíóúýþæö", None),
    "lt": ("lithuanian", "Lietuvių", "ltr", "lt", LAT + "ąčęėįšųūž", None),
    "lv": ("latvian", "Latviešu", "ltr", "lv", LAT + "āčēģīķļņšūž", None),
    "ca": ("catalan", "Català", "ltr", "ca", LAT + "àçéèíïóòúü", None),
    "id": ("indonesian", "Bahasa Indonesia", "ltr", "id", LAT, None),
    "ms": ("malay", "Bahasa Melayu", "ltr", "ms", LAT, None),
    "fil": ("filipino", "Filipino", "ltr", "fil", LAT + "ñ", "fil"),
    "vi": ("vietnamese", "Tiếng Việt", "ltr", "vi", None, None),  # hece tabanlı — ikinci aşama
    "ru": ("russian", "Русский", "ltr", "ru", "абвгдеёжзийклмнопрстуфхцчшщъыьэюя", "ru"),
    "uk": ("ukrainian", "Українська", "ltr", "uk", "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя", None),
    "bg": ("bulgarian", "Български", "ltr", "bg", "абвгдежзийклмнопрстуфхцчшщъьюя", None),
    "mk": ("macedonian", "Македонски", "ltr", "mk", "абвгдѓежзѕијклљмнњопрстќуфхцчџш", None),
    "el": ("greek", "Ελληνικά", "ltr", "el", "αβγδεζηθικλμνξοπρστυφχψωάέήίόύώϊϋΐΰς", None),
    "ar": ("arabic", "العربية", "rtl", "ar", r"\p{Script=Arabic}", "ar"),
    "fa": ("persian", "فارسی", "rtl", "fa", r"\p{Script=Arabic}", "fa"),
    "ur": ("urdu", "اردو", "rtl", "ur", r"\p{Script=Arabic}", None),
    "he": ("hebrew", "עברית", "rtl", "he", r"\p{Script=Hebrew}", None),
    "hi": ("hindi", "हिन्दी", "ltr", "hi", r"\p{Script=Devanagari}", "hi"),
    "bn": ("bengali", "বাংলা", "ltr", "bn", r"\p{Script=Bengali}", None),
    "ta": ("tamil", "தமிழ்", "ltr", "ta", r"\p{Script=Tamil}", None),
    "ko": ("korean", "한국어", "ltr", "ko", r"\p{Script=Hangul}", "ko"),
}
# Boşluksuz yazılan diller (ja, zh) ve hece tabanlı vi ikinci aşamada.
SKIP = {"vi"}

LDNOOBW = "https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/{}"


_EN: dict[str, float] | None = None


def EN_FREQS() -> dict[str, float]:
    global _EN
    if _EN is None:
        _EN = wordfreq.get_frequency_dict("en")
    return _EN


def profanity(code: str | None) -> set[str]:
    if not code:
        return set()
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / f"ldnoobw-{code}.txt"
    if not f.exists():
        try:
            with urllib.request.urlopen(LDNOOBW.format(code), timeout=30) as r:
                f.write_bytes(r.read())
        except Exception as e:  # ağ yoksa filtre boş kalır ama uyarı verilir
            print(f"  ! küfür listesi indirilemedi ({code}): {e}", file=sys.stderr)
            return set()
    words = set()
    for line in f.read_text(encoding="utf-8").splitlines():
        for w in line.strip().lower().split():
            if w:
                words.add(unicodedata.normalize("NFC", w))
    return words


def word_ok_fn(alphabet: str):
    if alphabet.startswith("\\p"):
        rx = regex.compile(rf"^(?:{alphabet}|\p{{M}})+$")
        return lambda w: bool(rx.match(w)) and any(unicodedata.category(c).startswith("L") for c in w)
    allowed = set(alphabet)
    return lambda w: all(c in allowed for c in w)


def build(code: str, dry: bool) -> dict:
    wid, native, direction, case_locale, alphabet, ldn = LANGS[code]
    ok = word_ok_fn(alphabet)
    bad = profanity(ldn)
    freqs = wordfreq.get_frequency_dict(code)
    en_freqs = EN_FREQS()
    zipf = lambda f: 9 + math.log10(f) if f > 0 else 0.0
    raw = wordfreq.top_n_list(code, 80000)
    top200 = set(raw[:200])
    is_latin = not alphabet.startswith("\\p")
    words: list[str] = []
    seen: set[str] = set()
    dropped = {"chars": 0, "short": 0, "profane": 0, "english": 0, "rare": 0}
    for w in raw:
        w = unicodedata.normalize("NFC", w)
        if w in seen:
            continue
        z = zipf(freqs.get(w, 0.0))
        if z < MIN_ZIPF:
            dropped["rare"] += 1
            break  # liste frekansa göre sıralı; gerisi daha seyrek
        if not ok(w):
            dropped["chars"] += 1
            continue
        if len(w) < 2 and w not in top200:
            dropped["short"] += 1
            continue
        if w in bad or any(len(b) >= 6 and b in w for b in bad):
            dropped["profane"] += 1
            continue
        # Latin betikli dillerde İngilizce sızıntısını ele: İngilizcede belirgin daha sık ise at.
        if is_latin and code != "en" and zipf(en_freqs.get(w, 0.0)) - z > 0.8:
            dropped["english"] += 1
            continue
        seen.add(w)
        words.append(w)
        if len(words) >= SIZES["10k"]:
            break

    sizes = [s for s, n in SIZES.items() if len(words) >= n]
    if not dry:
        OUT.mkdir(parents=True, exist_ok=True)
        for s in sizes:
            if (code, s) in HAND_MADE:
                continue
            data = {"language": code, "name": s, "version": VERSION, "words": words[: SIZES[s]]}
            (OUT / f"{code}_{s}.json").write_text(
                json.dumps(data, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8"
            )
    print(f"{code:4} {wid:16} {len(words):6} kelime  boyutlar={sizes}  elenen={dropped}")
    return {
        "code": code,
        "name": wid,
        "nativeName": native,
        "dir": direction,
        "caseLocale": case_locale,
        "sizes": sizes,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="virgülle ayrılmış dil kodları")
    ap.add_argument("--dry", action="store_true", help="dosya yazma, yalnızca rapor")
    ap.add_argument("--sample", type=int, default=0, help="her dilden ilk N kelimeyi yazdır")
    a = ap.parse_args()
    codes = [c for c in LANGS if c not in SKIP]
    if a.only:
        codes = [c for c in a.only.split(",") if c in LANGS]
    manifest = []
    for c in codes:
        m = build(c, a.dry)
        manifest.append(m)
        if a.sample:
            print("   ", " ".join(wordfreq.top_n_list(c, a.sample)))
    if not a.dry and not a.only:
        (OUT / "manifest.json").write_text(
            json.dumps({"version": VERSION, "source": "wordfreq (CC-BY-SA 4.0)", "languages": manifest},
                       ensure_ascii=False, indent="\t") + "\n",
            encoding="utf-8",
        )


if __name__ == "__main__":
    main()
