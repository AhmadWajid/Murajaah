"""Rebuild the reader's other chapters from pinned data. No model or credentials."""
import argparse
from collections import Counter, defaultdict
from itertools import groupby
import csv
import io
import json
from pathlib import Path
import re
import unicodedata
from zipfile import ZipFile

from build import HERE, EDITION, CHECKSUMS, attach_expressions, download, sources, letters, require, digest, sha256

LOCK = HERE / "corpus.lock.json"
WORDS = "https://api.quran.com/api/v4/verses/by_chapter/{}?words=true&word_fields=text_uthmani&per_page=300&language=en"
# Where ordinary vocative joins alone cannot account for QSU tokenization.
QSU_JOINS = {
    "3:66": (1, 2), "3:119": (1, 2), "4:109": (1, 2), "47:38": (1, 2),
    "15:7": (1, 2), "20:94": (2, 3), "27:20": (4, 2), "36:22": (1, 2), "72:16": (1, 2),
}
# Reader index of a pair grouped as one in the word source, or the reverse.
PAIRS = {"2:181": 3, "8:6": 4, "13:37": 8, "37:130": 3}
JOIN = {"15:7": 1, "27:20": 4, "36:22": 1}
# Inclusive reader word and published English token boundaries. These are
# visual study subdivisions, never audio loop or recitation stop positions.
FIXED = {
    "2:282": [(3,4),(10,16),(14,26),(23,42),(27,51),(30,58),(34,66),(42,76),(48,83),(51,90),
              (55,99),(61,113),(65,119),(71,133),(77,145),(86,165),(90,171),(95,183),(102,199),
              (107,213),(110,222),(115,230),(120,242),(122,247),(124,251),(128,260)],
}


def read_units(archive):
    words, spans = defaultdict(list), defaultdict(list)
    with ZipFile(io.BytesIO(archive)) as z:
        def rows(name):
            raw = z.read("QSU Quran Semantic Units Dataset/" + name + ".csv")
            require(sha256(raw).hexdigest() == CHECKSUMS[name], "QSU edition changed")
            return csv.DictReader(io.StringIO(raw.decode()))
        for row in rows("WBS"):
            ref, n = row["location"].rsplit(":", 1)
            require(len(words[ref])+1 == int(n), ref)
            words[ref].append(row["word"])
        for row in rows("QSU"):
            a,b = row["start_location"],row["end_location"]
            require(a.split(":")[0] == b.split(":")[0], "Cross-surah QSU")
            spans[int(a.split(":")[0])].append((a,b))
    return words, spans


def units(entries, qsu, spans):
    """Choose the finest complete non-overlapping path, skipping mid-word endpoints."""
    starts, ends, order = {}, {}, []
    for ref, entry in entries.items():
        seq, cursor = qsu[ref], 0
        for i, word in enumerate(entry["words"], 1):
            n = 1
            if ref in QSU_JOINS and QSU_JOINS[ref][0] == i:
                n = QSU_JOINS[ref][1]
            elif letters(seq[cursor]) in ("يا","ويا","فيا") and letters(word) != letters(seq[cursor]):
                n = 2
            starts[f"{ref}:{cursor+1}"] = len(order)
            cursor += n
            order.append(f"{ref}:{i}")
            ends[f"{ref}:{cursor}"] = len(order)
        require(cursor == len(seq), f"Unmapped QSU words {ref}")
    edges = defaultdict(list)
    for a,b in spans:
        if a in starts and b in ends:
            edges[starts[a]].append(ends[b])
    best = {len(order): (0,None)}
    for i in reversed(range(len(order))):
        options = [(best[j][0]+1,-j) for j in edges[i] if j in best]
        if options:
            length, dest = max(options)
            best[i] = length, -dest
    require(0 in best, f"Incomplete QSU path {order[0]}")
    result, i = [], 0
    while i < len(order):
        j = best[i][1]
        result.append([order[i],order[j-1]])
        i = j
    return result


def skeleton(text):
    return letters(text).translate(str.maketrans("ىأإؤئآ","يااويا")).replace("ء","")


