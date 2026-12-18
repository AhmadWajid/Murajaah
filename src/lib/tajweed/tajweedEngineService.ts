/**
 * High-level service that combines the vendored corpus, precomputed annotations,
 * and edition text to provide tajweed data for the UI.
 *
 * This replaces the old SQLite-based word-level `<rule>` tag parsing with the
 * quranpedia scholar-authored 182-rule corpus and precomputed spans.
 */

import { cues, contextualSpans, getPronunciation } from './phonetics'
import { hams, hamsSpans } from './hams'
import { ruleTarget } from './targets'
import { getCorpus } from './corpus'
import { getAnnotations } from './annotations'
import { getAyahText } from './edition'
import { unpack, resolveOverlaps, sliceSpan } from './unpack'
import type { Corpus, Span } from './types'
import { TOPIC_COLORS } from './colors'
import { TOPIC_LABELS_EN as TOPIC_LABELS_EN_FULL, HUKUM_LABELS_EN, RULE_LABELS_EN } from './translations'

// Re-export for convenience
export { TOPIC_COLORS }
export { TOPIC_LABELS_EN as TOPIC_LABELS_EN } from './translations'
export { HUKUM_LABELS_EN } from './translations'
export { RULE_LABELS_EN } from './translations'
export type { Span, Corpus }

export interface EngineTajweedRule {
  class: string // topic ID, e.g. "madd", "qalqalah"
  text: string
  startIndex: number
  endIndex: number
  ruleId: string
  hukumId: string
  categoryId: string
  topicId: string
  // Pre-resolved labels from the corpus, so the client doesn't need to load rules.json
  hukumLabel: string // e.g. "المد الطبيعي الكلمي"
  ruleLabel: string // e.g. "الألف الساكنة المسبوقة بحرف مفتوح"
  topicLabel: string // e.g. "المد"
  // English translations
  hukumLabelEn: string // e.g. "Natural Madd (Madd Tabi'i — 2 counts)"
  topicLabelEn: string // e.g. "Prolongation (Madd)"
  ruleLabelEn: string   // e.g. "Sukoon alef preceded by a fatha letter (except open hamza)"
}

export interface EngineTajweedWord {
  id: number
  location: string
  surah: number
  ayah: number
  word: number
  text: string
  tajweedRules: EngineTajweedRule[]
  overlappingRules?: Pick<EngineTajweedRule, 'class' | 'text' | 'startIndex' | 'endIndex' | 'hukumLabelEn'>[]
}

export interface AyahTajweedData {
  text: string
  spans: Span[]
  words: EngineTajweedWord[]
}

let corpusCache: Corpus | null = null

function corpus(): Corpus {
  if (!corpusCache) {
    const base = getCorpus()
    const supplemental = Object.entries(cues)
    corpusCache = {
      ...base,
      topics: [...base.topics,
        { id: 'wasl', label: { ar: 'الوصل والرسم' } },
        { id: 'waqf', label: { ar: 'الوقف والسكت' } }, { id: hams.topicId, label: { ar: 'الهمس' } }],
      categories: [...base.categories,
        ...Array.from(new Set(supplemental.map(([, cue]) => cue[0]))).map(topic => ({
          id: 'cue-' + topic, topic, label: { ar: 'علامات التلاوة' },
        })), { id: hams.categoryId, topic: hams.topicId, label: { ar: 'الحروف المهموسة' } }],
      hukums: [...base.hukums,
        ...supplemental.map(([id, cue]) => ({ id, category: 'cue-' + cue[0], label: { ar: cue[1] } })), { id: hams.hukumId, category: hams.categoryId, label: { ar: 'الهمس عند السكون' } }],
    }
  }
  return corpusCache
}

/**
 * Returns the full ayah text and resolved (non-overlapping) spans for `surah:ayah`.
 * The text is the Uthmani Hafs edition that the precomputed spans are aligned to.
 */
export function getAyahTajweed(surah: number, ayah: number): AyahTajweedData {
  const text = getAyahText(surah, ayah)
  const rawSpans = getAllSpans(surah, ayah, text)
  const applicable = rawSpans.filter(s => !s.superseded).map(s => ruleTarget(text, s))
  const spans = resolveOverlaps(applicable.filter(s => s.topicId !== 'waqf'))
  const words = splitIntoWords(text, spans, surah, ayah)
  const overlaps = applicable.filter(s => !spans.includes(s))
  if (overlaps.length) {
    splitIntoWords(text, overlaps, surah, ayah).forEach((word, i) => {
      if (!word.tajweedRules.length) return
      words[i].overlappingRules = word.tajweedRules.map(r => ({
        class: r.class, text: r.text, startIndex: r.startIndex, endIndex: r.endIndex, hukumLabelEn: r.hukumLabelEn,
      }))
    })
  }
  return { text, spans, words }
}

