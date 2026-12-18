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
  hiddenNoon: ['noon-tanween', 'إخفاء النون الساكنة', 'Ikhfāʾ of nūn', 'Conceal the n sound with ghunnah before the next letter.'],
  openingIkhfa: ['noon-tanween', 'إخفاء النون في الحروف المقطعة', 'Ikhfāʾ in an opening letter', 'The name of this letter ends in nūn. Conceal that nūn with ghunnah before the next sound.'],
  openingEcho: ['qalqalah', 'قلقلة الدال في صاد', 'Qalqalah in the name ṣād', 'The name ṣād ends in a dāl with sukūn. Give the dāl an echo.'],
  openingClear: ['noon-tanween', 'إظهار النون في الحروف المقطعة', 'Clear nūn in an opening letter', 'Keep the final nūn of the letter name clear before wāw.'],
  tanweenClear: ['noon-tanween', 'إظهار التنوين', 'Clear tanween', 'Pronounce the n sound clearly before the throat letter.'],
  tanweenHidden: ['noon-tanween', 'إخفاء التنوين', 'Ikhfāʾ of tanween', 'Conceal the n sound with ghunnah before the next letter.'],
  tanweenIqlab: ['noon-tanween', 'قلب التنوين', 'Iqlāb of tanween', 'Change the n sound to a concealed mīm with ghunnah before bāʾ.'],
  tanweenMerge: ['noon-tanween', 'إدغام التنوين بغنة', 'Idghām of tanween with ghunnah', 'Merge the n sound into the next letter with ghunnah.'],
  tanweenMergeClear: ['noon-tanween', 'إدغام التنوين بلا غنة', 'Idghām of tanween without ghunnah', 'Merge the n sound into the next lām or rāʾ without ghunnah.'],
  tanweenWasl: ['noon-tanween', 'تحريك نون التنوين بالكسر', 'Tanween before hamzat al-waṣl', 'Give the n sound a short i when connecting to this word.'],
  daggerAlif: ['madd', 'الألف الخنجرية', 'Natural madd · 2 counts', 'The small alif marks a long ā. The written wāw is not sounded as a glide.'],
  shortened: ['madd', 'حذف حرف المد لالتقاء الساكنين', 'Madd before hamzat al-waṣl', 'The next word starts with hamzat al-waṣl. Keep the vowel short when joining.'],
  silahJoin: ['madd', 'مد الصلة الكبرى', 'Greater ṣilah (kubrā) · 4 or 5 counts when joining', 'The next ayah starts with hamza. The stretch applies only if you join the two ayahs.'],
  munfasilJoin: ['madd', 'المد المنفصل', 'Separated madd (munfaṣil) · 4 or 5 counts when joining', 'The next ayah starts with hamza. The longer stretch applies only if you join the two ayahs.'],
  iwad: ['madd', 'مد العوض', 'Madd ʿiwaḍ · 2 counts at a stop', 'At a stop, replace the final fatḥah tanween with a long ā.'],
  leenStop: ['madd', 'مد اللين', 'Madd līn · 2, 4 or 6 counts at a stop', 'When you stop, the final consonant loses its vowel and the glide can stretch.'],
  mergeWaw: ['letter-relations', 'إدغام الواو في الواو', 'Merging two wāws', 'Join the final wāw to the next wāw as one doubled sound.'],
  mergeYa: ['letter-relations', 'إدغام الياء في الياء', 'Merging two yāʾs', 'Read the two yāʾs as one doubled letter.'],
  badal: ['madd', 'مد البدل', 'Madd badal · 2 counts', 'A hamza precedes the long vowel. Hold the vowel for two counts.'],
  raJoinHeavy: ['tafkheem-tarqeeq', 'تفخيم الراء وصلاً', 'Heavy rāʾ when joining', 'Read the rāʾ heavy when continuing.'],
  raJoinLight: ['tafkheem-tarqeeq', 'ترقيق الراء وصلاً', 'Light rāʾ when joining', 'Read the rāʾ light when continuing.'],
  raHeavy: ['tafkheem-tarqeeq', 'تفخيم الراء', 'Heavy rāʾ', 'Give this rāʾ a full, heavy sound.'],
  raLight: ['tafkheem-tarqeeq', 'ترقيق الراء', 'Light rāʾ', 'Keep this rāʾ light.'],
  raStopHeavy: ['tafkheem-tarqeeq', 'تفخيم الراء وقفًا', 'Heavy rāʾ at a stop', 'When stopping, drop the final vowel and give the rāʾ a full sound.'],
  raStopLight: ['tafkheem-tarqeeq', 'ترقيق الراء وقفًا', 'Light rāʾ at a stop', 'When stopping, drop the final vowel and keep the rāʾ light.'],
  muttasil: ['madd', 'المد المتصل', 'Connected madd (muttaṣil) · 4 or 5 counts', 'A hamza follows the madd in the same word.'],
  muttasilStop: ['madd', 'المد المتصل عند الوقف', 'Connected madd at a stop · 4, 5 or 6 counts', 'Stopping on the final hamza also allows six counts.'],
  lazim: ['madd', 'المد اللازم', 'Necessary madd · 6 counts', 'The madd is followed by an original sukoon or a doubled consonant.'],
  ayn: ['madd', 'مد عين', 'Opening ‘ayn · 4 or 6 counts', 'The opening letter ‘ayn is recited by its name.'],
  munfasil: ['madd', 'المد المنفصل', 'Separated madd (munfaṣil) · 4 or 5 counts when joining', 'The next word starts with hamza. Some of these words are written together in the mushaf.'],
  silah: ['madd', 'مد الصلة الكبرى', 'Greater ṣilah (kubrā) · 4 or 5 counts when joining', 'The next word begins with hamza, so the vowel on the final hāʾ follows the length of munfaṣil.'],
  arid: ['madd', 'المد العارض للسكون', 'Madd ʿāriḍ · 2, 4 or 6 counts at a stop', 'Stopping at the ayah end makes the final consonant sakin.'],
  heavy: ['tafkheem-tarqeeq', 'تفخيم لام لفظ الجلالة', 'Heavy lam in Allah', 'Give the lam in the divine name a full sound.'],
  light: ['tafkheem-tarqeeq', 'ترقيق لام لفظ الجلالة', 'Light lam in Allah', 'Read the lam lightly after kasrah.'],
  imala: ['letter-relations', 'الإمالة', 'Imālah', 'Keep the rāʾ light and incline its long vowel toward an ī sound for two counts.'],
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

