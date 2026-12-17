// Run from the repository root with npx tsx scripts/verify-reader.ts
import { readingRuns } from '../src/lib/tajweed/arabicShaping'
import { soundGroups } from '../src/lib/tajweed/soundGroups'
import { studyGuide, locationLabel } from '../src/lib/tajweed/study'
import assert from 'node:assert/strict'
import { adjacentVerse, moveBoundary, timeLabel } from '../src/lib/recitationControls'
import { reviewRanges } from '../src/lib/reviewRanges'
import { pageCount, pageReferences, pageForAyah } from '../src/lib/readerIndex'
import { getAyahBreakdown, getAyahTajweed, getTopics } from '../src/lib/tajweed/tajweedEngineService'
import { hamsSpans, HAMS_LETTERS } from '../src/lib/tajweed/hams'
import { getAnnotations } from '../src/lib/tajweed/annotations'
import { getAyahReferences } from '../src/lib/tajweed/edition'

const refs = getAyahReferences()
const topics = new Set(getTopics().map(t => t.id))
let ayahs = 0, sounds = 0, hams = 0, occurrences = 0, focusedHams = 0
assert.equal(timeLabel(65.37, true), '1:05.3')
assert.equal(timeLabel(65.37), '1:05')
assert.deepEqual(moveBoundary({start:2,end:5}, 'start', 6, 10), {start:4.7,end:5})
assert.deepEqual(moveBoundary({start:2,end:5}, 'end', 1, 10), {start:2,end:2.3})
assert.deepEqual(moveBoundary({start:2,end:5}, 'end', 20, 10), {start:2,end:10})
assert.equal(pageCount, 604)
assert.equal(pageForAyah(31, 7), 411)
assert.equal(pageForAyah(31, 35), null)
assert.equal(hamsSpans([...HAMS_LETTERS].map(l => l + 'ْ').join(' ')).length, 10)
for (let page = 1; page <= pageCount; page++) {
  const pageVerses = pageReferences(page).map(row => ({surah:row.surah.number, ayah:row.numberInSurah}))
  const resolved = reviewRanges(pageVerses).flatMap(r => Array.from({length:r.ayahEnd-r.ayahStart+1},
    (_,i) => ({surah:r.surah, ayah:r.ayahStart+i})))
  assert.deepEqual(resolved, pageVerses, 'Review ranges on page '+page)
  for (const row of pageReferences(page)) {
    const s = row.surah.number, a = row.numberInSurah
    const key = s + ':' + a
    assert.equal(pageForAyah(s, a), page)
    for (const step of [-1,1] as const) {
      const adjacent = adjacentVerse({surah:s,ayah:a},step)
      assert.equal(adjacent ? adjacent.surah+':'+adjacent.ayah : undefined, refs[ayahs+step], 'Playback from '+key)
    }
    assert.equal(refs[ayahs++], key)
    const { text, words, spans } = getAyahTajweed(s, a)
    const details = getAyahBreakdown(s, a)
    const guide = studyGuide(details)
    for (const example of guide.examples) {
      const { item, words: context } = example
      assert.ok(context.length && context[0].start <= item.start && context[context.length-1].end >= item.end, key)
      assert.equal(context.map(w => w.text).join(' ').slice(item.start - context[0].start, item.end - context[0].start), item.text, key)
    }
    assert.equal(words.map(w => w.text).join(' '), text, key)
    assert.deepEqual(details.pronunciation.map(w => w.text), words.map(w => w.text), key)
    assert.ok(details.occurrences.length >= (getAnnotations().spans[key]?.length ?? 0))
    for (const w of details.pronunciation) {
      const units = soundGroups(w)
      assert.equal(units.flatMap(u => u.phones).length, w.sounds.length)
      for (const unit of units) {
        assert.ok(!unit.tip.includes('undefined') && unit.name && unit.glyph, key)
        if (unit.range) assert.ok(unit.range.start >= 0 && unit.range.end <= w.text.length, key)
      }
      sounds += w.sounds.length
      assert.ok(w.sounds.length || !/[ء-غف-يٱ]/.test(w.text), key)
      for (const sound of w.sounds) assert.ok(sound.rules.every(Boolean))
    }
    for (const item of details.occurrences) {
      assert.ok(item.start >= 0 && item.start < item.end && item.end <= text.length, key)
      assert.ok(topics.has(item.topicId), item.topicId)
      if (item.topicId === 'hams') {
        assert.match(item.text, /^[فحثهشخصسكت][ْۡ]$/u)
        hams++
      }
      occurrences++
    }
    spans.forEach((item, i) => assert.ok(!i || spans[i-1].end <= item.start, key))
    for (const word of words) {
      // Force a color change at every possible boundary, including marks.
      const marks = Array.from(word.text, (_, start) => ({ start, end: start + 1, topicId: String(start) }))
      const runs = readingRuns(word.text, marks)
      assert.equal(runs.map(r => r.text).join(''), word.text, key)
      for (const run of runs) assert.match(run.text, /^\P{M}\p{M}*$/u, key)
    }
    words.forEach(w => [...w.tajweedRules, ...w.overlappingRules ?? []].forEach(r => {
      assert.equal(w.text.slice(r.startIndex, r.endIndex), r.text)
      if (r.class === 'hams') focusedHams++
    }))
  }
}
assert.equal(focusedHams, hams)
assert.equal(ayahs, 6236)
assert.equal(sounds, 522475)
const luqman = getAyahTajweed(31, 7)
assert.equal(luqman.words[1].tajweedRules.find(r => r.class === 'hams')?.text, 'تۡ')
assert.equal(luqman.spans.filter(s => s.topicId === 'hams').length, 4)
assert.ok(luqman.words[10].tajweedRules.some(r => r.hukumId === 'munfasil'))
assert.ok(luqman.words[15].tajweedRules.some(r => r.hukumId === 'arid'))
assert.deepEqual(getAyahBreakdown(31, 7).pronunciation[1].sounds.map(s => s.base), ['teh','damma','teh','lam','fatha','alef_madd'])
assert.ok(getAyahBreakdown(1, 1).occurrences.some(r => r.hukumId === 'light'))
assert.ok(getAyahBreakdown(112, 1).occurrences.some(r => r.hukumId === 'heavy'))
const fi = getAyahBreakdown(31, 7).pronunciation[10]
assert.equal(fi.text, 'فِيٓ')
assert.deepEqual(readingRuns('تَقَرَّ', [{ start: 6, end: 7, topicId: 'letter' }]).map(r => r.text), ['تَقَ', 'رَّ'])
assert.deepEqual(readingRuns('وَلَآ', [{ start: 6, end: 9, topicId: 'madd' }], 2).map(r => r.text), ['وَلَ', 'آ'])
assert.deepEqual(readingRuns('مَن', [
  { start: 0, end: 2, topicId: 'letter' }, { start: 2, end: 3, topicId: 'letter' },
], 0, true).map(r => r.alternate), [false, true])
const [fiStep] = soundGroups(fi)
assert.equal(fiStep.glyph, fi.text)
assert.deepEqual(fiStep.marks.map(m => [fi.text.slice(m.start, m.end), m.topicId]), [['فِ','letter'], ['يٓ','madd']])
assert.equal(fi.text.slice(fiStep.range!.start, fiStep.range!.end), 'يٓ')
const hadith = getAyahBreakdown(31, 6).pronunciation[5]
assert.equal(hadith.text, 'ٱلۡحَدِيثِ')
assert.deepEqual(soundGroups(hadith).map(s => hadith.text.slice(s.range!.start, s.range!.end)),
  ['لۡ', 'حَ', 'دِي', 'ثِ'])