def align_words(ref, arabic, row):
    src = [w for w in row["words"] if w["char_type_name"] == "word"]
    result, i, j = [], 0, 0
    while i < len(arabic):
        a = 2 if PAIRS.get(ref) == i+1 else 1
        b = 2 if JOIN.get(ref) == i+1 else 1
        segment = src[j:j+b]
        x = skeleton("".join(arabic[i:i+a]))
        y = skeleton("".join(w["text_uthmani"] for w in segment))
        require(x == y or (ref,i,x,y) == ("11:13",2,"افتريه","افتراه"), f"Word mismatch {ref}:{i+1}")
        gloss = []
        for offset,w in enumerate(segment):
            require(w["position"] == j+offset+1 and w["translation"]["language_name"] == "english", ref)
            text = w["translation"]["text"].strip()
            require(text and "<" not in text, f"Bad gloss {ref}:{i+1}")
            if not gloss or text != gloss[-1]:
                gloss.append(text)
        result.extend([" ".join(gloss)]*a)
        i += a
        j += b
    require(j == len(src) and i == len(arabic), ref)
    return result


def prepare(chapter, cache, edition, pins):
    version, rows, archive = sources(chapter,cache,False)
    path = cache / f"words-{chapter}.json"
    if not path.exists():
        raw = download(WORDS.format(chapter))
        json.loads(raw)
        path.write_bytes(raw)
    word_rows = json.loads(path.read_bytes())["verses"]
    require(len(rows)==len(word_rows)==sum(k.startswith(f"{chapter}:") for k in edition), "Ayah count")
    entries = {}
    for number,(row, word_row) in enumerate(zip(rows,word_rows),1):
        ref = f"{chapter}:{number}"
        text = edition[ref]
        require(word_row["verse_key"] == ref == row["sura"]+":"+row["aya"], ref)
        require(row["arabic_text"].replace("\xa0"," ") == text and row["translation"].strip(), ref)
        prefix = "۞ " if text.startswith("۞ ") else ""
        words = text.removeprefix(prefix).split(" ")
        require(all(letters(x) for x in words), ref)
        entries[ref] = dict(prefix=prefix, words=words, translation=row["translation"], footnotes=row["footnotes"],
                            glosses=align_words(ref, words, word_row))
    pins[str(chapter)] = digest(json.dumps(entries,sort_keys=True))
    return entries, version, archive

# Match only against published words. Parenthetical explanations may be much
# longer than the ayah itself and must never move a boundary inside a note.
def tokens(text):
    ascii_text = unicodedata.normalize("NFKD",text.lower()).encode("ascii","ignore").decode()
    return re.findall("[a-z]+", ascii_text)


def outside(english):
    depth = 0
    for word in english:
        visible = []
        for ch in word:
            if ch in "([":
                depth += 1
            elif ch in ")]":
                depth = max(0,depth-1)
            elif not depth:
                visible.append(ch)
        yield "".join(visible), depth


WEAK = set("a an and as are at be by but for from he her him his i in is it its me my of on or our she so than that the their them then there these they this to us was we were which who with you your".split())
NEG = set("لا ولا فلا ألا إلا لن ولن فلن لم ولم فلم ليس وليس فليس ما وما إن وإن فإن من ومن كل على عن إلى في وفي من ثم أن حتى".split())
PAUSE = re.compile("[ۖۗۘۚ]")


def anchors(glosses, visible):
    def index(groups):
        loc = defaultdict(list)
        for i, group in enumerate(groups,1):
            for word in set(key(group))-WEAK:
                loc[word].append(i)
        return loc
    a,b = index(glosses),index(visible)
    return sorted(set((a[k][0],b[k][0]) for k in a if len(a[k])==len(b[k])==1))


