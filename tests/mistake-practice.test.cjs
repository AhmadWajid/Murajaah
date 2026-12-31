const { test } = require('node:test');
const assert = require('node:assert/strict');
const { practiceQueue, practiceVisibility } = require('../src/lib/mistakePractice.ts');

const ordered = [
  { surah: 33, ayah: 55, wordPositions: [24, 25, 26] },
  { surah: 33, ayah: 57 },
  { surah: 67, ayah: 1, wordPositions: [1] },
];

test('practice starts at the current or next marked ayah, then wraps across surahs', () => {
  for (const [ref, expected] of [['all', 0], ['33:55', 0], ['33:56', 1], ['33:57', 1], ['33:58', 2], ['68:1', 0]]) {
    const { marks, index } = practiceQueue(ordered, ref, 0);
    assert.equal(index, expected);
    assert.deepEqual(marks, ordered);
  }
});

test('a surah session skips invalid marks and keeps missed words grouped', () => {
  const { marks, index } = practiceQueue([...ordered, {surah:33, ayah:74}], '33:57', 33);
  assert.equal(index, 1);
  assert.deepEqual(marks, ordered.slice(0, 2));
  assert.deepEqual(practiceQueue(ordered, 'all', 1), { marks: [], index: 0 });
  assert.deepEqual(practiceQueue(ordered, 'all', 67).marks, [ordered[2]]);
});

test('reveal uncovers only the current prompt and read mode never conceals words', () => {
  const open = { hideWords: false, hideMistake: false };
  for (const mode of ['marks', 'ayah', 'read']) assert.deepEqual(practiceVisibility(mode, true), open);
  assert.deepEqual(practiceVisibility('marks', false), { hideMistake: true, hideWords: false });
  assert.deepEqual(practiceVisibility('ayah', false), { hideMistake: false, hideWords: true });
  assert.deepEqual(practiceVisibility('read', false), open);
});

test('a whole-ayah flag can be narrowed to a phrase in either direction and refined by word', () => {
  const { mistakeRange, updateMistake } = require('../src/lib/mistakes.ts');
  const words = ['۞', 'a', 'b', 'a', 'c'].map((text, i) => ({ text, word: i + 1 }));
  assert.deepEqual(mistakeRange(words, 1, 3), [2, 3]);
  assert.deepEqual(mistakeRange(words, 4, 4), [4]);
  assert.deepEqual(mistakeRange(words, 2, 4), [2, 3, 4]);
  const full = updateMistake({}, 30, 28, 'ayah');
  const phrase = updateMistake(full, 30, 28, mistakeRange(words, 4, 2));
  assert.deepEqual(phrase['30:28'].wordPositions, [2, 3, 4]);
  const refined = updateMistake(phrase, 30, 28, [2, 4]);
  assert.deepEqual(Object.keys(refined), ['30:28']);
  assert.deepEqual(refined['30:28'].wordPositions, [2, 4]);
  assert.equal(updateMistake(refined, 30, 28, 'ayah')['30:28'].wordPositions, undefined);
});

test('the reader and practice use the same verse order for saved words and older flags', () => {
  const { mistakesInVerseOrder } = require('../src/lib/mistakes.ts');
  const words = { ...ordered[0], timestamp: '2026-12-29T12:00:00Z' };
  const marks = mistakesInVerseOrder({ '33:55': words, '2:12': true, '2:3': true, '2:2': false });
  assert.deepEqual(marks.map(m => [m.surah, m.ayah]), [[2, 3], [2, 12], [33, 55]]);
  assert.deepEqual(marks[2], words);
  assert.deepEqual(mistakesInVerseOrder({}), []);
});

test('surah dropdowns keep marks together in ayah order without reordering the source', () => {
  const { groupMistakesBySurah } = require('../src/lib/mistakes.ts');
  const input = [ordered[2], ordered[1], ordered[0]];
  const groups = groupMistakesBySurah(input);
  assert.deepEqual(Object.keys(groups), ['33', '67']);
  assert.deepEqual(groups[33], ordered.slice(0, 2));
  assert.deepEqual(groups[67], [ordered[2]]);
  assert.deepEqual(input, [...ordered].reverse());
  assert.deepEqual(groupMistakesBySurah([]), {});
});

test('custom practice mixes whole surahs with individual marks and stays scoped on jumps and removal', () => {
  const { practiceSelection } = require('../src/lib/mistakePractice.ts');
  const marks = [...ordered, {surah: 67, ayah: 9}, {surah: 112, ayah: 2}];
  const groups = [marks.slice(0, 2), marks.slice(2, 4), marks.slice(4)];
  const pick = practiceSelection(groups, new Set(['67:9', '33:57', '33:55']));
  assert.equal(pick, '33,67:9');
  const expected = [marks[0], marks[1], marks[3]];
  assert.deepEqual(practiceQueue(marks, 'all', 0, pick), {marks: expected, index: 0});
  assert.deepEqual(practiceQueue(marks, '67:9', 0, pick), {marks: expected, index: 2});
  assert.deepEqual(practiceQueue(marks.slice(1), '33:55', 0, pick), {marks: expected.slice(1), index: 0});
  assert.deepEqual(practiceQueue(marks, 'all', 0, '33:55,67:1').marks, [marks[0], marks[2]]);
  assert.deepEqual(practiceQueue(marks, 'all', 0, '33,112').marks, [marks[0], marks[1], marks[4]]);
  for (const empty of ['', '1:1', 'bad']) assert.deepEqual(practiceQueue(marks, 'all', 0, empty).marks, []);
});