const tutla = getAyahBreakdown(31, 7).pronunciation[1]
assert.deepEqual(soundGroups(tutla).map(s => [
  tutla.text.slice(s.range!.start, s.range!.end), s.range!.topicId,
]), [['تُ', 'letter'], ['تۡ', 'hams'], ['لَىٰ', 'madd']])
const rahman = getAyahBreakdown(1, 1).pronunciation[2]
const steps = soundGroups(rahman)
assert.deepEqual(steps.map(s => s.name), ['Rāʾ', 'Ḥāʾ', 'Mīm', 'Nūn'])
assert.deepEqual(steps.map(s => rahman.text.slice(s.range!.start, s.range!.end)), ['رَّ','حۡ','مَٰ','نِ'])
assert.match(steps[0].tip, /Merge the lām/)
assert.equal(steps[1].rule, 'Hams')
assert.equal(steps[2].tip, 'Hold the long “ā” for 2 counts.')
const study = studyGuide(getAyahBreakdown(31, 4))
assert.deepEqual(study.examples.filter(e => e.item.ruleId === 'madd-tabee-kalimi.3')
  .map(e => [locationLabel(e.words), e.words[0].text]), [['Word 1', 'ٱلَّذِينَ'], ['Word 2', 'يُقِيمُونَ']])
assert.equal(locationLabel(study.examples.find(e => e.item.ruleId === 'ikhfa-shafawi-meem.1')!.words), 'Words 6–7')
const doubleMadd = getAyahBreakdown(2, 31)
const start = doubleMadd.text.indexOf('هَٰٓؤُلَآءِ')
assert.ok(start >= 0)
assert.deepEqual(doubleMadd.occurrences.filter(r => !r.superseded && r.topicId === 'madd' &&
  r.start >= start && r.start < start + 'هَٰٓؤُلَآءِ'.length).map(r => r.hukumId), ['munfasil', 'madd-muttasil'])
console.log({ayahs, sounds, hams, occurrences})
