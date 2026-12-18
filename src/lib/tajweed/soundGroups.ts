import { letterEnd } from './targets'
import type { Breakdown, Mark } from './study'

type Word = Breakdown['pronunciation'][number]
type Sound = Word['sounds'][number]

const letters: Record<string, [string, string]> = {
  hamza:['ء','Hamza'], beh:['ب','Bāʾ'], teh:['ت','Tāʾ'], theh:['ث','Thāʾ'],
  jeem:['ج','Jīm'], hah:['ح','Ḥāʾ'], khah:['خ','Khāʾ'], dal:['د','Dāl'],
  thal:['ذ','Dhāl'], reh:['ر','Rāʾ'], zain:['ز','Zāy'], seen:['س','Sīn'],
  sheen:['ش','Shīn'], sad:['ص','Ṣād'], dad:['ض','Ḍād'], tah:['ط','Ṭāʾ'],
  zah:['ظ','Ẓāʾ'], ain:['ع','ʿAyn'], ghain:['غ','Ghayn'], feh:['ف','Fāʾ'],
  qaf:['ق','Qāf'], kaf:['ك','Kāf'], lam:['ل','Lām'], meem:['م','Mīm'],
  noon:['ن','Nūn'], heh:['ه','Hāʾ'], waw:['و','Wāw'], yeh:['ي','Yāʾ'],
  hamza_musahhala:['ء','Eased hamza'], noon_mukhfah:['ن','Hidden nūn'], meem_mukhfah:['م','Hidden mīm'],
}
const countOptions = new Intl.ListFormat('en', {type: 'disjunction'})
const short: Record<string, [string, string, string]> = {
  damma:['ُ','Dammah','u'], kasra:['ِ','Kasrah','i'], fatha:['َ','Fathah','a'], fatha_imala:['َ','Imalah',''],
}
const long: Record<string, [string, string, string]> = {
  alef_madd:['ا','ā','alif'], waw_madd:['و','ū','wāw'], yeh_madd:['ي','ī','yāʾ'], alef_imala:['ا','','alif'],
}

function describe(phones: Sound[], word: string, finalSound: boolean) {
  const [sound, vowel, madd] = phones
  const [base, name] = letters[sound.base]
  const codes = phones.flatMap(p => p.ruleIds ?? [])
  const has = (code: string) => codes.includes(code)
  const heavy = sound.tafkheem !== 'moraqaq'
  const hidden = sound.base.endsWith('_mukhfah')
  const sakin = !vowel && !sound.geminated && !hidden
  const hams = sakin && sound.sifat?.hams_or_jahr === 'hams'
  const vowelMark = vowel ? short[vowel.base][0] : sakin ? 'ْ' : ''
  const glyph = base + (sound.geminated ? 'ّ' : '') + vowelMark + (madd ? long[madd.base][0] : '')
  const counts = madd?.length?.allowed ?? (!sound.ghunna ? sound.length?.allowed : undefined)
  const duration = counts && countOptions.format(counts.map(String))
  const nasal = sound.ghunna && sound.ghunna !== 'asl'
  const imala = has('R221_IMALA')
  const topicId = imala ? 'letter-relations' : sound.qalqalah ? 'qalqalah' : hams ? 'hams' : nasal ? 'mushaddadatan'
    : counts ? 'madd' : heavy ? 'tafkheem-tarqeeq' : 'letter'
  const smallSilah = finalSound && base === 'ه' && has('R180_TABEEI') && /ه[ُِ][ۥۦ]\p{M}*$/u.test(word)
  const silah = smallSilah || has('R184_SILAH_KUBRA')
  const atStop = ['R121_MADD_EWAD', 'R185_MUTTASIL_WAQF', 'R189_AARED', 'R190_LEEN',
    'R201_QALQALAH_KUBRA', 'R202_QALQALAH_AKBAR'].some(has)
  const rule = imala ? 'Imālah' : smallSilah ? 'Small ṣilah' : silah ? 'Greater ṣilah'
    : has('R186_MUNFASIL') ? 'Separated madd' : has('R185_MUTTASIL') || has('R185_MUTTASIL_WAQF') ? 'Connected madd'
    : sound.qalqalah === 'akbar' ? 'Strongest qalqalah' : sound.qalqalah === 'kubra' ? 'Major qalqalah'
    : sound.qalqalah ? 'Minor qalqalah' : hams ? 'Hams' : nasal ? 'Ghunnah'
    : counts ? 'Madd' : sound.geminated ? 'Shaddah' : hidden ? 'Ikhfa' : vowel ? short[vowel.base][1] : 'Sukoon'
  const tips: string[] = []
  if (has('R112_STRIP_INITIAL_SHADDA')) tips.push('Start the ayah with a single letter. The shaddah applies when joining from before.')
  else if (has('R122_TAA_MARBUTA_WAQF')) tips.push('Read the tāʾ marbūṭah as a hāʾ when stopping.')
  else if (has('R133_R160_IDGHAM_KAMIL') && word.includes('ٱل'+base))
    tips.push('Merge the lām into a doubled ' + (heavy ? 'heavy ' : '') + name.toLowerCase() + '.')
  else if (sound.geminated) tips.push('Double the ' + name.toLowerCase() + (heavy ? ' with a full, heavy sound.' : '.'))
  else if (sound.tafkheem === 'low_mofakham') tips.push('Keep the sound heavy at its lightest level.')
  else if (sound.base === 'reh' || heavy) tips.push(heavy ? 'Give the letter a full, heavy sound.' : 'Keep the rāʾ light.')
  if (sound.qalqalah) tips.push(atStop
    ? 'At a stop, release with an echo without adding a vowel.'
    : 'Release with a brief echo, without adding a vowel.')
  if (hams) tips.push(sound.base === 'teh' || sound.base === 'kaf'
    ? 'Release a little breath after the closure, without a vowel.'
    : 'Let the breath flow gently with no vowel.')
  if (nasal) tips.push(sound.length ? 'Hold the nasal sound for '+sound.length.allowed.join(' / ')+' counts.' : 'Let the sound resonate through the nose.')
  if (imala) tips.push('Incline the alif toward a yāʾ sound'+(duration ? ' for '+duration+' counts.' : '.'))
  else if (counts) {
    const when = atStop ? ' at a stop' : silah || has('R186_MUNFASIL') ? ' when joining' : ''
    tips.push('Hold the ' + (madd ? 'long “'+long[madd.base][1]+'”' : 'sound') + ' for '+duration+' counts'+when+'.')
    if (silah) tips.push('If you stop, end on هْ without stretching.')
  }
  if (sound.sakt_after) tips.push('Pause briefly without taking a breath.')
  if (!tips.length) tips.push(vowel ? 'Read with a short “' + short[vowel.base][2] + '” sound.'
    : hidden ? 'Conceal the sound before the next letter.' : 'Pronounce the letter without a vowel.')
  return { phones, base, name, rule, glyph, topicId, tip: tips.join(' '), vowel: vowel && short[vowel.base][1] }
}