def split(ref, entry, ends):
    words, glosses = entry["words"],entry["glosses"]
    english = entry["translation"].split()
    n,m = len(words),len(english)
    if ref in FIXED:
        require(FIXED[ref][-1] == (n,m), f"Changed pilot {ref}")
        return FIXED[ref]
    if n < 6 or ref.startswith("112:") or ref == "21:107":
        return [(n,m)]
    visible, depths = zip(*outside(english))
    pairs = anchors(glosses,visible)
    if n>=10:
        for k,(low,high) in locate(glosses,english).items():
            if set(key(glosses[k]))-WEAK:
                pairs.extend([(k+1,low+1),(k+1,high+1)])
    # A distant homonym can cross an entire clause. Discard outliers
    # contradicted by three independent local matches, never sort the text.
    pairs = sorted(set(pairs))
    pairs = [(a,b) for a,b in pairs if len({x for x,y in pairs
             if (x-a)*(y-b)<0 and abs(x-a)>2})<3]
    ar = list(map(letters,words))
    cuts = []
    for i in range(2,n-1):
        stop = PAUSE.search(words[i-1])
        unit = i in ends
        vocative = i==3 and ar[:3]==["يأيها","الذين","ءامنوا"]
        clause = ar[i].startswith(("و","ف")) and len(ar[i])>1 and n>=9
        if not (stop or unit or vocative or clause):
            continue
        if ar[i-1] in NEG or ar[i] in ("إلا","غير","سوى","ولكن","بل","أن","لئلا","حتى","وأنتم"):
            continue
        if PAIRS.get(ref) == i:
            continue
        # Do not isolate a negation from a following exception, or introduce a
        # visual break between a condition and its answer without a source mark.
        if not stop and not unit:
            start = cuts[-1][0] if cuts else 0
            if any(x in ("إذا","وإذا","فإذا","إن","وإن","فإن","لو","ولو","لولا","من","ومن","فمن") for x in ar[start:i]):
                continue
            if "إلا" in ar[i:] and any(x in ("ما","وما","لا","ولا","لم","لن","ليس") for x in ar[start:i]):
                continue
        # All unique content-word anchors must stay on their respective sides.
        left = [(a,b) for a,b in pairs if a<=i]
        right = [(a,b) for a,b in pairs if a>i]
        if not left or not right:
            continue
        low,high = max(b for a,b in left),min(b for a,b in right)
        if low>=high or max(a for a,b in left)<i-3 or min(a for a,b in right)>i+4:
            continue
        options = []
        for j in range(low,high):
            if depths[j-1] or not tokens(visible[j]):
                continue
            previous = visible[j-1].rstrip('"”’')
            if english[j].startswith(("[","(")) or previous.lower() in ("i.e.","e.g."):
                continue
            sentence = previous.endswith((".","!","?",";",":"))
            punctuation = sentence or previous.endswith(",")
            first = tokens(visible[j])[0]
            src = tokens(glosses[i])
            next_match = src and first == src[0]
            conjunction = first in ("and","or","then","so","but","if","when","verily","indeed","surely","thus","say")
            if first in ("except","unless","nor","until","than","save","without","while","that","whose","which","who"):
                continue
            if not punctuation and not (next_match and conjunction and (stop or unit)):
                continue
            if not (stop or unit or vocative) and not (next_match and conjunction and (sentence or first=="and")):
                continue
            # Reject a putative boundary that leaves a whole extra English
            # clause before the first matching word on either side.
            if any(visible[k].endswith((".",";","?","!")) for k in range(j,high-1)):
                continue
            if sum(bool(tokens(v)) for v in visible[j:high-1])>6 or sum(bool(tokens(v)) for v in visible[low:j])>6:
                continue
            score = 4*sentence + 2*punctuation + 3*bool(next_match) + 2*conjunction
            if score >= 4 or (punctuation and (stop or unit) and high-low<=3):
                options.append((score,j))
        if not options:
            continue
        options.sort(reverse=True)
        if len(options)>1 and options[0][0]==options[1][0]:
            continue
        j = options[0][1]
        a,b = cuts[-1] if cuts else (0,0)
        if i-a<2 or j-b<2 or m-j<2 or (not stop and not unit and not vocative and i-a<3):
            continue
        cuts.append((i,j))
    return cuts+[(n,m)]

# Equivalences are search keys only. The reader only sees the original
# published tokens. Never replace terms inside the translation itself.
EQUIVALENTS = {
    "indeed":"verily", "surely":"verily", "certainly":"verily",
    "whoever":"whosoever", "whatever":"whatsoever", "whomever":"whomsoever",
    "punishment":"torment", "vision":"eyes",
}


