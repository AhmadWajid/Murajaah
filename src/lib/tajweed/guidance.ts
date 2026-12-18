import type { Occurrence, StudyWord } from './study'

export type Guidance = {
  title?: string
  detail?: string
  condition?: string
  rows?: [string, string][]
  nextWord?: boolean
}

const joined = 'Continuing'
const stopped = 'If you stop'
const long = '4 or 5 counts'
const noSilah = 'End on هْ without stretching.'
const atStop = '2, 4 or 6 counts'

// A rule's written trigger and its reading condition are independent. Keep
// these comparisons local to the study view, separate from source captions.
export function guidanceFor(rules: Occurrence[], word: StudyWord): Guidance {
  const [item] = rules
  const { hukumId: id, ruleId } = item
  const tail = word.text.slice(item.end - word.start)
  const atEnd = /^[\p{M}۩]*$/u.test(tail)
  if (rules[1]?.hukumId.startsWith('raStop')) {
    return { title: 'Rāʾ at the end of the ayah', detail: 'At a stop, drop the final vowel.',
      rows: [['Joining · '+item.source, id === 'raa-tafkheem' || id === 'raJoinHeavy' ? 'Heavy' : 'Light'],
        ['Stopping · Quran Lab', rules[1].hukumId === 'raStopHeavy' ? 'Heavy' : 'Light']] }
  }
  if (item.categoryId === 'tafkheem-ranks') {
    const rows: [string, string][] = rules.map(({hukumId, school}) => {
      const rank = hukumId.split('-')[2]
      return school === 'ibn-al-jazari'
        ? ['Ibn al-Jazarī', 'Level '+rank+' of 5']
        : ['Ibn al-Ṭaḥḥān', 'Level '+rank+' of 3']
    })
    const kasrah = id.includes('relative')
    return {
      title: kasrah ? 'Tafkhīm · lightest heavy sound' : 'Tafkhīm · heavy sound',
      detail: (kasrah ? 'With kasrah, keep the letter heavy at its lightest level.' : item.ruleLabelEn+'.') +
        (rows.length > 1 ? ' Both scales describe the same sound.' : ''),
      condition: ruleId === 'tafkheem-rank-1-jazari.3' ? 'When stopping'
        : atEnd && /[َُِ]$/u.test(item.text) ? 'When continuing' : undefined,
      rows,
    }
  }
  if (id === 'silah' || id === 'silahJoin' || id === 'madd-silah-sughra') {
    const small = id === 'madd-silah-sughra'
    return { title: small ? 'Small ṣilah (ṣughrā)' : 'Greater ṣilah (kubrā)', nextWord: true,
      rows: [[joined, small ? '2 counts' : long], [stopped, noSilah]] }
  }
  if (['munfasil', 'munfasilJoin', 'madd-munfasil'].includes(id)) {
    if (id === 'munfasil' && !/^(?:اْ)?\p{M}*$/u.test(tail))
      return { title: 'Separated madd (munfaṣil) · '+long,
        detail: 'The two parts are written together. Read through to the hamza without a break.' }
    return { title: 'Separated madd (munfaṣil)', nextWord: true,
      detail: id === 'munfasilJoin' ? item.ruleLabelEn : 'The next word begins with hamza.',
      rows: [[joined, long], ['Stopping before hamza', '2 counts']] }
  }
  if (id === 'madd-muttasil' || id === 'muttasilStop' || id === 'muttasil') {
    const finalHamza = id === 'muttasilStop' || (atEnd && !/[ًٗ]/u.test(tail)) || /^يٕ\p{M}*$/u.test(tail)
    return finalHamza ? { title: 'Connected madd (muttaṣil)', detail: 'The hamza ends the same word.',
      rows: [[joined, long], ['Stopping on hamza', '4, 5 or 6 counts']] }
      : { condition: 'Continuing or stopping', detail: 'The hamza follows the long vowel in the same word.' }
  }
  if (id === 'shortened') return { nextWord: true,
    rows: [[joined, 'Short vowel only'], [stopped, '2 counts']] }
  // Only a final, vowelled consonant can acquire a new sukūn here. Exclude
  // silent alifs, doubled endings, and fatḥah tanween that becomes ʿiwaḍ.
  const beforeFinal = /^ۡ?[ء-غف-ي][ٌٍَُِٖٞ]\p{M}*$/u.test(tail)
  if (beforeFinal && (id === 'madd-tabee-kalimi' || id === 'madd-badal' || id === 'badal' || id === 'daggerAlif')) return {
    title: id === 'madd-badal' || id === 'badal' ? 'Madd badal' : 'Natural madd',
    detail: (id === 'daggerAlif' ? 'The small alif gives a long ā. ' : '')+'At a stop the final consonant loses its vowel, giving madd ʿāriḍ.',
    rows: [[joined, '2 counts'], [stopped, atStop]] }
  if (beforeFinal && (id === 'leen-yaa' || id === 'leen-waw')) return {
    title: 'Soft glide (līn)', detail: 'The glide can stretch when the final consonant loses its vowel.',
    rows: [[joined, 'Glide without stretching'], [stopped, atStop]] }
  if (id === 'arid' || id === 'leenStop') return {
    title: id === 'arid' ? 'Madd ʿāriḍ' : 'Madd līn',
    rows: [[joined, id === 'arid' ? '2 counts' : 'Glide without stretching'], [stopped, atStop]] }
  if (id === 'madd-iwad' || id === 'iwad') return {
    title: 'Madd ʿiwaḍ · 2 counts', condition: 'When stopping' }
  if (id === 'seven-alefs' || id === 'seven-alefs-khulf') return {
    rows: [[joined, 'Omit the final alif'], [stopped, id === 'seven-alefs' ? '2 counts' : 'Omit it or hold for 2 counts']] }
  if (id === 'openingClear' || (id === 'openingIkhfa' && atEnd))
    return { condition: 'When joining', nextWord: true }
  if (id === 'wasl') return { title: 'Hamzat al-waṣl', detail: 'Its sound depends on where you begin.',
    rows: [['Starting here', 'Pronounce the hamza'], [joined, 'Omit the hamza']] }
  if (item.topicId === 'mushaddadatan' && item.start === word.start) return {
    title: id === 'meem-mushaddadah' ? 'Initial mīm with shaddah' : 'Initial nūn with shaddah',
    detail: 'The doubling comes from joining the preceding word.',
    rows: [['Starting here', 'Read a single letter'], ['Joining from before', '2 counts of ghunnah']] }
  if (id === 'mergeWaw') return {
    condition: 'When joining', detail: item.ruleLabelEn,
    rows: [[joined, 'One doubled wāw'], [stopped, 'End with the soft “aw” glide']] }
  if (id === 'qalqalah-sughra') return {
    title: 'Minor qalqalah', condition: 'Within the word',
    detail: 'Give the highlighted letter a brief echo. It has sukūn, so release it without adding a vowel.' }
  if (id === 'qalqalah-kubra') {
    const doubled = item.text.includes('ّ')
    const sakin = !/[ٌٍَُِٖٞ]/u.test(item.text)
    return {
      title: doubled ? 'Qalqalah · strongest echo' : 'Qalqalah · strong echo',
      condition: 'When stopping',
      detail: doubled ? 'Hold the doubled letter, then release it once without adding a vowel.'
        : 'Release the final letter without adding a vowel.',
      rows: [[joined, sakin ? 'Light echo' : 'Read the vowel without an echo'],
        [stopped, doubled ? 'Strongest echo' : 'Strong echo']] }
  }
  if (id.startsWith('raStop') ||
    ['raa-either-permissible.3','raa-either-permissible.4'].includes(ruleId)) return { condition: 'When stopping' }
  if (id === 'qalqalah-mutatarrifa') return {
    title: 'Qalqalah at a word ending', detail: 'The final letter already has sukūn. Release it without adding a vowel.',
    rows: [[joined, 'Light echo'], [stopped, 'Stronger echo']] }
  const vowelledRa = ['raa-tafkheem.1','raa-tarqeeq.1'].includes(ruleId) ||
    (['raHeavy','raLight'].includes(id) && /[ٌٍَُِٖٞ]/u.test(tail))
  if (atEnd && vowelledRa) return { condition: 'When continuing' }
  if (item.text.includes(' ') || id === 'sakt' || id === 'optionalSakt') return { condition: 'When joining' }
  return {}
}
