const { test } = require('node:test');
const assert = require('node:assert/strict');
const { reviewRanges, reviewSearch } = require('../src/lib/reviewRanges.ts');
const { pageReferences, pageForAyah } = require('../src/lib/readerIndex.ts');
const { createMemorizationItem } = require('../src/lib/spacedRepetition.ts');

test('finds whole surahs, individual ayahs and ranges in either script', () => {
  const sajdah = {surah:32, surahName:'As-Sajdah', ayahStart:1, ayahEnd:30};
  assert.deepEqual(reviewSearch('32'), [sajdah]);
  assert.deepEqual(reviewSearch('السجدة'), [sajdah]);
  assert.deepEqual(reviewSearch('as sajdah:11'), [{...sajdah, ayahStart:11, ayahEnd:11}]);
  assert.deepEqual(reviewSearch('٣٢:١١–٢٢'), [{...sajdah, ayahStart:11, ayahEnd:22}]);
  assert.deepEqual(reviewSearch('32:11 - 22'), reviewSearch('32:11–22'));
  for (const query of ['32:0', '32:22-11', '32:31', '115:1', '2:1-']) {
    assert.deepEqual(reviewSearch(query), [], query);
  }
});

test('multiple picks only merge adjacent ayahs in the same surah', () => {
  const verses = [3,1,3,4].map(ayah => ({surah:112, ayah}));
  verses.push({surah:113, ayah:1});
  assert.deepEqual(reviewRanges(verses).map(r => [r.surah, r.ayahStart, r.ayahEnd]),
    [[112,1,1], [112,3,4], [113,1,1]]);
});

test('a new multi-page review uses the reader’s local ruku boundaries', async () => {
  const review = await createMemorizationItem(30, 1, 60);
  for (const [ayah, ruku] of [[1,review.rukuStart],[60,review.rukuEnd]]) {
    const ref = pageReferences(pageForAyah(30, ayah)).find(a => a.surah.number === 30 && a.numberInSurah === ayah);
    assert.equal(ruku, ref.ruku);
  }
});

test('a duplicate in an add or edit leaves the complete schedule intact', async () => {
  const values = new Map();
  global.localStorage = {getItem:key => values.get(key) ?? null, setItem:(key,value) => values.set(key,value)};
  global.window = new EventTarget();
  const client = require('../src/lib/syncClient.ts');
  client.setSyncUser(null);
  const { addNewReviews, replaceReviewRange, getAllMemorizationItems } = require('../src/lib/storageService.ts');
  const first = {...await createMemorizationItem(32, 1, 11), reviewCount:9};
  const second = await createMemorizationItem(32, 11, 22);
  const third = await createMemorizationItem(32, 23, 30);
  await addNewReviews([first,second]);
  await assert.rejects(addNewReviews([third, {...first,reviewCount:0}]), /already scheduled/);
  await assert.rejects(replaceReviewRange(second.id,first), /already scheduled/);
  assert.deepEqual((await getAllMemorizationItems()).map(i => [i.id,i.reviewCount]), [[first.id,9],[second.id,0]]);
  await replaceReviewRange(second.id, third);
  assert.deepEqual((await getAllMemorizationItems()).map(i => i.id), [first.id, third.id]);
});
