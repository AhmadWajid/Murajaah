"""Compare automatic word links to explicit draft alignments and queue unresolved words."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path

from build import EDITION, HERE, align, attach_expressions, require
from corpus import anchors_for_phrase, arabic_key, locate, prepare, recurring_links, refine


def compare(reference, cues):
    """Hold the editorial phrase cuts fixed. Do not feed reference links to either matcher."""
    counts = Counter()
    english = reference["translation"].split()
    for p in reference["chunks"]:
        a,b = p["start"]-1,p["enStart"]-1
        ar = reference["words"][a:p["end"]]
        source = english[b:p["enEnd"]]
        glosses = cues[a:p["end"]]
        baseline = locate(glosses,source)
        original = {i:range(x,y+1) for i,(x,y) in baseline.items()}
        improved = refine(ar,glosses,source,baseline)
        if len(ar)==1:
            original[0] = improved[0] = range(len(source))
        for name, predictions in (("before",original),("after",improved)):
            for i in range(len(ar)):
                actual = set(predictions.get(i,()))
                expected = {j-b-1 for j in reference["links"][a+i]["tokens"]}
                category = ("wider" if not actual else "exact" if actual==expected else
                            "partial" if actual & expected else "disjoint")
                counts[name,category]+=1
    return counts


def check_positions(ref, view, rows):
    """Verify every stored occurrence against the file actually served to readers."""
    count = 0
    for p in view["chunks"]:
        anchors = anchors_for_phrase(rows, ref, p["start"], p["end"], p["enStart"], p["enEnd"])
        for offset, tokens in anchors.items():
            i = p["start"] + offset
            link = view["links"][i-1]
            require(not link["indirect"] and link["tokens"] == [p["enStart"]+t for t in tokens],
                    f"{ref}:{i} recurring alignment drift")
        count += len(anchors)
    require(count == sum(len(fields) for _, fields in rows), f"Unmatched positions in {ref}")
    return count


def queue_expressions(queue, ref, view, glosses):
    """Rank repeated Arabic sequences with matching search cues, within study phrases."""
    for p in view["chunks"]:
        for i in range(p["start"]-1, p["end"]-1):
            for j in range(i+2, min(i+5, p["end"])+1):
                gaps = [k+1 for k in range(i,j) if "passage" in view["links"][k]]
                if gaps:
                    ar = tuple(map(arabic_key, view["words"][i:j]))
                    queue[ar,tuple(glosses[i:j])].append((ref, i+1, gaps))


def write_expressions(path, queue):
    # Greedily count each outstanding word only once. An occurrence can still
    # be listed in multiple expressions so that the reviewer sees all contexts.
    seen = set()
    ranked = []
    for key, rows in queue.items():
        if len(rows) > 1:
            words = {(ref,k) for ref,_,gaps in rows for k in gaps}
            ranked.append((key, rows, words))
    ranked.sort(key=lambda item: (-len(item[2]), -len(item[0][0]), item[0]))
    with path.open("w") as out:
        print("New gaps","Arabic","Quran.com search cues","Surah:ayah:first word",sep="\t",file=out)
        for (ar,cues), rows, words in ranked:
            new = words-seen
            if len(new) < 2:
                continue
            seen.update(new)
            print(len(new)," ".join(ar)," | ".join(cues),
                  " ".join(f"{r}:{i}" for r,i,_ in rows),sep="\t",file=out)


def audit(directory, cache, report, expressions=None):
    edition = json.loads(EDITION.read_text())["ayahs"]
    locks = json.loads((HERE/"corpus.lock.json").read_text())
    positions = json.loads((HERE/"positions.json").read_text())
    recurring = recurring_links(positions)
    contexts = json.loads((HERE/"expressions.json").read_text())
    phrases = defaultdict(list)
    results = defaultdict(Counter)
    queue = defaultdict(list)
    pins = {}
    stats = Counter()
    for c in range(1,115):
        entries = prepare(c,cache,edition,pins)[0]
        path = HERE.parents[1]/"public/hifdh" if c==33 else directory
        published = json.loads((path/f"{c}.json").read_text())["ayahs"]
        for ref,entry in entries.items():
            view = published[ref]
            for field in ("prefix","words","translation","footnotes"):
                require(entry[field]==view[field],f"{ref} changed {field}")
            if ref in recurring:
                stats["pinned recurring positions"] += check_positions(ref,view,recurring.pop(ref))
            ranges = contexts.pop(ref, [])
            for start,end,lo,hi in ranges:
                require(all(link.get("expression")==[lo,hi] for link in view["links"][start-1:end]),
                        f"{ref} missing expression")
            if expressions:
                queue_expressions(phrases,ref,view,entry["glosses"])
            if c==33 or ref in positions:
                if c!=33:
                    align(ref,entry,positions[ref])
                    attach_expressions(entries,{ref:ranges})
                    require(entry["links"]==view["links"] and entry["chunks"]==view["chunks"],
                            f"{ref} alignment drift")
                results["Al-Ahzab" if c==33 else "Other explicit rows"].update(compare(view,entry["glosses"]))
            for i,link in enumerate(view["links"]):
                stats["words"]+=1
                if "passage" in link:
                    gloss = link["quranCom"]
                    require(gloss["text"] == entry["glosses"][i],f"{ref}:{i+1} changed word gloss")
                    if "range" in gloss:
                        first,last = gloss["range"]
                        require(first<=i+1<=last and all(
                            entry["glosses"][j].casefold() == gloss["text"].casefold()
                            for j in range(first-1,last)),f"{ref}:{i+1} shared word gloss")
                        stats["Quran.com shared"]+=1
                    else:
                        stats["Quran.com single"]+=1
                    stats["wider"]+=1
                    queue[view["words"][i],entry["glosses"][i]].append(f"{ref}:{i+1}")
                else:
                    require("quranCom" not in link,f"{ref}:{i+1} source conflict")
                    stats["shared or indirect" if link["context"] else "individual"]+=1
    del pins["33"]
    require(not recurring, "Unknown recurring reference")
    require(not contexts, "Unknown expression reference")
    require(pins==locks,"Word or translation inputs changed")
    for group,counts in results.items():
        print(group)
        for name in ("before","after"):
            print(name, {label: counts[name,label] for label in ("exact","partial","disjoint","wider")})
    print(dict(stats))
    if expressions:
        write_expressions(expressions, phrases)
    if report:
        # Grouping is for reviewer triage only. Identical spellings need not
        # have the same meaning, so keep every occurrence individually addressable.
        with report.open("w") as out:
            print("Count","Arabic","Quran.com search cue","Surah:ayah:word",sep="\t",file=out)
            for (word,cue),refs in sorted(queue.items(),key=lambda item:-len(item[1])):
                print(len(refs),word,cue," ".join(refs),sep="\t",file=out)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path,default=Path.home()/".cache/mquran-hifdh")
    parser.add_argument("--directory",type=Path,default=HERE.parents[1]/"public/hifdh")
    parser.add_argument("--report",type=Path)
    parser.add_argument("--expressions",type=Path)
    args=parser.parse_args()
    audit(args.directory,args.cache,args.report,args.expressions)
