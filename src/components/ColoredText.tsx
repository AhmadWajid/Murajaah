'use client'

import type { CSSProperties } from 'react'
import { TOPIC_COLORS } from '@/lib/tajweed/colors'
import { readingRuns } from '@/lib/tajweed/arabicShaping'
import type { Mark } from '@/lib/tajweed/study'

type Props = {
  text: string
  marks: readonly Mark[]
  offset?: number
  emphasize?: boolean
  sounds?: boolean
}

function ink(topic?: string) {
  return topic === 'letter' ? '#166550' : topic && TOPIC_COLORS[topic]
}

// CSS Highlights clip Arabic ink at range boundaries. Inline color changes
// let the browser shape the whole word. Never put padding, a bidi boundary,
// or a separate formatting context between joined letters.
export function ReadingWord({ text, offset = 0, marks, emphasize, sounds }: Props) {
  if (!marks.length) return text
  const runs = readingRuns(text, marks, offset, sounds)
  const content = runs.map(({ text, topicId, alternate }, i) => {
    const color = ink(topicId)
    if (!color) return text
    // Joined Arabic glyphs extend into neighboring runs. A solid background
    // on the later run can paint over an entire letter in Chrome.
    const backgroundColor = sounds
      ? `color-mix(in srgb, ${color} ${emphasize ? 30 : alternate ? 25 : 15}%, transparent)`
      : emphasize ? color + '28' : undefined
    return <span key={i} style={{ color, backgroundColor }}>{text}</span>
  })
  if (runs.length < 2) return content
  // Some contextual forms stack a medial jīm, ḥāʾ or khāʾ under its
  // neighbor with almost no horizontal advance. Use the font's flatter
  // joined forms for these runs. Preserve lām-alif and divine-name shaping.
  const bases = text.replace(/\p{M}/gu, '')
  const stacked = /[بتثجحخسشصضطظعغفقكلمنهي][جحخ]/u.test(bases) && !/ل[اأإآ]|لله/u.test(bases)
  return <span data-ink={text} style={{
    fontFeatureSettings: stacked ? '"calt" 0' : undefined,
    '--ink-first': ink(runs[0].topicId) ?? 'currentColor',
    '--ink-last': ink(runs[runs.length - 1].topicId) ?? 'currentColor',
  } as CSSProperties}>{content}</span>
}

export function ColoredText({ text, offset = 0, ...props }: Props) {
  // Study examples can cross a word boundary. Preserve the original spaces
  // and keep all positions relative to the start of the ayah.
  const parts = []
  let position = offset
  for (const word of text.split(' ')) {
    if (parts.length) parts.push(' ')
    parts.push(<ReadingWord key={position} {...props} text={word} offset={position} />)
    position += Array.from(word).length + 1
  }
  return <span lang="ar" dir="rtl" className="font-arabic study-text">{parts}</span>
}