def key(s):
    return [EQUIVALENTS.get(t,t) for t in tokens(s.replace("believe[d]","believe"))]


def locate(glosses, english):
    visible = [word for word,_ in outside(english)]
    en = [key(s) for s in visible]
    values = [key(s) for s in glosses]
    matches, used = {}, set()
    # Search complete glosses first, counting all occurrences, then look for
    # variants between the nearest non-crossing, already matched words.
    for stage in range(4):
        candidates = {}
        for i,g in enumerate(values):
            if i in matches or not g:
                continue
            before = [hi for k,(lo,hi) in matches.items() if k<i]
            after = [lo for k,(lo,hi) in matches.items() if k>i]
            lo,hi = max(before,default=-1)+1,min(after,default=len(en))
            if stage==0:
                if not set(g)-WEAK:
                    continue
                lo,hi = 0,len(en)
            variants = [g]
            if stage==2:
                bare = key(re.sub(r"\([^)]*\)", "", glosses[i]))
                variants = [bare] if bare and bare!=g else []
                if len(g)>1 and g[0] in ("and","then","so"):
                    variants.append(g[1:])
            elif stage==3:
                core = [w for w in g if w not in WEAK]
                variants = [core] if core else []
            if not variants:
                continue
            possible = []
            for j in range(lo,hi):
                if not en[j] or j in used:
                    continue
                phrase = []
                for k in range(j,min(hi,j+len(g))):
                    if not en[k] or k in used:
                        break
                    phrase.extend(en[k])
                    if phrase in variants:
                        possible.append((j,k))
                    if len(phrase)>=len(g):
                        break
            if len(possible)==1:
                candidates[i]=possible[0]
            elif stage==0 and len(possible)>1 and set(g)-WEAK:
                occurrences = [p for p,v in enumerate(values) if v==g]
                if len(occurrences)==len(possible):
                    candidates[i]=possible[occurrences.index(i)]
        # Prefer a specific longer term over an overlapping function word.
        for i in sorted(candidates,key=lambda k: candidates[k][0]-candidates[k][1]):
            a,b = candidates[i]
            if any(j in used for j in range(a,b+1)):
                continue
            if sum(v==(a,b) for v in candidates.values())==1:
                matches[i] = (a,b)
                used.update(range(a,b+1))
    return matches



# These are lookup keys in the two English sources, never output strings.
# A variant does not authorize assigning English outside this study phrase.
LOOKUPS = {
    "indeed": ("truly",), "until": ("till",), "whatever": ("all that",),
    "what": ("that which", "all that"), "in it": ("therein",),
    "therein": ("in it",), "in them": ("therein",),
    "the worlds": ("the alamin",), "the wrongdoers": ("the zalimun",),
    "the good doers": ("the muhsinun",),
    "the book": ("the scripture",), "the prayer": ("as salat",),
    "zakah": ("zakat",), "the earth": ("the land",),
    "the sky": ("the heaven",), "the way": ("the path", "the cause"),
    "righteous deeds": ("righteous good deeds",), "all knower": ("all knowing",),
    "the one who": ("who",), "the one whom": ("whom",),
    "the ones who": ("those who",), "and not": ("nor",),
    "and those who": ("and those",), "those who": ("who",),
    "the disbelievers": ("the kafirun",), "the believers": ("the muminun",),
    "the polytheists": ("the mushrikun",),
    "the people": ("mankind",), "the mankind": ("mankind",),
    "god": ("ilah",), "the god": ("the ilah",),
    "o people": ("o mankind",), "the unseen": ("the ghaib",),
    "all knowing": ("all knower",),
    "all seeing": ("all seer",), "all hearing": ("all hearer",),
    "of it": ("thereof",), "from it": ("therefrom",), "to it": ("thereto",),
    "and whatever": ("and all that",), "and what": ("and that which", "and all that"),
    "most forgiving": ("oft forgiving",),
    "a clear": ("a plain",), "a sign": ("an ayah",), "the signs": ("the ayat",),
    "his signs": ("his ayat",), "our signs": ("our ayat",),
    "the straight path": ("the straight way",), "a path": ("a way",),
    "the path": ("the way",), "in the way": ("in the cause",),
}
# A match consisting only of grammatical particles is not a lexical anchor.
AUX = set("a an the and then so but am is are was were be been has have had do does did will shall would should may can could indeed verily".split())
SKIP = WEAK | AUX | set("nor no not never except neither only all every any if as one even there here who whom their it him them that what which when why how about over out up".split())