// A chapter initial represents its whole letter name. Anchor each step to
// that initial only when the complete sequence of consonants agrees.
const initialNames: Record<string, string> = {
  ا:'ءلف', ل:'لم', م:'مم', ص:'صد', ر:'ر', ك:'كف', ه:'ه', ي:'ي',
  ع:'عين', ط:'ط', س:'سن', ح:'ح', ق:'قف', ن:'نن',
}

function initialTargets(text: string, groups: ReturnType<typeof describe>[]) {
  const initials = [...text.matchAll(/([ا-ي])\p{M}*/gu)]
  const targets = initials.flatMap(([, letter], index) => {
    // Before mīm the last consonant of lām or sīn merges into that mīm.
    const merged = initials[index+1]?.[1] === 'م' && 'لس'.includes(letter)
    const bases = merged ? letter : initialNames[letter] ?? ''
    return Array.from(bases, (base, step) => ({
      base, letter, first: step === 0, start: initials[index].index, end: letterEnd(text, initials[index].index),
    }))
  })
  return targets.length === groups.length && targets.every((t,i) => t.base === groups[i].base) ? targets : []
}

// A written word and its spoken sounds are not always one-to-one. Only point
// at letters whose position agrees when matching from both directions.
export function soundGroups(word: Word) {
  const units: Sound[][] = []
  for (const sound of word.sounds) {
    if (sound.kind === 'consonant') units.push([sound])
    else units[units.length-1].push(sound)
  }
  const groups = units.map((unit, i) => describe(unit, word.text, i === units.length-1))
  const opening = word.sounds.some(p => p.ruleIds.includes('R011_MUQATTAAT'))
  const initials = opening ? initialTargets(word.text, groups) : []
  const chars = Array.from(word.text)
  const tanween = /[ًٌٍٖۭٗٞۢ][اى]?\p{M}*$/u.exec(word.text)
  const normalized = chars.map((c, i) => {
    const next = chars[i+1]
    // A small letter or a seated hamza can replace the printed base.
    if (c === 'ن' && next === 'ۢ') return 'iqlab'
    if (c === 'ـ' && next === 'ۨ') return 'ن'
    if ((c === 'ـ' && next === 'ۧ' && /[َُِّ]/u.test(chars[i+2])) || (c === 'ۦ' && next === 'َ')) return 'ي'
    if (c === 'ص' && next === 'ۜ' && word.sounds.some(p => p.base === 'seen' && p.ruleIds.includes('R012_SEEN_SAD'))) return 'س'
    if (('ـيو'.includes(c) && /[ٕٔ]/u.test(next)) || (c === 'ا' && next === '۬')) return 'ء'
    if (c === 'ة') return word.sounds.at(-1)?.ruleIds.includes('R122_TAA_MARBUTA_WAQF') ? 'ه' : 'ت'
    if (i === tanween?.index && !(c === 'ۢ' && chars[i-1] === 'ن')) return 'tanween'
    // Omitted letters, vowel carriers and assimilated consonants must
    // not steal the position of a repeated consonant in the reverse pass.
    if (c === 'ٱ' && !word.sounds.some(p => p.base === 'hamza' && p.ruleIds.includes('R110_WASL_START'))) return ''
    if ((c === 'و' && next === 'ٰ') || ('وي'.includes(c) && next === 'ْ')) return ''
    if (c === 'ي' && chars[i-1] === 'ِ' && !/[ًٌٍَُِّٖۡٞٗ]/u.test(next)) return ''
    if (c === 'و' && chars[i-1] === 'َ' && next === 'ا' && chars[i+2] === 'ْ') return ''
    if (chars[i+2] === 'ّ' && (c === next || c === 'د' && next === 'ت' ||
        c === 'ل' && /[تثدذرزسشصضطظلن]/u.test(next))) return ''
    return c.replace(/[أإؤئٱ]/u, 'ء')
  })
  // A final n or concealed m may come from tanween rather than a written
  // consonant. Keep it on the mark even if that word has another n or m.
  const anchors = groups.map(({base, phones}, i) => {
    const iqlab = phones[0].ruleIds.includes('R143_IQLAB')
    if (i === groups.length-1 && tanween && normalized[tanween.index] === 'tanween' &&
        (iqlab || phones.some(p => p.ruleIds.some(id =>
          ['R140_IZHAR_HALQI', 'R144_IKHFA', 'R131_NOON_WIQAYA'].includes(id)))))
      return 'tanween'
    return iqlab ? 'iqlab' : base
  })
  let cursor = 0
  const starts = anchors.map(anchor => {
    const start = normalized.indexOf(anchor, cursor)
    if (start >= 0) cursor = start+1
    return start
  })
  cursor = chars.length
  const ends = anchors.slice().reverse().map(anchor => {
    const index = cursor ? normalized.lastIndexOf(anchor, cursor-1) : -1
    if (index >= 0) cursor = index
    return index
  }).reverse()
  return groups.map((group, i) => {
    const initial = initials[i]
    if (initial) {
      const range = {start: initial.start, end: initial.end, topicId: group.topicId}
      return {...group, range, marks: initial.first ? [range] : [],
        tip: 'This sound is part of the letter name for '+initial.letter+'. '+group.tip}
    }
    const start = starts[i]
    if (anchors[i] === 'tanween' && tanween) {
      const range = {start: tanween.index, end: tanween.index+1, topicId: group.topicId}
      return {...group, range, marks: [range], tip: 'This sound comes from the tanween. '+group.tip}
    }
    let range: Mark | undefined
    let carrier: number | undefined
    if (start >= 0 && start === ends[i] && !opening) {
      let end = letterEnd(word.text, start)
      const madd = group.phones[2]
      if (madd && end !== starts[i+1] && (chars[end] === long[madd.base][0] ||
        (madd.base === 'yeh_madd' && chars[end] === 'ـ' && chars[end+1] === 'ۧ') ||
        (madd.base === 'alef_madd' && (chars[end] === 'ى' || chars[end] === 'و' && chars[end+1] === 'ٰ')) ||
        (madd.base === 'alef_imala' && chars[end] === 'ى') ||
        (madd.base === 'yeh_madd' && chars[end] === 'ۦ') ||
        (madd.base === 'waw_madd' && chars[end] === 'ۥ'))) {
        carrier = end
        end = letterEnd(word.text, end)
      }
      range = {start, end, topicId: group.topicId}
    }
    // Prefer the printed dagger alif and sukoon when they match the sound.
    // At a stop or an assimilation, the spoken form may differ from the ink.
    const ink = range ? word.text.slice(range.start, range.end) : ''
    const glyph = (ink.includes('ٰ') && ['alef_madd', 'alef_imala'].includes(group.phones[2]?.base)) ||
      (ink.endsWith('ۡ') && group.glyph.endsWith('ْ')) ? ink : group.glyph
    // A separately written madd sign belongs to the carrier. Keep the
    // consonant and vowel in one teaching step but give each its own band.
    if (range && carrier !== undefined && range.topicId === 'madd' && chars[carrier+1] === 'ٓ') {
      const consonant = { start, end: carrier, topicId: 'letter' }
      const extension = { ...range, start: carrier }
      const name = group.name + ' + ' + long[group.phones[2].base][2]
      return {...group, name, glyph: ink, range: extension, marks: [consonant, extension]}
    }
    return {...group, glyph, range, marks: range ? [range] : []}
  })
}