// At a boundary, the current word owns a clear or hidden n sound. A
// merged n is encoded on the first sound of the following word instead.
function tanweenCue(last: Sound[], next: Sound): Cue | undefined {
  const ending = last.slice(-2).flatMap(s => s.rules ?? [])
  if (ending.includes('R131_NOON_WIQAYA')) return 'tanweenWasl'
  if (next.rules?.includes('R142_IDGHAM_BILA_GHUNNA')) return 'tanweenMergeClear'
  if (next.rules?.some(r => r.startsWith('R141_IDGHAM_GHUNNA'))) return 'tanweenMerge'
  if (ending.includes('R143_IQLAB')) return 'tanweenIqlab'
  if (ending.includes('R144_IKHFA')) return 'tanweenHidden'
  if (ending.includes('R140_IZHAR_HALQI')) return 'tanweenClear'
}

// Match rāʾ by occurrence, never by the first letter of a context span.
// A written final vowel describes joining, while the phones stop at ayah end.
function resolveRa(word: string, offset: number, final: boolean, sounds: Sound[], local: Span[],
  superseded: Set<Span>, add: (id: Cue, start: number, end: number) => void) {
  if (sounds.some(p => p.rules?.includes('R011_MUQATTAAT'))) return
  const ras = sounds.filter(p => p.base === 'reh')
  const written = [...word.matchAll(/ر/gu)]
  if (ras.length === written.length) written.forEach(({index: i}, j) => {
    const light = ras[j].tafkheem === 'moraqaq'
    const matches = local.filter(s => s.hukumId.startsWith('raa-') &&
      word.lastIndexOf('ر', s.end-offset-1) === i)
    const ending = /^\p{M}*$/u.test(word.slice(i+1))
    const optional = matches.some(s => s.hukumId === 'raa-either-permissible' &&
      (ending || s.ruleId === 'raa-either-permissible.2'))
    if (!ending) for (const s of matches) {
      if (s.ruleId === 'raa-either-permissible.4') superseded.add(s)
    }
    if (optional) return
    if (final && ending && /[ٌٍَُِٖٞ]/u.test(word.slice(i+1))) {
      // The stopped track cannot supply the joined weight. For endings
      // missed by the corpus (e.g. tanween), use the written vowel.
      if (!matches.some(s => ['raa-tafkheem.1', 'raa-tarqeeq.1'].includes(s.ruleId)))
        add(/[ٍِٖ]/u.test(word.slice(i+1)) ? 'raJoinLight' : 'raJoinHeavy', i, word.length)
      add(light ? 'raStopLight' : 'raStopHeavy', i, word.length)
    } else {
      const definite = matches.filter(s => s.hukumId !== 'raa-either-permissible')
      const expected = light ? 'raa-tarqeeq' : 'raa-tafkheem'
      for (const s of definite) if (s.hukumId !== expected) superseded.add(s)
      if (!definite.some(s => s.hukumId === expected))
        add(light ? 'raLight' : 'raHeavy', i, i+1)
    }
  })
}

