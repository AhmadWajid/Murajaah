const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getReaderPage, getPageTranslation, withTranslation, getReviewPassage } = require('../src/lib/readerPage.ts');

test('Arabic is available while a translation is pending and stays cached independently', async t => {
  let release;
  const delayed = new Promise(resolve => { release = resolve; });
  const page = {number:1, ayahs:[{number:1,text:'first'}, {number:2,text:'second'}]};
  const calls = t.mock.method(global, 'fetch', async url => {
    if (url.startsWith('/api/')) return {ok:true, json:async () => page};
    await delayed;
    return {ok:true, json:async () => ({data:{ayahs:[{number:2,text:'two'}, {number:1,text:'one'}]}})};
  });
  const pending = getPageTranslation(1, 'en.hilali');
  const arabic = await getReaderPage(1);
  assert.equal(arabic.ayahs[0].text,'first');
  release();
  const translated = withTranslation(arabic, await pending);
  assert.deepEqual(translated.ayahs.map(a => a.translation), ['one','two']);
  assert.equal((await getReaderPage(1)).ayahs[0].translation, undefined);
  assert.equal(calls.mock.callCount(), 2);
});

test('failed reader and translation requests can be retried', async t => {
  let offline = true;
  t.mock.method(global, 'fetch', async () => {
    if (offline) throw new Error('offline');
    return {ok:true, json:async () => ({number:2, data:{ayahs:[{number:8,text:'ok'}]}})};
  });
  await assert.rejects(getReaderPage(2), /offline/);
  assert.equal((await getPageTranslation(2,'en.hilali')).size, 0);
  offline = false;
  assert.equal((await getReaderPage(2)).number,2);
  assert.equal((await getPageTranslation(2,'en.hilali')).get(8),'ok');
});

test('review requests share pending text and retry incomplete passages', async t => {
  let rows = [{ayah:1,text:'first'}];
  const calls = t.mock.method(global, 'fetch', async () => ({ok:true, json:async () => rows}));
  await assert.rejects(getReviewPassage(30,1,2), /Incomplete/);
  rows = [...rows, {ayah:2,text:'second'}];
  const requests = [getReviewPassage(30,1,2), getReviewPassage(30,1,2)];
  assert.deepEqual(await Promise.all(requests), [rows,rows]);
  assert.equal(calls.mock.callCount(), 2);
});

test('reading layout persists separately from single and two-page settings', async t => {
  const values = new Map();
  global.window = new EventTarget();
  global.localStorage = {getItem:key => values.get(key) ?? null, setItem:(key,value) => values.set(key,value)};
  const storage = require('../src/lib/storageService.ts');
  let user = null;
  let settings = {layoutMode:'spread', readingLayout:'verse'};
  t.mock.method(global, 'fetch', async (url, options) => {
    if (url === '/api/auth/me') return {ok:true,json:async () => ({user})};
    if (options?.method === 'POST') settings = JSON.parse(options.body).settings;
    return {ok:true,json:async () => ({settings})};
  });
  assert.equal(await storage.loadReadingLayout(), 'verse');
  await storage.saveReadingLayout('continuous');
  assert.equal(await storage.loadReadingLayout(), 'continuous');
  assert.equal(settings.readingLayout,'verse');
  user = {id:'reader',email:'reader@example.com'};
  storage.clearAuthCache();
  assert.equal(await storage.loadReadingLayout(), 'verse');
  await storage.saveReadingLayout('continuous');
  assert.deepEqual(settings,{layoutMode:'spread',readingLayout:'continuous'});
  assert.equal(await storage.loadReadingLayout(), 'continuous');
});
