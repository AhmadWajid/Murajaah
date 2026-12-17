"""Validate the offline Hifdh drafts and optionally produce a static review copy."""
import argparse
import csv
from hashlib import sha256
from html import escape
import io
import json
from pathlib import Path
import re
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
QSU = "https://data.mendeley.com/datasets/v7hyhk7krd/1"
CHECKSUMS = {
    "WBS": "fbc2ae6ef67b2ceb927442035174fd2baafaf66d0c088ec221e7d7e171fd3637",
    "QSU": "68d8171356f8ff018b7c9cf4a909a1b1b7249acd8e9ef67af6c7eb69c7b50a87",
}
# Editorial regression cases, not a general classifier for waqf.
TOGETHER = {
    "33:40": [(1, 7)], "21:107": [(1, 5)], "31:7": [(1, 6), (7, 9), (10, 13)],
    "4:43": [(4, 8), (9, 12), (13, 19)], "2:255": [(1, 5), (20, 26), (33, 40)],
    "2:282": [(4, 10), (56, 61), (66, 71), (87, 90), (91, 95), (103, 107), (111, 115), (116, 120)],
    "112:1": [(1, 4)], "112:2": [(1, 2)], "112:3": [(1, 4)], "112:4": [(1, 5)],
}


def check(ok, message):
    if not ok:
        raise ValueError(message)


def validate(data, edition):
    check(data["version"] == 1 and data["status"] == "draft", "Only pilot drafts are supported")
    check(data["edition"] == edition["id"] == "uthmani-hafs", "Edition mismatch")
    check(data["ayahs"].keys() == TOGETHER.keys(), "Pilot references changed")
    words, starts, ends, all_ids = {}, set(), set(), []
    for ref, entry in data["ayahs"].items():
        text = edition["ayahs"][ref]
        check(sha256(text.encode()).hexdigest() == entry["sha256"], f"{ref} edition text changed")
        tokens = text.split(" ")
        check("۞" not in tokens, f"{ref} non-word sign needs mapping")
        words[ref] = tokens
        glosses = entry["glosses"]
        check(len(glosses) == len(tokens) and all(g.strip() for g in glosses), f"{ref} gloss coverage")
        ids = [f"{ref}:{n}" for n in range(1, len(tokens)+1)]
        all_ids.extend(ids)
        cursor = 1
        for chunk in entry["chunks"]:
            first, last = chunk["start"], chunk["end"]
            check(first == cursor and first <= last <= len(tokens), f"{ref} bad range at {cursor}")
            check(chunk["meaning"].strip(), f"{ref} missing meaning")
            for a, b in TOGETHER[ref]:
                check(not a <= last < b, f"{ref} protected phrase {a}–{b} was split")
            starts.add(ids[first-1])
            ends.add(ids[last-1])
            cursor = last + 1
        check(cursor == len(tokens)+1, f"{ref} missing final words")

    positions = {key: i for i, key in enumerate(all_ids)}
    cursor = 0
    for start, end in data["meaningUnits"]:
        check(start in starts and end in ends, f"Unit cuts a phrase {start}–{end}")
        check(positions[start] == cursor <= positions[end], f"Unit gap or overlap at {start}")
        a, b = start.rsplit(":", 1)[0], end.rsplit(":", 1)[0]
        if a != b:
            check((a, b) == ("112:3", "112:4"), f"Unexpected cross-ayah unit {start}")
        cursor = positions[end] + 1
    check(cursor == len(all_ids), "Incomplete unit coverage")
    return words


# Script differences observed in these ten ayahs. Only used for comparing tokens.
SPELLINGS = {
    "النبين": "النبيين", "أرسلنك": "أرسلناك", "للعلمين": "للعالمين",
    "يأيها": "ياأيها", "ءامنوا": "آمنوا", "الصلوة": "الصلاة", "سكرى": "سكارى",
    "لمستم": "لامستم", "السموت": "السماوات", "يوده": "يئوده", "شيا": "شيئا",
    "إحدىهما": "إحداهما", "تسموا": "تسأموا", "للشهدة": "للشهادة",
    "تجرة": "تجارة", "ءايتنا": "آياتنا",
}


def letters(token):
    return re.sub("[^ء-غف-ي]", "", token.replace("ٱ", "ا"))


