# Hifdh content pilot

Ten English drafts for **private review**. The app does not load this directory. No draft controls playback, pausing, restart positions or user progress. No model credentials or network calls are required to check or render the drafts.

From the repository root, run `python3 data/hifdh-pilot/review.py --html /tmp/hifdh.html`. To also verify the source alignment, add `--qsu /path/to/download.zip` with the original [QSU version 1 archive](https://data.mendeley.com/public-api/zip/v7hyhk7krd/download/1). The archive stays outside the repository. The review copy uses the same externally hosted Hafs font as the reader and links out to the original sources.

## Reading the data

- Addresses are one-based inclusive surah, ayah and reader word positions. The edition and SHA-256 for each ayah pin the exact text. The original Arabic is rendered from the existing Hafs edition. No AI-generated Arabic or retyped verse text is used.
- Each ordered gloss belongs to one displayed word, independently of study phrase boundaries. A phrase contains an inclusive word range and a contextual English meaning. A cue is a memory aid. Long conditional sequences can span phrases within one group.
- Each meaning unit selects a single QSU candidate, mapped to reader positions. The selected units cover the pilot exactly once, even across 112:3–4. The source has overlapping alternatives. The two opening words of 4:43 and 2:282 in QSU correspond to one reader word each. The spelling checks are specific to this sample. An unexpected mapping must be reviewed before expanding coverage.
- This is a fixed sample. Changing the reference set requires revisiting the protected phrases and any non-word signs. The checks catch structural regressions. They cannot determine that a translation or a recitation boundary is correct.

## Sources and review

The review document links every ayah to the consulted Arabic and full Hilali and Khan translation on the Noble Qur’an Encyclopedia, Quran.com word data, and al-Saʿdī at King Saud University. The English is original draft study wording, not quotations or a published translation. At 33:40 the word API repeats a multiword gloss at positions 13 and 14. The draft separates the verb and subject. At 4:43 the wording follows one interpretation and needs particular scrutiny.

Before using the material for memorization, have a qualified reviewer examine the phrase meanings, glosses and dependencies in their full context, especially negations, exceptions and conditionals. Assess stopping and resuming separately with a teacher of waqf and ibtida. No review sign-off is recorded here. For later releases, attach review decisions to the edition and exact word ranges and invalidate them on content changes.

The selected boundary data adapts [Quran Semantic Units Dataset v1](https://doi.org/10.17632/v7hyhk7krd.1) by Abdelraouf Abdelmonem Hawash, Tamer Medhat, Mahmoud Shams and Nora Mahmoud under [CC BY-NC 3.0](https://creativecommons.org/licenses/by-nc/3.0/). Changes include selection, word alignment and visual subdivisions. Keep this derivative noncommercial and preserve attribution. The source authors do not endorse the draft.
