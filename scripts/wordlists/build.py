#!/usr/bin/env python3
"""
Kibo kelime listesi üreticisi (Faz C).

Kaynak: wordfreq (Robyn Speer ve katkıcılar) verisi — CC-BY-SA 4.0.
  https://github.com/rspeer/wordfreq  (çoklu kaynak: Wikipedia, OpenSubtitles, Reddit, Google Books, ...)
Küfür filtresi: LDNOOBW (CC-BY 4.0), yoksa yerel ek liste.

Çıktı: static/words/<code>_<size>.json  ({language, name, version, words}) ve
       static/words/manifest.json      (dil başına üretilebilen boyutlar)
Elle derlenmiş tr/en 200 ve 1k listelerine DOKUNMAZ (yalnızca 5k/10k üretir).

İnceleme: her dil için scripts/wordlists/exclude/<code>.txt (satır başına bir kelime, # yorum)
elle gözden geçirilen çöpleri (özel ad, marka, İngilizce, kısaltma, parça, küfür) çıkarır.
JSON elle düzenlenmez — exclude listesi güncellenip üreteç yeniden çalıştırılır.
REVIEW_MAX: incelemeyi büyük boyutlarda geçemeyen dilde yayınlanan en büyük boyut (ör. "1k").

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

import re
import regex  # wordfreq bağımlılığı; \p{...} desteği için
import wordfreq

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "static" / "words"
EXCLUDE = Path(__file__).resolve().parent / "exclude"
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
    # Korece: wordfreq Korece'yi biçimbirimlere böler (는, 을, 하, 에 …) — yazma testi için
    # kullanılamaz (eojeol tabanlı ayrı bir kaynak gerekir). Manifestte YOK.
    "ko": ("korean", "한국어", "ltr", "ko", r"\p{Script=Hangul}", "ko"),
}
# Boşluksuz yazılan diller (ja, zh) ve hece tabanlı vi ikinci aşamada; ko yukarıdaki nedenle.
SKIP = {"vi", "ko"}
# İncelemeyi büyük boyutlarda geçemeyen diller: en fazla bu boyut yayınlanır.
# İnceleme (Faz C): fa/ur 5k–10k örneklerinde ~%17–20, hi/bn/ta ~%11–15 çöp (özel ad, parça,
# harf adı) kaldı → 10k yayınlanmaz.
# id/ms/fil: 10k ~%11–16 İngilizce/Taglish, özel ad, ek parçaları.
REVIEW_MAX: dict[str, str] = {
    "fa": "5k", "ur": "5k", "hi": "5k", "bn": "5k", "ta": "5k", "id": "5k", "ms": "5k", "fil": "5k",
}
# Dile özgü yasak harfler: standart Farsça/Urduca klavyede yazılmayan Arapça biçimler (ی ک ہ
# yerine ي ك ة ى ه). Desene negatif ileri bakış olarak girer → doğrulayıcı da uygular.
REJECT_CHARS: dict[str, str] = {"fa": "يىكة", "ur": "يىكةه"}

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


def word_pattern(alphabet: str, reject: str = "") -> str:
    """Hem Python `regex` hem JS (`u` bayrağı) ile aynı anlamda çalışan kelime deseni.

    Betik dillerinde: ilk karakter o betikten bir harf; sonrakiler o betikten (ya da Inherited)
    harf veya birleşik işaret. Rakam, noktalama, ZWNJ (Cf) ve başka betikler dışarıda kalır.
    Alfabe dillerinde: izinli küçük harf kümesi. Manifestte `pattern` olarak yayınlanır
    (scripts/validate-data.mjs aynı deseni kullanır).
    """
    neg = "(?!.*[" + reject + "])" if reject else ""
    if alphabet.startswith("\\p"):
        sc = alphabet
        return (
            "^" + neg + "(?:(?=" + sc + r")\p{L})(?:(?=[" + sc + r"\p{Script=Inherited}])[\p{L}\p{M}])*$"
        )
    return "^" + neg + "[" + "".join(sorted(set(alphabet))) + "]+$"


def word_ok_fn(alphabet: str, reject: str = ""):
    rx = regex.compile(word_pattern(alphabet, reject))
    return lambda w: bool(rx.match(w))


def load_exclude(code: str) -> set[str]:
    f = EXCLUDE / f"{code}.txt"
    if not f.exists():
        return set()
    out = set()
    for line in f.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if line:
            out.add(unicodedata.normalize("NFC", line))
    return out


def fix_word(code: str, w: str) -> str:
    w = unicodedata.normalize("NFC", w)
    if code == "el":
        # wordfreq casefold ς → σ yapar; Yunancada sözcük sonu sigma ς yazılır.
        w = re.sub("σ$", "ς", w)
    return w


def build(code: str, dry: bool) -> dict:
    wid, native, direction, case_locale, alphabet, ldn = LANGS[code]
    ok = word_ok_fn(alphabet, REJECT_CHARS.get(code, ""))
    bad = profanity(ldn)
    excl = load_exclude(code)
    freqs = wordfreq.get_frequency_dict(code)
    en_freqs = EN_FREQS()
    zipf = lambda f: 9 + math.log10(f) if f > 0 else 0.0
    raw = wordfreq.top_n_list(code, 80000)
    top200 = set(raw[:200])
    is_latin = not alphabet.startswith("\\p")
    words: list[str] = []
    seen: set[str] = set()
    dropped = {"chars": 0, "short": 0, "profane": 0, "english": 0, "excluded": 0, "rare": 0}
    for rw in raw:
        w = fix_word(code, rw)
        if w in seen:
            continue
        # Sıklık HAM anahtarla aranır: wordfreq bazı kelimeleri ayrışık saklar (el "μαΐου" =
        # ι + ̈ + ́); NFC anahtarla aranınca 0 çıkıp döngüyü erken kesiyordu (el yalnız 983 kelime).
        z = zipf(freqs.get(rw, 0.0) or freqs.get(w, 0.0))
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
        if w in excl:
            dropped["excluded"] += 1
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
    if code in REVIEW_MAX:
        sizes = sizes[: list(SIZES).index(REVIEW_MAX[code]) + 1]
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
        "pattern": word_pattern(alphabet, REJECT_CHARS.get(code, "")),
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
        # Yayınlanmayan dil/boyut dosyalarını sil (ör. ko, ya da REVIEW_MAX ile kısılan boyutlar).
        keep = {f"{m['code']}_{s}.json" for m in manifest for s in m["sizes"]}
        keep |= {f"{c}_{s}.json" for c, s in HAND_MADE}
        for f in OUT.glob("*_*.json"):
            if f.name not in keep:
                print(f"  - siliniyor: {f.name}")
                f.unlink()
        (OUT / "manifest.json").write_text(
            json.dumps({"version": VERSION, "source": "wordfreq (CC-BY-SA 4.0)", "languages": manifest},
                       ensure_ascii=False, indent="\t") + "\n",
            encoding="utf-8",
        )


if __name__ == "__main__":
    main()
