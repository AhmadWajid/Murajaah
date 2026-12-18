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

test('11:29 follows the highlighted sounds within word 1 and keeps later madd in place', () => {
  const { matches } = study(11, 29, 1);
  assert.deepEqual(matches.map(e => e.item.hukumId), [
    'madd-tabee-kalimi', 'tafkheem-rank-1-tahhan', 'leen-waw', 'mutamathilain-izhar',
  ]);
  const { examples } = studyGuide(getAyahBreakdown(11, 29));
  assert.deepEqual(examples.slice(0, 9).map(e => e.words[0].number), [1, 1, 1, 1, 2, 3, 3, 4, 5]);
  assert.equal(examples[0].key, examples[8].key);
});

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
    for (let i = 1; i < examples.length; i++) {
      assert.ok(examples[i-1].target.start <= examples[i].target.start, ref);
      assert.ok(examples[i-1].words[0].number <= examples[i].words[0].number, ref);
    }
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

test('Hūd 11:41 keeps the jīm, imālah and final madd visually distinct in both tabs', () => {
  const data = getAyahBreakdown(11,41);
  const { matches, sounds } = study(11,41,6);
  const targetText = id => {
    const {target} = matches.find(e => e.item.hukumId === id);
    return data.text.slice(target.start, target.end);
  };
  assert.equal(targetText('qalqalah-sughra'), 'جۡ');
  assert.equal(targetText('raLight'), 'ر۪');
  assert.equal(targetText('imala'), 'ر۪ىٰ');
  assert.equal(targetText('madd-tabee-kalimi'), 'ا');
  assert.equal(sounds[2].rule, 'Imālah');
  assert.equal(sounds[2].glyph, 'ر۪ىٰ');
  const { readingRuns } = require('../src/lib/tajweed/arabicShaping.ts');
  const runs = readingRuns('مَجۡر۪ىٰهَا', sounds.flatMap(g => g.marks), 0, true);
  assert.deepEqual(runs.map(r => [r.text, r.topicId]), [
    ['مَ','letter'], ['جۡ','qalqalah'], ['ر۪ىٰ','letter-relations'], ['هَا','madd'],
  ]);
});

test('the trigger stays in the example without taking the target color', () => {
  const select = (s,a,id) => {
    const data = getAyahBreakdown(s,a);
    const e = studyGuide(data).examples.find(e => e.item.hukumId === id);
    return [e.words.length, data.text.slice(e.target.start, e.target.end)];
  };
  assert.deepEqual(select(33,53,'iqlab-noon'), [2,'نۢ']);
  assert.deepEqual(select(2,6,'madd-muttasil'), [1,'آ']);
  assert.deepEqual(select(2,6,'raa-tafkheem'), [1,'رُ']);
  assert.deepEqual(select(2,6,'raLight'), [1,'رۡ']);
  assert.deepEqual(select(2,93,'badal'), [1,'ي']);
  assert.deepEqual(select(106,2,'badal'), [1,'ۦ']);
  assert.deepEqual(select(81,8,'badal'), [1,'ۥ']);
  assert.deepEqual(select(1,7,'madd-lazim-kalimi-muthaqqal'), [1,'آ']);
  assert.deepEqual(select(2,2,'leen-yaa'), [1,'يۡ']);
});

test('merged glides, doubled stops and vowels at a pause have separate conditions', () => {
  const examples = (s,a) => studyGuide(getAyahBreakdown(s,a)).examples;
  const echo = (s,a) => examples(s,a).find(e => e.item.hukumId === 'qalqalah-kubra').guidance;
  assert.equal(echo(112,3).rows[0][1], 'Light echo');
  assert.equal(echo(94,7).rows[0][1], 'Light echo');
  assert.equal(echo(112,1).rows[0][1], 'Read the vowel without an echo');
  assert.equal(echo(111,1).rows[1][1], 'Strongest echo');
  const merged = examples(2,61).find(e => e.item.hukumId === 'mergeWaw');
  assert.equal(merged.words.length, 2);
  assert.deepEqual(merged.guidance.rows.map(r => r[1]), ['One doubled wāw','End with the soft “aw” glide']);
  assert.ok(!examples(68,6).some(e => e.item.hukumId === 'leen-yaa'));
  assert.ok(examples(68,6).some(e => e.item.hukumId === 'mergeYa'));
});

test('all sound steps have in-word targets and each echo matches the same letter, strength and reader highlight', () => {
  const { readingRuns } = require('../src/lib/tajweed/arabicShaping.ts');
  const letters = {qaf:'ق', tah:'ط', beh:'ب', jeem:'ج', dal:'د'};
  let echoes = 0, steps = 0;
  for (const ref of getAyahReferences()) {
    const args = ref.split(':').map(Number);
    const data = getAyahBreakdown(...args);
    const { words, examples, marks } = studyGuide(data);
    const reader = getAyahTajweed(...args);
    for (const {item,target,words:[word]} of examples) {
      assert.ok(target.start >= word.start && target.end > target.start && target.end <= data.text.length, ref);
      if (/^raa?-/.test(item.hukumId) || /^ra[A-Z]/.test(item.hukumId))
        assert.match(data.text.slice(target.start,target.end), /^ر\p{M}*$/u, ref);
      if (item.topicId === 'noon-tanween' || item.topicId === 'meem-sakinah')
        assert.ok(target.end <= word.end, ref);
    }
    for (const word of words) {
      const spoken = data.pronunciation[word.index];
      const groups = soundGroups(spoken);
      let previous = -1;
      for (const {range} of groups) {
        assert.ok(range && previous <= range.start && range.start < range.end && range.end <= word.text.length, ref+' '+word.text);
        previous = range.start;
        steps++;
      }
      const runs = readingRuns(word.text, groups.flatMap(g => g.marks), 0, true);
      assert.equal(runs.map(r => r.text).join(''), word.text);
      const heard = groups.filter(g => g.phones[0].qalqalah);
      const written = examples.filter(e => e.item.topicId === 'qalqalah' && intersects(word,e.target));
      assert.equal(written.length, heard.length, ref+' '+word.text);
      heard.forEach(({range, phones:[sound]},i) => {
        const {item,target,guidance} = written[i];
        const start = target.start - word.start;
        const end = target.end - word.start;
        assert.equal(range.start, start, ref);
        echoes++;
        if (item.hukumId === 'openingEcho') {
          assert.equal(word.text[start], 'ص');
          assert.equal(sound.base, 'dal');
          return;
        }
        assert.equal(range.end, end, ref);
        assert.equal(word.text[start], letters[sound.base], ref);
        assert.match(word.text.slice(start+1,end), /^\p{M}*$/u, ref);
        assert.equal(sound.qalqalah, item.hukumId !== 'qalqalah-kubra' ? 'sughra'
          : guidance.title.includes('strongest') ? 'akbar' : 'kubra', ref);
        assert.ok(marks.some(m => m.topicId === 'qalqalah' && m.start === target.start && m.end === target.end), ref);
        const ink = reader.words[word.index].tajweedRules.find(r => r.class === 'qalqalah' && r.startIndex === start);
        assert.equal(ink?.endIndex, end, ref+' '+word.text);
      });
    }
  }
  assert.equal(steps, 260483);
  assert.equal(echoes, 3837);
});