def verify_qsu(path, data, words):
    def rows(name):
        content = archive.read(f"QSU Quran Semantic Units Dataset/{name}.csv")
        check(sha256(content).hexdigest() == CHECKSUMS[name], f"{name} checksum mismatch")
        return csv.DictReader(io.StringIO(content.decode()))

    with ZipFile(path) as archive:
        units = {(r["start_location"], r["end_location"]) for r in rows("QSU")}
        source = {key: [] for key in words}
        for row in rows("WBS"):
            ref, n = row["location"].rsplit(":", 1)
            if ref in source:
                check(int(n) == len(source[ref])+1, f"{ref} unexpected QSU position")
                source[ref].append(row["word"])

    first, last = {}, {}
    for ref, tokens in words.items():
        joins = {j["readerWord"]: j["qsuWords"] for j in data["ayahs"][ref].get("qsuJoins", [])}
        cursor = 1
        for n, token in enumerate(tokens, 1):
            a, b = joins.get(n, (cursor, cursor))
            check(cursor == a <= b <= len(source[ref]), f"{ref} invalid mapping at {n}")
            raw = letters(token)
            match = letters("".join(source[ref][a-1:b]))
            check(SPELLINGS.get(raw, raw) == match, f"{ref}:{n} mismatch {raw} vs {match}")
            first[f"{ref}:{n}"] = f"{ref}:{a}"
            last[f"{ref}:{n}"] = f"{ref}:{b}"
            cursor = b + 1
        check(cursor == len(source[ref])+1, f"{ref} unmatched QSU words")
    for a, b in data["meaningUnits"]:
        check((first[a], last[b]) in units, f"{a}–{b} missing in QSU")
    print("Matched every pilot word and selected unit against QSU v1.")


def render(data, words):
    nav, sections = [], []
    starts = {start: n for n, (start, _) in enumerate(data["meaningUnits"], 1)}
    for ref, entry in data["ayahs"].items():
        s, a = ref.split(":")
        anchor = f"v{s}-{a}"
        nav.append(f'<a href="#{anchor}">{ref}</a>')
        sections.append(f'<section id="{anchor}"><div class="head"><h2>{escape(entry["surah"])} {ref}</h2>'
                        '<a href="#top">All ayahs ↑</a></div>')
        if "cue" in entry:
            sections.append(f'<p class="cue">{escape(entry["cue"])}</p>')
        for chunk in entry["chunks"]:
            first, last = chunk["start"], chunk["end"]
            key = f"{ref}:{first}"
            if first == 1 or key in starts:
                if first != 1:
                    sections.append("</div>")
                if key in starts:
                    number = starts[key]
                    end = data["meaningUnits"][number-1][1]
                    end_ref = end.rsplit(":", 1)[0]
                    note = f" · continues through {end_ref}" if end_ref != ref else ""
                else:
                    note = " · continued"
                sections.append(f'<div class="unit"><div class="label">Group {number:02d}{note}</div>')
            phrase = " ".join(words[ref][first-1:last])
            sections.append(f'<article id="{anchor}-w{first}"><div lang="ar" dir="rtl">{escape(phrase)}</div>'
                            f'<p class="meaning">{escape(chunk["meaning"])}</p>'
                            f'<details><summary>Word meanings · {first}–{last}</summary>'
                            '<div class="vocab" dir="rtl">')
            for i in range(first-1, last):
                sections.append(f'<div class="word"><bdi lang="ar" dir="rtl">{escape(words[ref][i])}</bdi>'
                                f'<span dir="ltr">{escape(entry["glosses"][i])}</span></div>')
            sections.append("</div></details></article>")
        sections.append("</div>")
        if "note" in entry:
            sections.append(f'<aside>{escape(entry["note"])}</aside>')
        sections.append(f'<div class="refs"><a href="https://quran-uni.com/scripts/quran-encyclopedia/translation/english_hilali_khan/{s}/{a}">Full translation ↗</a>'
                        f'<a href="https://quran.ksu.edu.sa/tafseer/saadi/sura{s}-aya{a}.html">Al-Saʿdī ↗</a>'
                        f'<a href="https://api.quran.com/api/v4/verses/by_key/{ref}?words=true&amp;word_fields=text_uthmani&amp;translations=203">Word data ↗</a></div></section>')
    template = (HERE / "review.html").read_text()
    return template.replace("{{nav}}", "".join(nav)).replace("{{sections}}", "\n".join(sections))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--qsu", type=Path, help="Optional QSU v1 ZIP from Mendeley")
    parser.add_argument("--html", type=Path, help="Write a standalone review document")
    args = parser.parse_args()
    data = json.loads((HERE / "en.json").read_text())
    edition = json.loads((HERE.parent / "tajweed/edition-uthmani-hafs.json").read_text())
    words = validate(data, edition)
    if args.qsu:
        verify_qsu(args.qsu, data, words)
    print(len(words), "ayahs,", sum(map(len, words.values())), "words,",
          sum(len(v["chunks"]) for v in data["ayahs"].values()), "phrases,",
          len(data["meaningUnits"]), "meaning units. Editorial review pending.")
    if args.html:
        args.html.write_text(render(data, words), encoding="utf-8")


if __name__ == "__main__":
    main()