def arabic_key(word):
    # Ignore only pause signs. Keep the written vowels and affixes.
    return re.sub("[ۖ-ۜ]", "", word)


def english_key(word):
    return word.strip('.,!?:;”“"').casefold()


def remember(memory, entry):
    """Index short, self-contained bilingual examples from explicit positions."""
    english = entry["translation"].split()
    links = entry["links"]
    for p in entry["chunks"]:
        for i in range(p["start"]-1, p["end"]):
            for j in range(i+2, min(i+5, p["end"])+1):
                selected = links[i:j]
                if any(l["indirect"] for l in selected):
                    continue
                indices = {t for l in selected for t in l["tokens"]}
                lo, hi = min(indices), max(indices)
                if hi-lo > 8 or len(indices) != hi-lo+1:
                    continue
                if any(t in indices for l in links[:i]+links[j:] for t in l["tokens"]):
                    continue
                ar = tuple(map(arabic_key, entry["words"][i:j]))
                target = tuple(map(english_key, english[lo-1:hi]))
                offsets = tuple(tuple(k-lo for k in l["tokens"]) for l in selected)
                cues = tuple(entry["glosses"][i:j])
                memory[ar,cues].add((target,offsets))


def apply_examples(memory, ar, glosses, english, matches, blocked):
    """Copy indices only if both strings and all overlapping matches agree."""
    source = tuple(map(arabic_key, ar))
    target = tuple(map(english_key, english))
    options = defaultdict(set)
    for i in range(len(source)):
        for j in range(i+2, min(i+5,len(source))+1):
            for example, offsets in memory.get((source[i:j],tuple(glosses[i:j])), ()):
                hits = [k for k in range(len(target)) if target[k:k+len(example)]==example]
                if len(hits)!=1 or any(k in blocked for k in range(i,j)):
                    continue
                start = hits[0]
                if any(k < i and max(span)>=start or k>=j and min(span)<start+len(example)
                       for k,span in matches.items()):
                    continue
                proposal = {k:tuple(start+t for t in span) for k,span in enumerate(offsets,i)}
                if any(k in matches and matches[k]!=v for k,v in proposal.items()):
                    continue
                for k,span in proposal.items():
                    options[k].add(span)
    for k,choices in options.items():
        if len(choices)==1:
            matches[k] = next(iter(choices))