export function contextualSpans(ref: string, text: string, original: readonly Span[]) {
  const superseded = new Set<Span>()
  const spans: Span[] = []
  const groups = data.ayahs[ref] ?? []
  let offset = 0
  const words = text.split(/\s/u)
  words.forEach((word, index) => {
    const local = original.filter(s => s.start >= offset && s.start < offset + word.length)
    const final = index === words.length - 1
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
    // The opening letters are read by name. Align only unambiguous sounds.
    if (rules.has('R011_MUQATTAAT')) {
      const noonEndings = [...word.matchAll(/[عس]ٓ/gu)]
      const hidden = sounds.filter(p => p.rules?.includes('R144_IKHFA'))
      if (noonEndings.length === hidden.length) {
        for (const {index: i} of noonEndings) add('openingIkhfa', i, i+2)
      }
      if (word.includes('صٓ') && sounds.at(-1)?.qalqalah) add('openingEcho', word.indexOf('ص'), word.indexOf('ص')+2)
      if (word.includes('نٓ') && rules.has('R140_IZHAR')) add('openingClear', word.indexOf('ن'), word.indexOf('ن')+2)
    } else if (word.includes('ۨ') && rules.has('R144_IKHFA')) {
      const i = word.indexOf('ۨ')
      add('hiddenNoon', i, i+2)
    }
    if (word.includes('ر')) resolveRa(word, offset, final, sounds, local, superseded, add)
    // Fill gaps in the printed tanween patterns only at an independently
    // confirmed sound boundary (e.g. shaddah followed by tanween).
    if (!final && !local.some(s => s.topicId === 'noon-tanween' && s.end > offset+word.length)) {
      const tanween = /[ًٌٍٖۭٗٞۢ][اى]?\p{M}*$/u.exec(word)
      const next = groups[index+1]?.[0]
      if (tanween && next !== undefined) {
        const cue = tanweenCue(sounds, data.sounds[next])
        if (cue) add(cue, tanween.index, word.length+2)
      }
    }

    // Hamza below the alif and small vowel letters are absent from some
    // written badal patterns. Require the same long vowel in the sound track.
    if (rules.has('R181_BADAL')) {
      for (const match of word.matchAll(/إِ[يۦ]|ءُۥ/gu)) {
        const base = match[0][0] === 'إ' ? 'yeh_madd' : 'waw_madd'
        if (sounds.some(p => p.base === base && p.rules?.includes('R181_BADAL')) &&
          !local.some(s => s.hukumId === 'madd-badal' && s.start === offset+match.index))
          add('badal', match.index, match.index+match[0].length)
      }
    }

    for (const s of local) {
      // A soft letter merged into its twin is not a separate glide in waṣl.
      // A silent plural alif or pause sign can intervene in the spelling.
      const end = s.end - offset
      if (s.hukumId === 'leen-waw' && /^(?:اْ)?[ۖۗۚ]?$/u.test(word.slice(end)) &&
          words[index+1]?.startsWith('وّ') && data.sounds[groups[index+1]?.[0]]?.geminated) {
        superseded.add(s)
        add('mergeWaw', end-1, word.length+3)
      }
      if (s.hukumId === 'leen-yaa' && word.startsWith('يّ', end) &&
          sounds.some(p => p.base === 'yeh' && p.geminated)) {
        superseded.add(s)
        add('mergeYa', end-1, end+2)
      }
      // In chapter initials it is the end of the spelled-out letter name
      // that matters, not the printed consonant.
      if (s.topicId === 'qalqalah' && rules.has('R011_MUQATTAAT') &&
        !sounds.at(-1)?.qalqalah) superseded.add(s)
      if (s.hukumId === 'madd-badal' && rules.has('R222_TASHEEL') &&
        word.slice(s.start-offset, s.end-offset).includes('۬')) superseded.add(s)
      if (s.hukumId === 'leen-waw' && word[s.end-offset] === 'ٰ') {
        superseded.add(s)
        if (rules.has('R180_TABEEI')) add('daggerAlif', s.end-offset-1, s.end-offset+1)
      }
    }

    if (!local.some(s => s.hukumId === 'madd-iwad')) {
      const ending = /(?:[ًٗ]|َۢ)[اى][\p{M}۩]*$/u.exec(word)
      if (ending) add('iwad', ending.index, word.length)
    }

    // The phonetic track ends at waqf. The printed madd sign still tells us
    // what happens on joining the next ayah, independently of that track.
    if (final) {
      const join = /(?:ه[ُِ][ۥۦ]|ىٰ|[ايو])ٓ(?:اْ)?$/u.exec(word)
      if (join) add(join[0].startsWith('ه') ? 'silahJoin' : 'munfasilJoin', join.index, word.lastIndexOf('ٓ')+1)
      if (rules.has('R190_LEEN')) {
        const glide = /[وي]ۡ(?=[ء-غف-ي]\p{M}*$)/u.exec(word)
        if (glide) add('leenStop', glide.index, glide.index+2)
      }
    } else if (words[index+1].startsWith('ٱ') && sounds.at(-1)?.kind === 'vowel') {
      for (const s of local) {
        if (!['madd-tabee-kalimi', 'madd-badal'].includes(s.hukumId)) continue
        if (/^(?:اْ)?[ۖۗۚ]?$/u.test(word.slice(s.end-offset)))
          add('shortened', s.start-offset, s.end-offset)
      }
    }

    // A dagger alif alone is not proof of a long vowel. Only retain a
    // same-word hamza match if the track actually contains connected madd.
    if (!rules.has('R185_MUTTASIL') && !rules.has('R185_MUTTASIL_WAQF')) {
      for (const s of local) if (s.hukumId === 'madd-muttasil') {
        superseded.add(s)
        for (const base of local) if (base.start === s.start && base.hukumId === 'madd-tabee-kalimi')
          superseded.add(base)
      }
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
      // Include the complete vowel carrier even when the corpus ends before
      // the madd sign (هِۦٓ, هُۥٓ and ىٰٓ).
      const start = id === 'silah' ? i-3 : word.slice(i-2,i) === 'ىٰ' ? i-2 : i-1
      if (start >= 0) add(id, start, i+1)
    })
    // An unwritten wāw before hamza can still carry connected madd.
    if (!marks.length && rules.has('R185_MUTTASIL') && word.includes('ُـٔ')) {
      const i = word.indexOf('ُـٔ')
      add('muttasil', i, i+2)
    }
    if (rules.has('R189_AARED')) {
      const end = /[ايوىٰۥۦ](?=[ء-غف-ي][\p{M}۩]*$)/u.exec(word)
      if (end) add('arid', end.index, end.index+1)
      else if (rules.has('R134_LAM_JALALA_ALIF') && word.includes('لَّ'))
        add('arid', word.indexOf('لَّ'), word.indexOf('لَّ')+3)
    }
    offset += word.length + 1
  })
  return { spans, superseded }
}
