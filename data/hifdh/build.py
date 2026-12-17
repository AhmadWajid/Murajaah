"""Compile reviewed position files against pinned, independent sources. Python 3.10+."""
import argparse
import csv
from hashlib import sha256
import io
import json
from pathlib import Path
import re
import requests
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
EDITION = HERE.parent / "tajweed/edition-uthmani-hafs.json"
API = "https://quranenc.com/api/v1"
QSU_URL = "https://data.mendeley.com/public-api/zip/v7hyhk7krd/download/1"
CHECKSUMS = {
    "WBS": "fbc2ae6ef67b2ceb927442035174fd2baafaf66d0c088ec221e7d7e171fd3637",
    "QSU": "68d8171356f8ff018b7c9cf4a909a1b1b7249acd8e9ef67af6c7eb69c7b50a87",
}


def require(condition, error):
    if not condition:
        raise ValueError(error)


def digest(text):
    return sha256(text.encode()).hexdigest()


def download(url):
    response = requests.get(url, timeout=45)
    response.raise_for_status()
    return response.content


def sources(chapter, cache, refresh):
    cache.mkdir(exist_ok=True, parents=True)

    def read(name, url):
        path = cache / name
        if refresh or not path.is_file():
            result = download(url)
            if name.endswith(".json"):
                json.loads(result)
            tmp = path.with_suffix(".tmp")
            tmp.write_bytes(result)
            tmp.replace(path)
        return path.read_bytes()

    versions = json.loads(read("translations.json", API + "/translations/list/en?localization=en"))
    version = next(t["version"] for t in versions["translations"] if t["key"] == "english_hilali_khan")
    url = f"{API}/translation/sura/english_hilali_khan/{chapter}"
    entries = json.loads(read(f"hk-{chapter}.json", url))["result"]
    archive = read("qsu.zip", QSU_URL)
    return version, entries, archive


def qsu(archive, chapter):
    def rows(name):
        data = z.read(f"QSU Quran Semantic Units Dataset/{name}.csv")
        require(sha256(data).hexdigest() == CHECKSUMS[name], f"Unrecognized {name} data")
        return csv.DictReader(io.StringIO(data.decode("utf-8")))

    prefix = f"{chapter}:"
    tokens = {}
    with ZipFile(io.BytesIO(archive)) as z:
        spans = [(r["start_location"], r["end_location"]) for r in rows("QSU")
                 if r["start_location"].startswith(prefix)]
        for row in rows("WBS"):
            loc = row["location"]
            if loc.startswith(prefix):
                key, index = loc.rsplit(":", 1)
                seq = tokens.setdefault(key, [])
                require(int(index) == len(seq)+1, f"Non-sequential source {loc}")
                seq.append(row["word"])
    return tokens, spans


def letters(word):
    return re.sub("[^ء-غف-ي]", "", word.replace("ٱ", "ا"))


def compare(chapter, version, entries, wbs):
    edition = json.loads(EDITION.read_text())
    texts = {k: v for k, v in edition["ayahs"].items() if k.startswith(f"{chapter}:")}
    require(edition["id"] == "uthmani-hafs" and texts, "Missing Hafs edition")
    require(len(entries) == len(texts) == len(wbs), "Surah length mismatch")
    pins = {"chapter": chapter, "edition": edition["id"], "translation": "english_hilali_khan",
            "version": version, "ayahs": {}}
    location, ayahs = {}, {}
    for n, row in enumerate(entries, 1):
        ref = f"{chapter}:{n}"
        require(f'{row["sura"]}:{row["aya"]}' == ref, f"Missing or unordered {ref}")
        text = texts[ref]
        require(row["arabic_text"].replace("\xa0", " ") == text, f"Arabic mismatch at {ref}")
        prefix = "۞ " if text.startswith("۞ ") else ""
        words = text.removeprefix(prefix).split(" ")
        require(all(letters(t) for t in words), f"{ref} needs non-word mapping")
        # Only merge explicit vocatives. Never shift later indices to force a match.
        seq, cursor, joins, differences = wbs[ref], 0, [], {}
        for i, word in enumerate(words, 1):
            require(cursor < len(seq), f"{ref}:{i} missing source word")
            before = cursor
            if letters(seq[cursor]) == "يا" and letters(word) != "يا" and len(letters(word)) > 1:
                joins.append(i)
                cursor += 1
            require(cursor < len(seq), f"{ref}:{i} missing vocative")
            cursor += 1
            x, y = letters(word), letters("".join(seq[before:cursor]))
            if x != y:
                differences[str(i)] = [x, y]
            location[f"{ref}:{before+1}", "start"] = f"{ref}:{i}"
            location[f"{ref}:{cursor}", "end"] = f"{ref}:{i}"
        require(cursor == len(seq), f"{ref} needs explicit mapping")
        translation = row["translation"]
        require(translation.strip(), f"{ref} empty source translation")
        pins["ayahs"][ref] = {
            "arabic": digest(text), "english": digest(translation),
            "footnotes": digest(row["footnotes"]), "joins": joins, "spelling": differences,
        }
        ayahs[ref] = dict(prefix=prefix, words=words, translation=translation, footnotes=row["footnotes"])
    return pins, location, ayahs


