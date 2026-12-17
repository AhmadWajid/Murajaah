# Hifdh study pipeline

The reader uses locally compiled draft data. The separate review page is for Al-Ahzab. No model, paid API, database, account, or live recitation behavior is involved. The compiler uses Python 3.10+ and Requests. It downloads public source data on the first run and caches it in `~/.cache/mquran-hifdh`. No user data is sent.

## Build and review

From the repository root, run the following commands. The final command serves only the generated review folder on the local machine.

```sh
python3 data/hifdh/build.py 33 --out /tmp/mquran-al-ahzab
python3 -B data/hifdh/test_build.py
python3 -m http.server 3220 --bind 127.0.0.1 --directory /tmp/mquran-al-ahzab
```

Open the [chapter](http://127.0.0.1:3220/) or append `#33-56` to jump directly to an ayah. The original ten-ayah pilot is independent. Changes to that pilot have no effect on the chapter.

The compiler assembles the chapter from the reader's Arabic, exact translation and footnotes, editorial word-to-translation positions, and source-verified semantic ranges. It does not generate religious explanations. The review page distinguishes three types of content.

- Gold highlights show English source tokens linked to the selected Arabic word. A shared expression can cover multiple words. When the translation conveys the meaning indirectly, the card opens the surrounding wording. The excerpt is a learning aid and may be incomplete in isolation.
- Green highlighting keeps the wider expression visible for selected context-sensitive words. The full translation retains the publisher's wording and notes. English word order can differ substantially from Arabic word order.
- Selected passages in the vocabulary panel include a short Arabic quotation from al-Saʿdī linked to the relevant ayah at King Saud University. Arabic before the quotation marks identifies the word or expression under discussion. A source link alone does not certify the alignments as scholarly tafsir.

All alignments and study divisions are drafts. Group labels are for memorization only. The compiler emits no approved pause, restart or audio loop points. Before publishing, have a qualified reviewer check every phrase and word in context, including the scope of negations, quoted speech, conditions and exceptions. Review stopping and starting separately. The generated `review.json` prioritizes indirect or shared matches and phrases of eight or more words. It is not exhaustive.

## Maintaining and extending the chapter

Use `python3 data/hifdh/build.py 33 --prepare --out /tmp/ahzab-source` to create a proposed source manifest and a numbered Arabic and English worksheet. Add `--refresh` to recheck upstream versions. For another chapter, substitute its number. Keep the worksheet outside source control. Verify spelling differences and joins against the reader and printed edition before accepting the new source manifest. If a translation changes, review affected alignments and notes before replacing any pins.

Each chapter folder contains three inputs.

- `sources.json` pins the edition and translation version, hashes each ayah, translation and footnotes, and records the expected QSU spelling differences and joined vocatives. The reader's section signs stay visible and do not count as words.
- `en.align` has one row per ayah in reading order. Each space-separated field corresponds to one Arabic word and selects one-based tokens in that ayah's published English translation. Use `3` for a single token, `3-5` for an inclusive span, `3,7-8` for separate matches, and `~` as a prefix for an indirect match. A slash separates study phrases. Unassigned translator explanations stay in the full text. A field never supplies new English wording. To revise an ayah edit its row and rebuild.
- `review.json` declares the chapter name, protected ranges, fixed study boundaries, wider expressions and linked commentary excerpts. Expression positions are inclusive Arabic first and last, then English first and last. These decisions require editorial work for each new chapter. The compiler selects a full, non-overlapping path through the QSU alternatives, preferring more groups where the chosen phrases permit it. It stops on a mismatch instead of guessing missing word meanings or splitting a protected phrase.

## Sources

- [Hilali and Khan, Surah Al-Ahzab](https://quranenc.com/en/browse/english_hilali_khan/33) via [QuranEnc.com](https://quranenc.com/en/home/api), version 1.1.3 for this build. Generated translation data stays local. Preserve original content, footnotes, source, version and attribution. Check current publisher terms and updates before any distribution.
- [Tafsir al-Saʿdī on 33:56](https://quran.ksu.edu.sa/tafseer/saadi/sura33-aya56.html) at King Saud University. The preview builds a direct link for each corresponding ayah. Excerpts are selected quotations and do not imply that the author approved these divisions.
- [Quran Semantic Units Dataset v1](https://data.mendeley.com/datasets/v7hyhk7krd/1) by Abdelraouf Abdelmonem Hawash, Tamer Medhat, Mahmoud Shams and Nora Mahmoud under [CC BY-NC 3.0](https://creativecommons.org/licenses/by-nc/3.0/). The grouping data adapts candidate selection, spelling alignment and subdivision. Use noncommercially with attribution. QSU supplies structural candidates only.

## Reader integration

To rebuild the local reader asset from the pinned inputs, run `python3 data/hifdh/build.py 33 --out /tmp/mquran-al-ahzab --reader`, then `npx tsx scripts/verify-hifdh.ts`. The reader loads `public/hifdh/33.json` when practice is opened, checks its Arabic against the displayed edition and shares one chapter request across ayahs. The file includes the entire published translation, footnotes and credits. Check the upstream version and permissions before any public deployment.

Open [33:40 in the reader](http://localhost:3217/quran?ayah=33:40&memorize=1). The reader includes all 114 chapters. An unavailable or mismatched asset falls back to whole-ayah recall. The previous ten-ayah pilot does not supply vocabulary or phrase divisions to this reader.

## Rebuild all 114 surahs

Rebuild chapter 33 first with the original command above. The following commands rebuild the other 113 chapters in a staging directory, verify them against the reader and install the validated files. Use a new, empty staging directory.

```sh
stage=$(mktemp -d)
python3 -B data/hifdh/corpus.py --out "$stage" &&
  HIFDH_DIR="$stage" npx tsx scripts/verify-hifdh.ts &&
  cp "$stage"/*.json public/hifdh/
```

Each chapter loads separately. The reader checks the edition, word positions, English ranges and complete phrase coverage before enabling practice. Phrase translations and English highlights always index the saved Hilali and Khan translation. Whitespace between tokens is normalized in the UI. Sources retains the original translation and footnotes.

The bulk pipeline uses [Quran.com word data](https://api.quran.com/api/v4/verses/by_chapter/1?words=true&word_fields=text_uthmani&per_page=300&language=en) to locate corresponding text. When a Hilali and Khan link only identifies surrounding text, the reader uses the corresponding English word gloss from Quran.com, labeled separately. The reader keeps the full Hilali and Khan wording intact. It verifies the Arabic text against QuranEnc, then compares word positions after normalizing script differences. Explicit exceptions cover the seven differences in tokenization and the spelling at 11:13. The lock pins the resulting inputs per chapter. Only use `--pin` after independently checking source changes. The upstream QSU files are separately pinned by checksum.

Entries in `positions.json` use the same position syntax as Al-Ahzab. An identical full Arabic word sequence and identical translation may reuse an earlier row. For partial coverage, `recurring.align` pins individual occurrences. Unpinned positions are automatic drafts. All three kinds of alignment need linguistic review.

Each row in `recurring.align` begins with `surah:ayah:firstWord` followed by one field per consecutive Arabic word. Each field uses the one-based English token positions of that particular ayah. For example, `2:21:8 14 14,15` links Arabic words 8 and 9 to token 14 and tokens 14–15 respectively. A single field pins one word. Repeated indices within a row preserve shared wording. The compiler rejects overlapping rows, collisions with unrelated links, positions outside the current study phrase and unused entries. Use a full row for indirect matches or revised phrase cuts and remove its partial rows. The initial occurrence list was assembled using bilingual phrase templates and lexical matches with position checks. It is a draft, even for repeated expressions.

`expressions.json` uses Al-Ahzab’s inclusive Arabic and English ranges to highlight context alongside a word. For example, both occurrences in 3:18 point to their own transliteration and accompanying explanation. Check every occurrence independently, including the scope of negations and exceptions. Punctuation, notes and word order can change between otherwise similar ayahs.

Candidate phrase cuts use QSU units, Arabic cues, English anchors and punctuation outside translator notes. The stages preserve complete text and allow an ayah to stay whole. A separate QSU path provides cross-ayah connections. For unresolved words, `passage` identifies the surrounding wording in the primary translation. Only these links carry `quranCom.text`. When a gloss repeats across consecutive distinct Arabic words, the compiler groups them using `quranCom.range`. A group must be inside one study phrase. Repetition of the same Arabic word alone does not trigger grouping. These broader ranges can overlap direct word matches. Review them in the full ayah, especially negations, exceptions, conditions, quotations and word order. Counts and index checks do not certify linguistic accuracy or appropriate stops. Only the existing Al-Ahzab notes contain selected tafsir quotations. Other chapters link to the source directly.

## Word alignment audit

Run the audit after rebuilding the reader. Use `--directory` for a staged build. It always checks the existing chapter 33 file separately.

```sh
python3 -B data/hifdh/audit.py --report ~/.cache/mquran-hifdh/word-review.tsv \
  --expressions ~/.cache/mquran-hifdh/expression-review.tsv
python3 -B data/hifdh/test_build.py
```

The audit checks all pinned occurrences and fallback glosses against the reader output. The wider count tracks Hilali and Khan alignment gaps even where Quran.com supplies a word meaning. The two Quran.com counts split this total by individual and shared wording. The expression report prioritizes repeated sequences of two to five words with the same search cues. New gaps counts only unresolved word positions not yet counted in an earlier row. The occurrence list retains overlapping examples for comparison.

The audit compares the old and new automatic matchers on the same explicit phrase boundaries, with reuse of Al-Ahzab examples disabled. Exact means identical English token positions. Partial means the position sets intersect but differ. Disjoint means they share no token. Wider means the matcher declined a direct assignment. The matching rules were developed with these drafts in view, so this is a regression check. Neither overlap nor exact agreement with an editorial draft establishes scholarly accuracy.

During compilation a second pass looks for repeated expressions and reordered wording. The compiler can also reuse short Al-Ahzab examples if both languages and the word cues match without conflicting positions. English search variants never supply reader wording. The review file lists every wider match by exact Arabic spelling, search cue and occurrence. Prioritize high-frequency cases and check the full translated ayah for each occurrence before adding source positions. Do not apply one dictionary sense to every occurrence of a spelling.
