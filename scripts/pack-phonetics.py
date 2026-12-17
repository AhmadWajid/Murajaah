"""Pack Quran Lab 1.1.0 into a lossless sound dictionary and a per-word index.

Run from repo root with the source directory as argument. NPL-1.2 applies
to the resulting data. See data/phonetics/LICENSE and README.md.
"""
import json
import re
import sys
from pathlib import Path

src = Path(sys.argv[1])
out = Path('data/phonetics')
edition = json.loads(Path('data/tajweed/edition-uthmani-hafs.json').read_text())['ayahs']
sounds = {}
verses = {}
rulings = {r['rule_id']: [r['name_en'], r['name_ar']]
           for r in map(json.loads, (src / 'rulings.jsonl').open())}

# Quran Lab separates two words here. The reader joins them in the rasm.
joins = {'15:7': 0, '27:20': 3, '36:22': 0}
total = 0
for row in map(json.loads, (src / 'quran_phonetics.jsonl').open()):
    key = f"{row['surah']}:{row['ayah']}"
    words = edition[key].split()
    positions = [i for i, w in enumerate(words) if re.search('[ء-غف-يٱ]', w)]
    groups = [[] for _ in words]
    # Muqatta'at are indexed separately for each spelled-out opening letter.
    extra = max(p['word_index'] for p in row['phones']) + 1 - len(positions)
    merge_at = joins.get(key, 0)
    if extra:
        assert extra > 0 and (key in joins or 'R011_MUQATTAAT' in row['phones'][0].get('rules', [])), key
    for phone in row['phones']:
        index = phone.pop('word_index')
        index -= min(extra, max(0, index - merge_at))
        assert all(rule in rulings or rule == 'EMIT' for rule in phone.get('rules', []))
        code = json.dumps(phone, sort_keys=True, separators=(',', ':'))
        groups[positions[index]].append(sounds.setdefault(code, len(sounds)))
        total += 1
    assert all(groups[i] for i in positions), key
    verses[key] = groups
assert total == 522475 and set(edition) == set(verses)
data = {'sounds': [json.loads(s) for s in sounds], 'ayahs': verses, 'rulings': rulings}
(out / 'hafs.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
