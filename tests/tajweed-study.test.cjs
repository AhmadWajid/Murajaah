const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getAyahReferences } = require('../src/lib/tajweed/edition.ts');
const { getAyahBreakdown, getAyahTajweed } = require('../src/lib/tajweed/tajweedEngineService.ts');
const { intersects, studyGuide } = require('../src/lib/tajweed/study.ts');
const { soundGroups } = require('../src/lib/tajweed/soundGroups.ts');

function study(surah, ayah, number) {
  const data = getAyahBreakdown(surah, ayah);
  const { words, examples } = studyGuide(data);
  const word = words.find(w => w.number === number);
  const matches = examples.filter(e => intersects(word, e.item));
  return { matches, sounds: soundGroups(data.pronunciation[word.index]) };
}

test('33:53 word 62 has one ṣilah, with its trigger visible and the separate iqlāb preserved', () => {
  const { matches, sounds } = study(33, 53, 62);
  assert.deepEqual(matches.map(e => e.item.hukumId), ['iqlab-noon', 'silah']);
  const [iqlab, silah] = matches;
  assert.match(iqlab.item.ruleLabelEn, /bāʾ/);
  assert.match(iqlab.item.ruleLabel, /الباء/);
  assert.equal(iqlab.guidance.condition, 'When joining');
  assert.equal(silah.item.text, 'هِۦٓ');
  assert.deepEqual(silah.words.map(w => w.number), [62, 63]);
  assert.equal(silah.item.source, 'Quran Lab');
  assert.equal(silah.guidance.rows[0][1], '4 or 5 counts');
  assert.match(silah.guidance.rows[1][1], /without stretching/);
  assert.match(sounds.at(-1).tip, /4 or 5 counts when joining/);
  const word = getAyahTajweed(33, 53).words[61];
  const rules = [...word.tajweedRules, ...word.overlappingRules ?? []];
  assert.equal(rules.filter(s => s.class === 'madd').length, 1);
  assert.match(rules.find(s => s.class === 'madd').hukumLabelEn, /Greater/);
});

test('33:53 word 15 pairs the two teaching scales and keeps both natural vowels', () => {
  const { matches } = study(33, 53, 15);
  const ranks = matches.filter(e => e.item.categoryId === 'tafkheem-ranks');
  assert.equal(ranks.length, 1);
  assert.equal(ranks[0].item.source, 'Quranpedia');
  assert.equal(ranks[0].item.text, 'ظِ');
  assert.deepEqual(ranks[0].guidance.rows, [['Ibn al-Jazarī','Level 5 of 5'],['Ibn al-Ṭaḥḥān','Level 3 of 3']]);
  assert.equal(matches.filter(e => e.item.hukumId === 'madd-tabee-kalimi').length, 2);
});

test('the same written word can contain distinct stretches, but one carrier cannot have two defaults', () => {
  const separated = study(2, 7, 7).matches.filter(e => e.item.topicId === 'madd');
  assert.deepEqual(separated.map(e => e.item.hukumId), ['munfasil']);
  assert.equal(separated[0].guidance.rows[1][1], '2 counts');
  const joined = study(2, 31, 12).matches.filter(e => e.item.topicId === 'madd');
  assert.deepEqual(joined.map(e => e.item.hukumId), ['munfasil', 'madd-muttasil']);
  assert.equal(joined[0].guidance.rows, undefined);
  assert.equal(joined[1].guidance.rows[1][1], '4, 5 or 6 counts');
});

test('a join into the next ayah is distinct from the stopped phonetic track', () => {
  for (const [s,a,id] of [[75,16,'silahJoin'], [80,24,'silahJoin'], [20,2,'munfasilJoin']]) {
    const data = getAyahBreakdown(s,a);
    const { words, examples } = studyGuide(data);
    const ending = examples.find(e => e.item.hukumId === id);
    assert.equal(ending.item.source, 'Murajaah');
    assert.equal(ending.guidance.rows[0][1], '4 or 5 counts');
    assert.equal(ending.words[0], words.at(-1));
    assert.ok(!examples.some(e => e.item.hukumId === 'madd-silah-sughra' && intersects(words.at(-1),e.item)));
    assert.doesNotMatch(soundGroups(data.pronunciation.at(-1)).at(-1).tip, /4 or 5/);
  }
});

