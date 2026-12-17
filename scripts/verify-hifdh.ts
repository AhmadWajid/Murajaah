// Run with npx tsx scripts/verify-hifdh.ts
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { alignReaderText } from '../src/lib/readerAlignment'
import { studyFor, wordMeanings, wordExcerpt, type StudyChapter } from '../src/lib/hifdh'
import { getAyahTajweed } from '../src/lib/tajweed/tajweedEngineService'

const chapter: StudyChapter = JSON.parse(fs.readFileSync('public/hifdh/33.json', 'utf8'))
assert.equal(Object.keys(chapter.ayahs).length, 73)
let words = 0, phrases = 0
for (let ayah = 1; ayah <= 73; ayah++) {
  const reader = getAyahTajweed(33, ayah)
  const { entry, english } = studyFor(chapter, '33:' + ayah, reader.text)
  const offset = entry.prefix ? 1 : 0
  assert.deepEqual(reader.words.slice(offset).map(w => w.text), entry.words)
  for (const phrase of entry.chunks) {
    const shown = reader.words.slice(phrase.start === 1 ? 0 : phrase.start - 1 + offset, phrase.end + offset)
    assert.deepEqual(shown.filter(w => w.text !== '۞').map(w => w.text), entry.words.slice(phrase.start - 1, phrase.end))
    const matches = wordMeanings(entry, phrase)
    assert.equal(matches.length, phrase.end - phrase.start + 1)
    matches.forEach((match, i) => {
      const pos = phrase.start + i
      assert.ok(phrase.start <= match.start && match.start <= pos && pos <= match.end && match.end <= phrase.end)
      assert.ok(entry.links[pos-1].tokens.every(token => match.tokens.includes(token)))
      assert.ok(match.tokens.every(token => token >= phrase.enStart && token <= phrase.enEnd))
      const excerpt = wordExcerpt(match.tokens, english)
      assert.ok(excerpt && !excerpt.includes('Show in context'))
      if (entry.links[pos-1].indirect) assert.ok(match.shared && match.start < match.end)
    })
    phrases++
  }
  assert.equal(entry.chunks.map(p => english.slice(p.enStart-1,p.enEnd).join(' ')).join(' '), entry.translation)
  words += entry.links.length
}
assert.equal(words, 1287)
assert.equal(phrases, 304)
assert.throws(() => studyFor(chapter, '33:40', 'different'))
const shared = chapter.ayahs['33:51']
const pair = wordMeanings(shared, shared.chunks[1])
assert.deepEqual(pair[0], pair[1])
assert.deepEqual([pair[1].start, pair[1].end], [5, 6])
assert.equal(wordExcerpt(pair[1].tokens, shared.translation.split(/\s+/u)), 'and you may receive')
const example = chapter.ayahs['33:40']
assert.deepEqual(example.chunks.map(p => p.end), [7,10,12,17])
// The reader uses an older edition. Retain exact text, never transfer a
// highlight onto a differently worded phrase, and handle repeated words.
const reader51 = shared.translation.replace('صلى الله عليه وسلم', 'SAW').replaceAll('Allâh', 'Allah')
const english51 = shared.translation.split(/\s+/u)
const second = alignReaderText(reader51, english51, shared.chunks[1])!
assert.equal(reader51.slice(second[0].start, second[second.length-1].end), 'and you may receive whom you will.')
const english40 = example.translation.split(/\s+/u)
const reader40 = example.translation.replace('of your men', 'man among you').replace('[8]', '')
assert.equal(alignReaderText(reader40, english40, example.chunks[0]), null)
const afterChange = alignReaderText(reader40, english40, example.chunks[1])!
assert.equal(reader40.slice(afterChange[0].start, afterChange[afterChange.length-1].end), 'but he is the Messenger of Allâh')
assert.equal(alignReaderText('', english40), null)
assert.equal(alignReaderText('one two three', ['one', 'two']), null)
assert.equal(alignReaderText('one one one one', ['one','one','one'], {start:2,end:2,enStart:2,enEnd:2}), null)
example.links[0].tokens = [999]
assert.throws(() => studyFor(chapter, '33:40', example.words.join(' ')))
console.log('Al-Ahzab matched the reader across all 73 ayahs, 304 phrases and 1,287 words.')

