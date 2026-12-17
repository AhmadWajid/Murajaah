# Quran Lab phonetics

`hafs.json` is a compact derivative of [Quran Lab, Quran Tajweed Phonetics 1.1.0](https://huggingface.co/datasets/Quran-Lab/quran-tajweed-phonetics/tree/f75fc81cf7dbf944a5f9b098ccd708d84e4cacf1).
It is distributed under [NPL-1.2](LICENSE). Keep this feature free of charge and advertising. Distribute derivatives under the same license.

To rebuild, put the pinned quran_phonetics.jsonl and rulings.jsonl files in a folder and run `python3 scripts/pack-phonetics.py /path/to/folder`. The packer groups phones by the reader's written words, handles joined words and spelled-out chapter initials, and interns duplicate records. The Qur'an text is served separately from the existing Hafs edition. The phonetic reading starts at each ayah and stops at its end. Alternate joins and mid-ayah pauses aren't generated.