test('alternate conditions are marked for wasl, rāʾ, qalqalah, tanween and an initial shaddah', () => {
  const lookup = (s,a,id) => studyGuide(getAyahBreakdown(s,a)).examples.find(e => e.item.hukumId === id);
  assert.equal(lookup(1,6,'shortened').guidance.rows[0][1], 'Short vowel only');
  assert.deepEqual(studyGuide(getAyahBreakdown(2,167)).examples.at(-1).guidance.rows.map(r => r[1]), ['Light','Heavy']);
  assert.equal(lookup(94,7,'qalqalah-mutatarrifa'), undefined);
  assert.equal(lookup(94,7,'qalqalah-kubra').guidance.condition,'When stopping');
  assert.equal(lookup(42,2,'qalqalah-kubra'), undefined);
  assert.equal(lookup(3,176,'tanweenHidden').guidance.condition,'When joining');
  assert.equal(lookup(3,176,'iwad').guidance.condition,'When stopping');
  assert.equal(lookup(2,105,'meem-mushaddadah').guidance.rows[0][0], 'Starting here');
  assert.equal(lookup(2,3,'leen-waw'), undefined);
  assert.ok(lookup(2,3,'daggerAlif'));
  const eased = studyGuide(getAyahBreakdown(41,44)).examples;
  const tasheel = eased.find(e => e.item.hukumId === 'tasheel');
  assert.ok(!eased.some(e => e.item.hukumId === 'madd-badal' && intersects(tasheel.words[0], e.item)));
});

test('the entire edition keeps separate conditions, origins and unique matches for each sound', () => {
  for (const ref of getAyahReferences()) {
    const data = getAyahBreakdown(...ref.split(':').map(Number));
    const { words, examples } = studyGuide(data);
    const groups = new Map();
    for (const { item, related, guidance, key } of examples) {
      assert.ok(item.source && item.start < item.end && item.end <= data.text.length, ref);
      if (groups.has(key)) assert.deepEqual(guidance, groups.get(key), ref);
      groups.set(key, guidance);
      if (item.text.includes(' ')) assert.equal(guidance.condition, 'When joining', ref);
      if (item.school) {
        const schools = [item, ...related].map(s => s.school);
        assert.equal(new Set(schools).size, schools.length, ref);
      }
    }
    for (const w of words) {
      const phones = data.pronunciation[w.index].sounds;
      const ids = phones.flatMap(p => p.ruleIds);
      const marks = examples.filter(e => intersects(w,e.item)).map(e => e.item);
      for (const [code, rule] of [['R184_SILAH_KUBRA','silah'], ['R186_MUNFASIL','munfasil'],
        ['R189_AARED','arid'], ['R190_LEEN','leenStop'], ['R185_MUTTASIL_WAQF','muttasilStop']]) {
        if (!ids.includes(code)) continue;
        const matches = marks.filter(m => m.hukumId === rule);
        assert.equal(matches.length, ids.filter(id => id === code).length, ref+' '+rule);
        for (const m of matches) assert.ok(!marks.some(o =>
          ['madd-silah-sughra','madd-tabee-kalimi','madd-badal','leen-yaa','leen-waw'].includes(o.hukumId)
          && o.start <= m.start && o.end > m.start), ref+' '+m.text);
      }
      if (ids.includes('R121_MADD_EWAD')) assert.ok(marks.some(m => ['iwad','madd-iwad'].includes(m.hukumId)), ref);
      if (ids.includes('R185_MUTTASIL')) assert.ok(marks.some(m => ['muttasil','madd-muttasil'].includes(m.hukumId)), ref);
      if (ids.includes('R144_IKHFA')) assert.ok(marks.some(m => /ikhfa-haqiqi|tanweenHidden|hiddenNoon|openingIkhfa/.test(m.hukumId)), ref);
      if (ids.some(id => /^R20[012]_/.test(id))) assert.ok(marks.some(m => m.topicId === 'qalqalah'), ref);
      if (ids.includes('R143_IQLAB')) assert.ok(marks.some(m => /iqlab/i.test(m.hukumId)), ref);
      if (ids.includes('R140_IZHAR_HALQI')) assert.ok(marks.some(m => ['izhar-halqi-tanween','tanweenClear'].includes(m.hukumId)), ref);
    }
  }
});