const directory = process.env.HIFDH_DIR || 'public/hifdh'
let total = 73, count = words, segments = phrases, wider = 0, glosses = 0, grouped = 0
const edition = JSON.parse(fs.readFileSync('data/tajweed/edition-uthmani-hafs.json', 'utf8')).ayahs
const guards: Record<string, number[]> = {
  '4:43': [3,8,12,19,25,31,37,40,43,48],
  '2:255': [7,12,19,26,32,40,44,47,50],
  '31:7': [6,9,13,16],
  '21:107': [5], '112:3': [4], '112:4': [5],
}
for (let c = 1; c <= 114; c++) {
  if (c === 33) continue
  const data: StudyChapter = JSON.parse(fs.readFileSync(directory + '/' + c + '.json','utf8'))
  assert.equal(data.chapter,c)
  assert.equal(data.source,'english_hilali_khan')
  assert.equal(data.version,chapter.version)
  assert.equal(data.status,'draft')
  assert.equal(data.edition,chapter.edition)
  const refs = Object.keys(edition).filter(k => k.startsWith(c+':'))
  assert.deepEqual(Object.keys(data.ayahs), refs)
  for (const key of refs) {
    const reader = getAyahTajweed(c,Number(key.split(':')[1]))
    const {entry,english} = studyFor(data,key,reader.text)
    assert.equal(reader.text,edition[key])
    assert.deepEqual(reader.words.slice(entry.prefix ? 1 : 0).map(w => w.text),entry.words,key)
    assert.equal(entry.chunks.map(p => english.slice(p.enStart-1,p.enEnd).join(' ')).join(' '),entry.translation.split(/\s+/u).join(' '))
    if (guards[key]) assert.deepEqual(entry.chunks.map(p => p.end),guards[key])
    if (key==='2:282') assert.ok(entry.chunks.some(p => p.start===91 && p.end===95))
    if (key==='2:25') {
      assert.deepEqual(entry.links.slice(8,12).map(l=>l.tokens), [[23],[20,21],[20,21],[22]])
      assert.deepEqual(entry.links[9].expression, [20,23])
    }
    if (key==='3:18') {
      assert.deepEqual(entry.links.slice(3,7).map(l=>l.tokens), [[5],[6],[7],[8]])
      assert.deepEqual(entry.links.slice(12,16).map(l=>l.tokens), [[36],[37],[38],[39]])
      assert.deepEqual(entry.links[3].expression, [5,17])
      assert.deepEqual(entry.links[12].expression, [36,48])
    }
    if (key==='54:17' || key==='54:22') {
      assert.deepEqual(entry.links[6].tokens,key==='54:17' ? [17,18,19,20] : [17,18,19])
    }
    if (key==='55:8') {
      const tiles = wordMeanings(entry,entry.chunks[0])
      assert.deepEqual(tiles[2],tiles[3])
      assert.deepEqual(tiles[2].tokens,[8,9])
      assert.ok(tiles[2].shared)
    }
    if (key==='16:1') {
      const tiles = entry.chunks.flatMap(p=>wordMeanings(entry,p))
      assert.equal(tiles[1].quranCom, '(the) command of Allah')
      assert.deepEqual([tiles[1].start,tiles[1].end], [2,3])
      assert.deepEqual(tiles[1],tiles[2])
      const original = entry.links[1].quranCom!
      entry.links[1].quranCom = {...original,range:[2,4]}
      assert.throws(() => studyFor(data,key,reader.text), /gloss range/)
      entry.links[1].quranCom = original
    }
    if (key==='37:130') {
      const tiles = entry.chunks.flatMap(p=>wordMeanings(entry,p))
      assert.deepEqual([tiles[2].start,tiles[2].end], [3,4])
      assert.deepEqual(tiles[2],tiles[3])
      assert.deepEqual(tiles[2].tokens,[5,6])
    }
    if (key==='24:61') {
      assert.deepEqual(entry.links.slice(19,43).filter((_,i)=>i%3===1).map(l=>l.tokens[0]),
        [30,36,42,48,54,61,68,75])
    }
    if (key==='56:26') {
      assert.deepEqual(entry.links.slice(2).map(l=>l.tokens),[[6],[7]])
    }
    for (const p of entry.chunks) {
      const matches = wordMeanings(entry,p)
      assert.equal(matches.length,p.end-p.start+1)
      matches.forEach((item,i) => {
        const n = p.start+i
        assert.ok(p.start<=item.start && item.start<=n && n<=item.end && item.end<=p.end,key)
        assert.ok(item.tokens.every(t => p.enStart<=t && t<=p.enEnd))
        assert.ok(entry.links[n-1].tokens.every(t => item.tokens.includes(t)),key)
        assert.ok(wordExcerpt(item.tokens,english).trim(),key)
        if (item.wider) {
          wider++
          const source = entry.links[n-1].quranCom
          assert.ok(source && source.text.trim() && source.text===item.quranCom,key)
          assert.deepEqual([item.start,item.end],source.range ?? [n,n],key)
          assert.equal(item.shared, item.start!==item.end)
          if (item.shared) grouped++
          glosses++
        } else {
          assert.equal(item.quranCom,undefined)
        }
      })
    }
    total++
    count+=entry.words.length
    segments+=entry.chunks.length
  }
}
assert.equal(total,6236)
assert.equal(count,77430)
assert.equal(wider,glosses)
console.log({chapters:114, ayahs:total, words:count, phrases:segments, wider, glosses, grouped})