def parse_word(spec, count, key):
    """References to English tokens, including noncontiguous and contextual matches."""
    indices = []
    for part in spec.removeprefix("~").split(","):
        require(re.fullmatch(r"[1-9]\d*(?:-[1-9]\d*)?", part), f"{key} bad token {part}")
        bounds = [int(t) for t in part.split("-")]
        require(bounds[0] <= bounds[-1] <= count, f"{key} outside translation")
        indices.extend(range(bounds[0], bounds[-1]+1))
    require(indices == sorted(set(indices)), f"{key} duplicate or reversed tokens")
    return {"tokens": indices, "indirect": spec.startswith("~"), "context": spec.startswith("~")}


def align(ref, entry, line):
    matches = list(re.finditer(r"\S+", entry["translation"]))
    pieces, links = [], []
    for group in line.split("/"):
        start = len(links)+1
        for token in group.split():
            links.append(parse_word(token, len(matches), f"{ref}:{len(links)+1}"))
        require(len(links) >= start, f"{ref} empty chunk")
        pieces.append({"start": start, "end": len(links)})
    require(len(entry["words"]) == len(links), f"{ref} word count mismatch")
    # Gaps (such as translator's parenthetical explanations) travel with the
    # preceding phrase. All source text is preserved, including punctuation.
    first = 1
    for i, piece in enumerate(pieces):
        future = links[piece["end"]:]
        last = min((x["tokens"][0] for x in future), default=len(matches)+1)-1
        subset = links[piece["start"]-1:piece["end"]]
        require(first <= last and all(first <= min(x["tokens"]) <= max(x["tokens"]) <= last
                                      for x in subset), f"{ref} English crosses chunk {i+1}")
        piece.update(enStart=first, enEnd=last)
        for word in subset:
            if any(set(word["tokens"]).intersection(other["tokens"])
                   for other in subset if other is not word and not other["indirect"]):
                word["context"] = True
        first = last+1
    entry.update(links=links, chunks=pieces)


def groups(ayahs, locations, spans):
    """Find a complete, non-overlapping QSU path respecting every study phrase."""
    starts, ends = {}, {}
    for ref, entry in ayahs.items():
        for chunk in entry["chunks"]:
            starts[f'{ref}:{chunk["start"]}'] = len(starts)
            ends[f'{ref}:{chunk["end"]}'] = len(ends)+1
    edges = {}
    for left, right in spans:
        a, b = locations.get((left, "start")), locations.get((right, "end"))
        if a in starts and b in ends:
            edges.setdefault(starts[a], []).append((ends[b], a, b))
    best = {len(starts): 0}
    path = {}
    for i in reversed(range(len(starts))):
        choices = [(best[j]+1, j, a, b) for j, a, b in edges.get(i, []) if j in best]
        if choices:
            best[i], j, a, b = max(choices)
            path[i] = (j, a, b)
    require(0 in best, "No full QSU path for these phrases. Review boundaries.")
    result, i = [], 0
    while i < len(starts):
        i, a, b = path[i]
        result.append([a, b])
    return result


def attach_expressions(ayahs, ranges):
    for ref, expressions in ranges.items():
        for a, b, left, right in expressions:
            require(any(c["start"] <= a <= b <= c["end"] and
                        c["enStart"] <= left <= right <= c["enEnd"]
                        for c in ayahs[ref]["chunks"]), f"{ref} misplaced expression {a}–{b}")
            for word in ayahs[ref]["links"][a-1:b]:
                require(left <= min(word["tokens"]) <= max(word["tokens"]) <= right,
                        f"{ref} context misses selected word")
                word["expression"] = [left, right]


