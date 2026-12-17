// Server only. Quran Lab 1.1.0, NPL-1.2. See data/phonetics/README.md.
import packed from '../../../data/phonetics/hafs.json'
import type { Span } from './types'

interface Sound {
  base: string
  kind: string
  geminated: boolean
  tafkheem: string
  tafkheem_rank?: number
  ghunna?: string
  qalqalah?: string
  sakt_after?: boolean
  length?: { allowed: number[] }
  rules?: string[]
  sifat?: Record<string, string>
}
const data = packed as unknown as {
  sounds: Sound[]
  ayahs: Record<string, number[][]>
  rulings: Record<string, [string, string]>
}

export function getPronunciation(ref: string, text: string) {
  const words = text.split(/\s+/u)
  return (data.ayahs[ref] ?? []).map((codes, i) => ({
    text: words[i],
    sounds: codes.map(code => {
      const sound = data.sounds[code]
      const ruleIds = (sound.rules ?? []).filter(id => id !== 'EMIT')
      const rules = ruleIds.map(id => data.rulings[id])
      return {...sound, ruleIds, rules}
    }),
  }))
}

export const cues = {
  wasl: ['wasl', 'همزة الوصل', 'Hamzat al-wasl', 'Sound the hamza when starting here. Omit it when connecting.'],
  solar: ['wasl', 'اللام الشمسية', 'Sun lam', 'Merge the lam into the next letter.'],
  lunar: ['wasl', 'اللام القمرية', 'Moon lam', 'Pronounce the lam clearly.'],
  silent: ['wasl', 'الصفر المستدير', 'Silent letter', 'The small round zero marks a letter omitted in reading.'],
  pauseAlif: ['wasl', 'الصفر المستطيل', 'Alif at a stop', 'Omit this alif when continuing. Its reading changes at a stop.'],
  preferJoin: ['waqf', 'الوصل أولى', 'Continue if possible', 'You may stop here, though continuing is preferred.'],
  preferStop: ['waqf', 'الوقف أولى', 'Prefer stopping', 'You may continue, though stopping is preferred.'],
  required: ['waqf', 'الوقف اللازم', 'Required stop', 'Stop to preserve the meaning.'],
  allowed: ['waqf', 'الوقف الجائز', 'Optional stop', 'You may stop or continue here.'],
  paired: ['waqf', 'تعانق الوقف', 'Paired stops', 'If you stop at one of the two signs, continue through the other.'],
  sakt: ['waqf', 'السكت', 'Sakt', 'Pause briefly without taking a breath when continuing here.'],
  optionalSakt: ['waqf', 'السكت الجائز', 'Optional sakt', 'A short breathless pause is one transmitted reading here.'],
  muttasil: ['madd', 'المد المتصل', 'Connected madd · 4 or 5 counts', 'A hamza follows the madd in the same word.'],
  muttasilStop: ['madd', 'المد المتصل عند الوقف', 'Connected madd at a stop · 4, 5 or 6 counts', 'Stopping on the final hamza also allows six counts.'],
  lazim: ['madd', 'المد اللازم', 'Necessary madd · 6 counts', 'The madd is followed by an original sukoon or a doubled consonant.'],
  ayn: ['madd', 'مد عين', 'Opening ‘ayn · 4 or 6 counts', 'The opening letter ‘ayn is recited by its name.'],
  munfasil: ['madd', 'المد المنفصل', 'Separated madd · 4 or 5 counts', 'The next word starts with hamza. Some of these words are written together in the mushaf.'],
  silah: ['madd', 'مد الصلة الكبرى', 'Greater silah · 4 or 5 counts', 'Extend the pronoun before hamza when continuing.'],
  arid: ['madd', 'المد العارض للسكون', 'Madd ‘arid · 2, 4 or 6 counts', 'Stopping at the ayah end makes the final consonant sakin.'],
  heavy: ['tafkheem-tarqeeq', 'تفخيم لام لفظ الجلالة', 'Heavy lam in Allah', 'Give the lam in the divine name a full sound.'],
  light: ['tafkheem-tarqeeq', 'ترقيق لام لفظ الجلالة', 'Light lam in Allah', 'Read the lam lightly after kasrah.'],
  imala: ['letter-relations', 'الإمالة', 'Imalah', 'Incline the sound of the alif toward ya.'],
  ishmam: ['letter-relations', 'الإشمام', 'Ishmam', 'Round the lips without sounding a dammah.'],
  tasheel: ['letter-relations', 'التسهيل', 'Tasheel', 'Ease the second hamza between hamza and alif.'],
} as const
type Cue = keyof typeof cues
const signs: Record<string, Cue> = {
  'ۖ': 'preferJoin', 'ۗ': 'preferStop', 'ۘ': 'required', 'ۚ': 'allowed', 'ۛ': 'paired',
}

