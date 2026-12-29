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