function getAllSpans(surah: number, ayah: number, text: string) {
  const ref = `${surah}:${ayah}`
  const original = unpack(getAnnotations(), corpus(), ref)
  const { spans: additions, superseded } = contextualSpans(ref, text, original)
  const contextual = additions.filter(s => s.topicId === 'madd')
  const specific = [...contextual, ...original.filter(s => !superseded.has(s) && (
    s.hukumId.startsWith('madd-lazim') || ['madd-muttasil', 'madd-munfasil'].includes(s.hukumId)
  ))]

  // Keep the original data for inspection. Resolve competing readings on
  // the same carrier, not every overlap (a single word may have two madds).
  for (const span of original) {
    const id = span.hukumId
    if (id === 'seven-alefs' || id === 'seven-alefs-khulf') {
      const alif = text.lastIndexOf('ا', span.end-1)
      for (const s of [...original, ...additions]) {
        if (['silent', 'pauseAlif', 'madd-tabee-kalimi'].includes(s.hukumId) &&
          s.start <= alif && alif < s.end) superseded.add(s)
      }
    } else if (span.topicId === 'madd') {
      const base = id === 'madd-tabee-kalimi' || id === 'madd-badal'
      if (base && additions.some(s => s.hukumId === 'silent' && s.start === span.end-1)) superseded.add(span)
      const replaced = (base ? specific : contextual).some(other => {
        if (other.hukumId === 'shortened' || other.hukumId === 'iwad')
          return base && other.start === span.start
        const mark = text.indexOf('ٓ', other.start)
        const anchor = mark >= 0 && mark < other.end ? mark : other.start
        if (span.start <= anchor && anchor < span.end) return true
        // Small letters and alif maqṣūrah can exclude the following madd sign.
        return (base || id === 'madd-silah-sughra') && span.start <= other.start && other.start < span.end
      })
      if (replaced) superseded.add(span)
    } else if (span.categoryId === 'tafkheem-ranks') {
      // A doubled letter may also match the simple version of the same rank.
      if (span.ruleId.endsWith('.1') && original.some(s => s.start === span.start &&
        s.hukumId === id && s.ruleId.endsWith('.2'))) superseded.add(span)
    } else if (id === 'qalqalah-mutatarrifa' &&
      original.some(s => s.start === span.start && s.hukumId === 'qalqalah-kubra')) superseded.add(span)
  }
  return [...original, ...hamsSpans(text), ...additions].map(span => ({
    ...span, superseded: superseded.has(span),
  }))
}

// Source of the match. Explanations and comparisons are written by Murajaah.
function ruleSource(span: Span) {
  if (span.topicId === 'hams') return 'Murajaah'
  if (!span.categoryId.startsWith('cue-')) return 'Quranpedia'
  if (['wasl', 'waqf'].includes(span.topicId) ||
    ['ishmam', 'tasheel', 'raJoinLight', 'raJoinHeavy', 'silahJoin', 'munfasilJoin', 'shortened', 'iwad'].includes(span.hukumId)) return 'Murajaah'
  return 'Quran Lab'
}

// A display color is exclusive. A ruling is not. Keep whole cross-word
// occurrences here, even when another rule wins the color for those letters.
export function getAyahBreakdown(surah: number, ayah: number) {
  const text = getAyahText(surah, ayah)
  const occurrences = getAllSpans(surah, ayah, text)
    .sort((a, b) => a.start - b.start)
    .map(span => ({
      ...span,
      text: sliceSpan(text, span),
      source: ruleSource(span),
      school: span.categoryId === 'tafkheem-ranks'
        ? corpus().hukums.find(h => h.id === span.hukumId)?.school?.id : undefined,
      hukumLabel: getHukumLabel(span.hukumId),
      hukumLabelEn: getHukumLabelEn(span.hukumId),
      ruleLabel: getRuleLabel(span.ruleId),
      ruleLabelEn: getRuleLabelEn(span.ruleId),
    }))
  return { text, occurrences, pronunciation: getPronunciation(`${surah}:${ayah}`, text) }
}

/**
 * Splits the ayah text into words by whitespace and maps ayah-level spans
 * to word-level positions, producing data compatible with TajweedAyahText.
 */
function splitIntoWords(
  ayahText: string,
  spans: readonly Span[],
  surah: number,
  ayah: number,
): EngineTajweedWord[] {
  const codePoints = Array.from(ayahText)

  // Find word boundaries by splitting on spaces (preserving code-point offsets)
  const wordRanges: { start: number; end: number }[] = []
  let wordStart = -1

  for (let i = 0; i < codePoints.length; i++) {
    const ch = codePoints[i]
    if (ch === ' ' || ch === '\u00A0' || ch === '\u200F') {
      if (wordStart >= 0) {
        wordRanges.push({ start: wordStart, end: i })
        wordStart = -1
      }
    } else {
      if (wordStart < 0) wordStart = i
    }
  }
  if (wordStart >= 0) {
    wordRanges.push({ start: wordStart, end: codePoints.length })
  }

  return wordRanges.map((range, index) => {
    const wordText = codePoints.slice(range.start, range.end).join('')

    // Find spans that overlap this word and adjust offsets to be word-relative
    const wordRules: EngineTajweedRule[] = []

    for (const span of spans) {
      // Span must overlap the word range
      if (span.end <= range.start || span.start >= range.end) continue

      const relStart = Math.max(0, span.start - range.start)
      const relEnd = Math.min(range.end - range.start, span.end - range.start)

      if (relEnd <= relStart) continue

      wordRules.push({
        class: span.topicId,
        text: Array.from(wordText).slice(relStart, relEnd).join(''),
        startIndex: relStart,
        endIndex: relEnd,
        ruleId: span.ruleId,
        hukumId: span.hukumId,
        categoryId: span.categoryId,
        topicId: span.topicId,
        hukumLabel: getHukumLabel(span.hukumId),
        ruleLabel: getRuleLabel(span.ruleId),
        topicLabel: getTopicLabelAr(span.topicId),
        hukumLabelEn: getHukumLabelEn(span.hukumId),
        topicLabelEn: getTopicLabelEn(span.topicId),
        ruleLabelEn: getRuleLabelEn(span.ruleId),
      })
    }

    // Sort rules by startIndex
    wordRules.sort((a, b) => a.startIndex - b.startIndex)

    return {
      id: surah * 1000000 + ayah * 1000 + index + 1,
      location: `${surah}:${ayah}:${index + 1}`,
      surah,
      ayah,
      word: index + 1,
      text: wordText,
      tajweedRules: wordRules,
    }
  })
}