// Only map sounds to ink when a matching orthographic anchor exists.
// The rest remain available in the complete sound-by-sound view.
const markedMadd: Record<string, Cue> = {
  R184_SILAH_KUBRA: 'silah', R185_MUTTASIL: 'muttasil', R185_MUTTASIL_WAQF: 'muttasilStop',
  R186_MUNFASIL: 'munfasil', R187_LAZIM_MUTHAQQAL: 'lazim', R187_R188_LAZIM: 'lazim',
  R188_AIN_LEEN_LAZIM: 'ayn',
}

export function extraSpans(ref: string, text: string, original: readonly Span[]): Span[] {
  const spans: Span[] = []
  const groups = data.ayahs[ref] ?? []
  let offset = 0
  text.split(/\s/u).forEach((word, index) => {
    const sounds = groups[index]?.map(code => data.sounds[code]) ?? []
    const rules = new Set(sounds.flatMap(p => p.rules ?? []))
    function add(id: Cue, start: number, end: number) {
      const topicId = cues[id][0]
      spans.push({ start: offset + start, end: offset + end, topicId, categoryId: 'cue-' + topicId, hukumId: id, ruleId: id })
    }
    for (let i = 0; i < word.length; i++) {
      const ch = word[i]
      if (ch === 'ٱ') {
        add('wasl', i, i+1)
        if (word[i+1] === 'ل' && word[i+2] === 'ۡ') add('lunar', i+1, i+3)
        if (word[i+1] === 'ل' && /[تثدذرزسشصضطظلن]/.test(word[i+2]) && word[i+3] === 'ّ' && !word.includes('للَّه')) add('solar', i+1, i+2)
      }
      if (i && ch === 'ْ' && 'اوي'.includes(word[i-1])) add('silent', i-1, i+1)
      if (i && ch === '۠') add('pauseAlif', i-1, i+1)
      if (signs[ch]) add(signs[ch], i, i+1)
      if (ch === 'ۜ' && word[i-1] !== 'ص') add(ref === '69:28' ? 'optionalSakt' : 'sakt', i, i+1)
      if (ch === '۪' && rules.has('R221_IMALA')) add('imala', i-1, i+1)
      if (ch === '۬') add(ref === '12:11' ? 'ishmam' : 'tasheel', i-1, i+1)
    }
    if (rules.has('R134_LAM_JALALA_ALIF')) {
      const lam = sounds.find(p => p.base === 'lam' && p.geminated)
      const i = word.indexOf('لَّ')
      if (lam && i >= 0) add(lam.tafkheem === 'moraqaq' ? 'light' : 'heavy', i, i+3)
    }
    // A word can contain several different madd signs, e.g. هَٰٓؤُلَآءِ.
    // Only align them when there is a one-to-one match in recitation order.
    const marks = [...word.matchAll(/ٓ/gu)]
    const lengths = sounds.flatMap(p => p.rules ?? []).map(r => markedMadd[r]).filter(Boolean)
    if (marks.length === lengths.length) marks.forEach(({index: i}, j) => {
      const id = lengths[j]
      if (id === 'muttasil' || id === 'lazim') {
        const prefix = id === 'lazim' ? 'madd-lazim' : 'madd-muttasil'
        if (original.some(r => r.start <= offset+i && r.end > offset+i && r.hukumId.startsWith(prefix))) return
      }
      if (i > 0) add(id, i-1, i+1)
    })
    if (rules.has('R189_AARED')) {
      const end = /[ايوىٰۥۦ](?=[ء-غف-ي][\p{M}۩]*$)/u.exec(word)
      if (end) add('arid', end.index, end.index+1)
    }
    offset += word.length + 1
  })
  return spans
}