def refine(ar, glosses, english, original, memory=None):
    """Second pass on fixed phrase boundaries. All indices here are zero-based."""
    en = [key(s) for s,_ in outside(english)]
    words = [key(g) for g in glosses]
    matches = {i:tuple(range(a,b+1)) for i,(a,b) in original.items()}
    # A repeated target head or a competing negative can mislead an exact
    # fragment search. Keep such alternatives in context instead.
    for i,span in list(matches.items()):
        head = en[span[-1]]
        # Repeated heads across a crossed match can make the longest
        # match the wrong occurrence (e.g. repeated "and those" clauses).
        crossed = any((k-i)*(other[0]-span[0])<0 for k,other in matches.items())
        fragment = words[i] != [t for j in span for t in en[j]]
        # Don't mistake a different inflection nearby for a separate anchor.
        if fragment and len(head)==1 and len(head[0])>=5 and any(
                j not in span and len(other)==1 and
                re.sub(r"(?:ness|ening|ping|ing|ed|s)$","",other[0]) ==
                re.sub(r"(?:ness|ening|ping|ing|ed|s)$","",head[0])
                for j,other in enumerate(en)):
            del matches[i]
        elif crossed and len(span)>1 and en.count(en[span[0]])>1 and en.count(en[span[1]])>1:
            del matches[i]
        elif head and en.count(head)>1 and fragment and words.count(words[i])==1:
            del matches[i]
        elif len(span)==1 and head==["not"] and sum("not" in w for w in words)>1 and en.count(head)==1:
            del matches[i]
    blocked = original.keys()-matches.keys()
    if memory:
        apply_examples(memory,ar,glosses,english,matches,blocked)
    # The word source sometimes attaches one gloss to an entire expression.
    groups = []
    for i,g in enumerate(words):
        if i and g==words[i-1] and len(g)>0:
            groups[-1].append(i)
        else:
            groups.append([i])
    occupied = {j for span in matches.values() for j in span}
    def find(group, variants, allow_swap=False):
        lo = max((span[-1]+1 for k,span in matches.items() if k<group[0]),default=0)
        hi = min((span[0] for k,span in matches.items() if k>group[-1]),default=len(en))
        found = set()
        for j,first in enumerate(en):
            if not first or j in occupied:
                continue
            if j<lo-(3 if allow_swap else 0) or j>=hi+(3 if allow_swap else 0):
                continue
            text = []
            for k in range(j,min(j+8,len(en))):
                if not en[k] or k in occupied or k>=hi+(3 if allow_swap else 0):
                    break
                text.extend(en[k])
                if tuple(text) in variants:
                    found.add(tuple(range(j,k+1)))
        if len(found)==1:
            return found.pop()
    for stage in range(4):
        proposals = []
        for group in groups:
            i=group[0]
            if any(k in matches or k in blocked for k in group) or not words[i] or len(group)>3:
                continue
            g=words[i]
            if len(group)>1 and not set(g)-SKIP:
                continue
            bare=key(re.sub(r"\([^)]*\)", "", glosses[i]))
            variants=set()
            if stage==0:
                # Identical adjacent glosses and non-monotonic word order.
                if len(group)>1 or set(g)-SKIP or len(g)>1:
                    variants.add(tuple(g))
                if len(group)>1 and bare:
                    variants.add(tuple(bare))
            if stage==1:
                for seq in (g,bare):
                    for prefix in range(min(3,len(seq))):
                        if prefix and seq[prefix-1] not in AUX:
                            break
                        for alt in LOOKUPS.get(" ".join(seq[prefix:]),()):
                            variants.add(tuple(seq[:prefix]+alt.split()))
                            variants.add(tuple(alt.split()))
            if stage==2:
                # Require a unique lexical match for omitted auxiliaries.
                core = [w for w in g if w not in AUX and w not in WEAK]
                if set(core)-SKIP and len(core)<=3:
                    variants.add(tuple(core))
                if bare and set(bare)-SKIP:
                    variants.add(tuple(bare))
            if stage==3 and len(group)==1:
                # English may put a negative after the verb, as in "know not".
                # Require the identified adjacent verb AND a unique negative.
                if ("not" in g and set(g)<=AUX|{"not"} and sum("not" in w for w in words)==1
                        and en.count(["not"])==1 and i+1 in matches):
                    j=en.index(["not"])
                    verb=matches[i+1]
                    if j not in occupied and (j==verb[0]-1 or j==verb[-1]+1):
                        proposals.append((group,(j,)))
                continue
            if not variants:
                continue
            hit=find(group,variants,stage!=1)
            if hit:
                # Preserve as much of the actual gloss as the adjacent
                # unclaimed source wording supports.
                if stage==2:
                    lo,hi=hit[0],hit[-1]
                    while lo and lo-1 not in occupied and en[lo-1] and en[lo-1][0] in g:
                        if g.index(en[lo-1][0])>=g.index(en[lo][0]):
                            break
                        lo-=1
                    while hi+1<len(en) and hi+1 not in occupied and en[hi+1] and en[hi+1][0] in g:
                        if g.index(en[hi+1][0])<=g.index(en[hi][0]):
                            break
                        hi+=1
                    hit=tuple(range(lo,hi+1))
                proposals.append((group,hit))
        uses=Counter(j for _,hit in proposals for j in hit)
        for group,hit in proposals:
            if all(uses[j]==1 for j in hit):
                for i in group:
                    matches[i]=hit
                occupied.update(hit)
    return matches