def compile_chapter(folder, pins, locations, spans, ayahs):
    saved = json.loads((folder / "sources.json").read_text())
    require(saved == pins, "Source version, spelling or text changed. Compare a new worksheet before rebuilding.")
    lines = (folder / "en.align").read_text().splitlines()
    require(len(lines) == len(ayahs), "Expected one alignment per ayah")
    for (ref, entry), line in zip(ayahs.items(), lines):
        n, spec = line.split(": ", 1)
        require(n == ref.split(":")[1], f"Unexpected row at {ref}")
        align(ref, entry, spec)
    policy = json.loads((folder / "review.json").read_text())
    for ref, ranges in policy["keepTogether"].items():
        for start, end in ranges:
            require(any(c["start"] <= start <= end <= c["end"] for c in ayahs[ref]["chunks"]),
                    f"{ref} protected phrase {start}–{end} was split")
    for ref, stops in policy["fixedEnds"].items():
        require([c["end"] for c in ayahs[ref]["chunks"]] == stops, f"{ref} changed approved splits")
    attach_expressions(ayahs, policy["expressions"])
    for ref, entries in policy["context"].items():
        for note in entries:
            a, b = note["range"]
            require(any(c["start"] <= a <= b <= c["end"] for c in ayahs[ref]["chunks"]),
                    f"{ref} misplaced source note")
            require(note["quote"].strip() and not re.search("[a-zA-Z]", note["quote"]), "Expected Arabic excerpt")
        ayahs[ref]["context"] = entries
    units = groups(ayahs, locations, spans)
    return dict(schema=1, status="draft", chapter=pins["chapter"], name=policy["name"],
                source=pins["translation"], version=pins["version"], edition=pins["edition"],
                ayahs=ayahs, meaningUnits=units)


def report(data):
    flags = {}
    for ref, entry in data["ayahs"].items():
        shared = [i for i, w in enumerate(entry["links"], 1) if w["context"]]
        long = [[c["start"], c["end"]] for c in entry["chunks"] if c["end"]-c["start"] >= 7]
        if shared or long:
            flags[ref] = {"contextWords": shared, "longPhrases": long}
    return {"status": "pending linguistic and recitation review", "priorities": flags}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("chapter", type=int)
    parser.add_argument("--cache", type=Path, default=Path.home()/".cache/mquran-hifdh")
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--prepare", action="store_true", help="Generate numbered text and proposed source lock only")
    parser.add_argument("--reader", action="store_true", help="Also update the reader's validated chapter asset")
    args = parser.parse_args()
    chapter = args.chapter
    folder = HERE / str(chapter)
    args.out.mkdir(parents=True, exist_ok=True)
    version, entries, archive = sources(chapter, args.cache, args.refresh)
    wbs, spans = qsu(archive, chapter)
    pins, locations, ayahs = compare(chapter, version, entries, wbs)
    if args.prepare:
        (args.out/"candidate.json").write_text(json.dumps(pins, ensure_ascii=False, indent=2)+"\n")
        with (args.out/"worksheet.txt").open("w") as sheet:
            for key, item in ayahs.items():
                print(key, file=sheet)
                for seq in [item["words"], item["translation"].split()]:
                    print(" ".join(f"{i}·{w}" for i, w in enumerate(seq, 1)), file=sheet)
        print("Prepared alignment worksheet. Compare spelling differences and source pins before use.")
        return
    data = compile_chapter(folder, pins, locations, spans, ayahs)
    out = args.out
    for name, obj in [("review", report(data)), ("chapter", data)]:
        tmp = out / (name+".tmp")
        tmp.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
        tmp.replace(out / (name+".json"))
    (out/"index.html").write_text((HERE/"chapter.html").read_text())
    if args.reader:
        directory = HERE.parents[1]/"public/hifdh"
        directory.mkdir(parents=True, exist_ok=True)
        dest = directory/f"{chapter}.json"
        tmp = dest.with_suffix(".tmp")
        credits = {
            "translation": f"Hilali and Khan · QuranEnc.com · v{version}",
            "tafsir": "Al-Saʿdī · quran.ksu.edu.sa",
            "groups": "QSU v1 by Abdelraouf Abdelmonem Hawash, Tamer Medhat, Mahmoud Shams and Nora Mahmoud. Selected, aligned and subdivided. CC BY-NC 3.0. https://doi.org/10.17632/v7hyhk7krd.1",
        }
        tmp.write_text(json.dumps(dict(data, credits=credits), ensure_ascii=False, separators=(",", ":")))
        tmp.replace(dest)
    print(f"{len(ayahs)} ayahs, {sum(len(a['words']) for a in ayahs.values())} words, "
          f"{sum(len(a['chunks']) for a in ayahs.values())} phrases, "
          f"{len(data['meaningUnits'])} QSU units. Draft for review.")


if __name__ == "__main__":
    main()