// --- Description helpers ---

const hukumLabelCache = new Map<string, string>()
const ruleLabelCache = new Map<string, string>()

function getHukumLabel(hukumId: string): string {
  let label = hukumLabelCache.get(hukumId)
  if (label !== undefined) return label
  const hukum = corpus().hukums.find((h) => h.id === hukumId)
  label = hukum?.label.ar ?? hukumId
  hukumLabelCache.set(hukumId, label)
  return label
}

function getRuleLabel(ruleId: string): string {
  // The corpus caption says mīm, but its pattern and ruling both specify bāʾ.
  if (ruleId === 'iqlab-noon.1') return 'إذا جاء بعد النون الساكنة حرف الباء'
  if (Object.hasOwn(cues, ruleId)) return cues[ruleId as keyof typeof cues][1]
  if (ruleId === hams.ruleId) return 'جريان النَّفَس عند النطق بالحرف الساكن، وفي التاء والكاف يكون الهمس بعد الشدة.'
  let label = ruleLabelCache.get(ruleId)
  if (label !== undefined) return label
  const rule = corpus().rules.find((r) => r.id === ruleId)
  label = rule?.label.ar ?? ruleId
  ruleLabelCache.set(ruleId, label)
  return label
}

/** Returns "الحكم — Rule" in Arabic for a span. */
export function describeSpan(span: Pick<Span, 'hukumId' | 'ruleId'>): string {
  const hukum = getHukumLabel(span.hukumId)
  const rule = getRuleLabel(span.ruleId)
  return hukum && rule ? `${hukum} — ${rule}` : (hukum ?? rule ?? span.ruleId)
}

/** Returns the English topic label for a topic ID. */
export function getTopicLabelEn(topicId: string): string {
  return TOPIC_LABELS_EN_FULL[topicId] ?? topicId
}

/** Returns the Arabic topic label for a topic ID. */
export function getTopicLabelAr(topicId: string): string {
  const topic = corpus().topics.find((t) => t.id === topicId)
  return topic?.label.ar ?? topicId
}

/** Returns the English hukum label for a hukum ID. */
export function getHukumLabelEn(hukumId: string): string {
  if (Object.hasOwn(cues, hukumId)) return cues[hukumId as keyof typeof cues][2]
  return HUKUM_LABELS_EN[hukumId] ?? hukumId
}

/** Returns the English rule label for a rule ID. */
export function getRuleLabelEn(ruleId: string): string {
  if (Object.hasOwn(cues, ruleId)) return cues[ruleId as keyof typeof cues][3]
  return RULE_LABELS_EN[ruleId] ?? ruleId
}

/** Returns the color for a topic ID. */
export function getTopicColor(topicId: string): string {
  return TOPIC_COLORS[topicId] ?? 'currentColor'
}

/** Returns all topics with their labels and colors. */
export function getTopics(): Array<{ id: string; labelAr: string; labelEn: string; color: string }> {
  return corpus().topics.map((t) => ({
    id: t.id,
    labelAr: t.label.ar,
    labelEn: TOPIC_LABELS_EN_FULL[t.id] ?? t.id,
    color: TOPIC_COLORS[t.id] ?? 'currentColor',
  }))
}

/** Returns all categories for a topic. */
export function getCategoriesForTopic(topicId: string): Array<{ id: string; labelAr: string }> {
  return corpus()
    .categories.filter((c) => c.topic === topicId && !c.empty)
    .map((c) => ({ id: c.id, labelAr: c.label.ar }))
}

/** Returns all ahkam for a category. */
export function getHukumsForCategory(categoryId: string): Array<{ id: string; labelAr: string }> {
  return corpus()
    .hukums.filter((h) => h.category === categoryId)
    .map((h) => ({ id: h.id, labelAr: h.label.ar }))
}

/** Returns the text covered by a span. */
export function getSpanText(ayahText: string, span: Pick<Span, 'start' | 'end'>): string {
  return sliceSpan(ayahText, span)
}