def recurring_links(positions):
    """Load one-based source positions. Each occurrence is separately addressable."""
    rows = defaultdict(list)
    for line in (HERE/"recurring.align").read_text().splitlines():
        location, *fields = line.split()
        ref, start = location.rsplit(":", 1)
        require(ref not in positions and not ref.startswith("33:"), f"Conflicting full row {ref}")
        require(fields and int(start) >= 1 and all("~" not in f for f in fields),
                f"Expected direct or shared positions at {location}")
        rows[ref].append((int(start), fields))
    return rows


def anchors_for_phrase(rows, ref, start, end, en_start, en_end):
    """Check both sides of an expression against the active phrase."""
    from build import parse_word
    anchors = {}
    claimed = set()
    for first, fields in rows:
        if not start <= first <= end:
            continue
        require(first + len(fields) - 1 <= end, f"Expression crosses phrase {ref}:{first}")
        for pos, field in enumerate(fields, first):
            tokens = parse_word(field, en_end, f"{ref}:{pos}")["tokens"]
            require(pos-start not in anchors and en_start <= min(tokens) and claimed.isdisjoint(tokens),
                    f"Conflicting expression {ref}:{pos}")
            anchors[pos-start] = tuple(t-en_start for t in tokens)
        # Sharing is permitted within one expression only.
        for pos in range(first, first+len(fields)):
            claimed.update(en_start+t for t in anchors[pos-start])
    return anchors


def link_phrase(entry, a, b, end, last, memory=None, fixed=None):
    """Unresolved words show a surrounding bilingual span, not a guessed gloss."""
    glosses = entry["glosses"][a:end]
    english = entry["translation"].split()[b:last]
    original = locate(glosses,english)
    matches = refine(entry["words"][a:end],glosses,english,original,memory)
    if fixed:
        taken = {t for span in fixed.values() for t in span}
        require(not any(taken.intersection(span) for k,span in matches.items() if k not in fixed),
                "An expression overlaps a different word")
        matches.update(fixed)
    aligned = {k: (span[0],span[-1]) for k,span in matches.items()}
    uses = Counter(t for span in matches.values() for t in span)
    # Context can only be narrowed at boundaries with no crossed anchors.
    # Use the flanking words too, since English can express a word implicitly.
    windows = {}
    for i in aligned:
        lo,hi = aligned[i]
        if all((k<i and r<lo) or (k>i and l>hi) or k==i for k,(l,r) in aligned.items()):
            windows[i]=(lo,hi)
    links = []
    for i in range(len(glosses)):
        if len(glosses)==1 and not fixed:
            matches[i] = tuple(range(len(english)))
        if i in matches:
            links.append(dict(tokens=[b+j+1 for j in matches[i]],indirect=False,
                              context=any(uses[j]>1 for j in matches[i])))
            continue
        left = max((k for k in windows if k<i),default=0)
        right = min((k for k in windows if k>i),default=len(glosses)-1)
        lo = windows[left][0] if left else 0
        hi = windows[right][1] if right+1<len(glosses) else len(english)-1
        links.append(dict(tokens=list(range(b+lo+1,b+hi+2)),indirect=True,context=True,
                          passage=[a+left+1,a+right+1]))
    return links


def add_word_glosses(ref, entry):
    """Keep the two publishers separate. Never splice glosses into the translation."""
    glosses = entry["glosses"]
    links = entry["links"]
    require(len(glosses) == len(links) == len(entry["words"]), f"{ref} gloss count")
    # A single Quran.com gloss can span several different written words.
    # Repetition of the Arabic word itself does not imply a shared meaning.
    for _, group in groupby(range(len(links)), lambda i: glosses[i].casefold()):
        indices = list(group)
        if not any("passage" in links[i] for i in indices):
            continue
        words = [letters(entry["words"][i]) for i in indices]
        shared = len(indices)>1 and len(set(words))==len(words)
        first, last = indices[0]+1, indices[-1]+1
        if shared:
            require(all("passage" in links[i] for i in indices) and
                    any(p["start"]<=first<=last<=p["end"] for p in entry["chunks"]),
                    f"{ref}:{first} split word gloss")
        for i in indices:
            if "passage" in links[i]:
                require(tokens(glosses[i]), f"{ref}:{i+1} empty word gloss")
                links[i]["quranCom"] = {"text":glosses[i]}
                if shared:
                    links[i]["quranCom"]["range"] = [first,last]


def build(cache, directory, pin):
    from build import align
    edition = json.loads(EDITION.read_text())
    require(edition["id"]=="uthmani-hafs" and len(edition["ayahs"])==6236,"Reader edition")
    qsu, spans = read_units(sources(1,cache,False)[2])
    positions = json.loads((HERE/"positions.json").read_text())
    recurring = recurring_links(positions)
    contexts = json.loads((HERE/"expressions.json").read_text())
    pins, generated, stats = {}, {}, Counter()
    from build import compile_chapter, compare, qsu as chapter_units
    version, rows, archive = sources(33,cache,False)
    wbs, intervals = chapter_units(archive,33)
    lock,locations,chapter = compare(33,version,rows,wbs)
    saved = compile_chapter(HERE/"33",lock,locations,intervals,chapter)
    ahzab,_,_ = prepare(33,cache,edition["ayahs"],{})
    memory = defaultdict(set)
    for ref,entry in saved["ayahs"].items():
        remember(memory,dict(entry,glosses=ahzab[ref]["glosses"]))
    credits = json.loads((HERE.parents[1]/"public/hifdh/33.json").read_text())["credits"]
    memorized = {}
    for c in range(1,115):
        if c == 33:
            continue
        entries,version,_ = prepare(c,cache,edition["ayahs"],pins)
        require(version=="1.1.3", "Review QuranEnc update")
        groups = units(entries,qsu,spans[c])
        ends = defaultdict(set)
        for _,end in groups:
            r,i = end.rsplit(":",1)
            ends[r].add(int(i))
        for ref,entry in entries.items():
            identity = (tuple(entry["words"]),entry["translation"])
            if ref in positions:
                memorized[identity] = positions[ref]
            if identity in memorized:
                align(ref,entry,memorized[identity])
            else:
                rows = recurring.pop(ref, [])
                require(all(start <= len(entry["words"]) for start,_ in rows), f"Invalid word {ref}")
                chunks, links, a,b = [],[],0,0
                for i,j in split(ref,entry,ends[ref]):
                    chunks.append(dict(start=a+1,end=i,enStart=b+1,enEnd=j))
                    fixed = anchors_for_phrase(rows,ref,a+1,i,b+1,j)
                    links.extend(link_phrase(entry,a,b,i,j,memory,fixed))
                    stats["recurring words"] += len(fixed)
                    a,b=i,j
                entry.update(chunks=chunks,links=links)
            if ref in contexts:
                attach_expressions(entries, {ref:contexts.pop(ref)})
            add_word_glosses(ref,entry)
            del entry["glosses"]
            stats["ayahs"]+=1
            stats["phrases"]+=len(entry["chunks"])
            stats["words"]+=len(entry["words"])
            stats["passage"]+=sum("passage" in l for l in entry["links"])
        generated[c]=dict(schema=1,status="draft",chapter=c,source="english_hilali_khan",version=version,
                          edition=edition["id"],ayahs=entries,meaningUnits=groups,
                          credits=dict(credits,alignment=WORDS.format(c)))
    require(not recurring, f"Unused recurring rows {list(recurring)[:5]}")
    require(not contexts, f"Unused expression rows {list(contexts)[:5]}")
    if pin:
        LOCK.write_text(json.dumps(pins,indent=2)+"\n")
    require(pins==json.loads(LOCK.read_text()),"Input changed. Review sources before updating the lock.")
    directory.mkdir(parents=True,exist_ok=True)
    for c,chapter in generated.items():
        tmp=directory/f"{c}.tmp"
        tmp.write_text(json.dumps(chapter,ensure_ascii=False,separators=(",",":")))
        tmp.replace(directory/f"{c}.json")
    print(stats)


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path,default=Path.home()/".cache/mquran-hifdh")
    parser.add_argument("--out",type=Path,required=True)
    parser.add_argument("--pin",action="store_true")
    args=parser.parse_args()
    build(args.cache,args.out,args.pin)
