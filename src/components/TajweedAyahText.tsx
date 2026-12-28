'use client';

import React, { useEffect, useRef, useState } from 'react'
import { markedWords, type MistakeData } from '@/lib/mistakes'
import { ReadingWord } from './ColoredText'
import { useTajweedFocus } from './TajweedFocus'
import { getTajweedWords, type TajweedWord } from '@/lib/tajweedService'

interface TajweedAyahTextProps {
  endMarker?: React.ReactNode;
  onStudyWord?: (index: number) => void;
  practice?: { start: number; end: number; highlight: boolean; selected?: {start: number; end: number}; revealed: number | null };
  words?: TajweedWord[];
  ayahText: string;
  surahNumber: number;
  ayahNumber: number;
  className?: string;
  fontSize?: number;
  arabicFontSize?: number;
  translationFontSize?: number;
  fontTargetArabic?: boolean;
  pageNumber?: number;
  hideWords?: boolean;
  hideWordsDelay?: number;
  showWordTranslation?: boolean;
  disableTajweedColors?: boolean;
  displayMode?: 'block' | 'inline';
  useV4Tajweed?: boolean;
  mistake?: MistakeData | boolean;
  hideMistake?: boolean;
  onRevealWord?: () => void;
}

function wordMarks(word: TajweedWord, topic: string) {
  const rules = topic
    ? [...word.tajweedRules, ...word.overlappingRules ?? []].filter(r => r.class === topic)
    // A standalone pause mark would color the preceding letter as well.
    : word.tajweedRules.filter(r => r.class !== 'waqf' || !/^\p{M}+$/u.test(r.text))
  return rules.map(r => ({ start: r.startIndex, end: r.endIndex, topicId: r.class }))
}

export function TajweedAyahText({
  words, endMarker, ayahText, surahNumber, ayahNumber, className = '', arabicFontSize = 24,
  hideWords = false, hideWordsDelay = 500,
  disableTajweedColors = false, displayMode = 'block',
  mistake, hideMistake = false, onRevealWord, onStudyWord, practice,
}: TajweedAyahTextProps) {
  const { topic } = useTajweedFocus()
  const [fetched, setFetched] = useState<TajweedWord[]>([])
  const tajweedWords = words ?? fetched
  const mistakeWords = markedWords(mistake)
  const highlightWhole = !!mistake && (hideWords || hideMistake) && !mistakeWords
  const [visible, setVisible] = useState<Set<number>>(new Set())
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    if (words) return
    let stale = false
    setFetched([])
    getTajweedWords(surahNumber, ayahNumber).then(result => {
      if (!stale) setFetched(result)
    })
    return () => { stale = true }
  }, [surahNumber, ayahNumber, words])

  useEffect(() => {
    const pending = timers.current
    setVisible(new Set())
    return () => {
      pending.forEach(clearTimeout)
      pending.clear()
    }
  }, [hideWords, hideMistake, mistake, surahNumber, ayahNumber])

  function reveal(i: number) {
    clearTimeout(timers.current.get(i))
    setVisible(old => new Set([...old].filter(n => n < i)).add(i))
  }

  function conceal(i: number) {
    clearTimeout(timers.current.get(i))
    timers.current.set(i, setTimeout(() => {
      setVisible(old => { const next = new Set(old); next.delete(i); return next })
      timers.current.delete(i)
    }, hideWordsDelay))
  }

  return (
    <span dir="rtl" lang="ar" className={`arabic-text uthmanic-hafs ${className}`}
      style={{display:displayMode, '--custom-font-size': arabicFontSize + 'px', lineHeight:2} as React.CSSProperties}>
      {!tajweedWords.length && !hideWords && ayahText}
      {tajweedWords.map((word, i) => {
        const symbol = !!practice && word.text === '۞'
        const position = i + (tajweedWords[0].text === '۞' ? 0 : 1)
        const inRange = practice && position >= practice.start && position <= practice.end
        const masked = inRange && practice.revealed !== null && position - practice.start >= practice.revealed
        const marked = highlightWhole || mistakeWords?.includes(word.word)
        const covered = hideWords || (hideMistake && marked)
        const hidden = masked || (covered && !visible.has(i))
        const interactive = !symbol && !!(onStudyWord || covered) && (practice?.revealed == null || !!masked)
        function activate() {
          if (!interactive) return
          if (covered) {
            onRevealWord?.()
            if (visible.has(i)) conceal(i)
            else reveal(i)
          } else onStudyWord?.(i)
        }
        const content = <span className="reader-word" role={interactive ? 'button' : undefined}
            tabIndex={interactive ? 0 : undefined}
            data-mistake={marked || undefined}
            data-phrase={inRange && practice.highlight || undefined}
            aria-pressed={practice && interactive && practice.revealed === null ? !!practice.selected && position >= practice.selected.start && position <= practice.selected.end : undefined}
            aria-label={hidden ? 'Reveal word' : undefined}
            onPointerMove={e => {
              // Closing Display over a stationary cursor must not reveal the word underneath.
              if (covered && e.pointerType === 'mouse' && !visible.has(i) && (e.movementX || e.movementY)) reveal(i)
            }}
            onPointerLeave={e => { if (covered && e.pointerType === 'mouse') conceal(i) }}
            onClick={e => { if (!interactive) return; e.stopPropagation(); if (!window.getSelection()?.toString()) activate() }}
            onKeyDown={e => {
              if (interactive && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); activate() }
            }}
            style={hidden && !marked ? {outline: '1px dashed var(--border)'} : undefined}>
            <span data-quran-word="" aria-hidden={hidden || undefined} style={{opacity: hidden ? 0 : 1}}>
              {disableTajweedColors ? word.text : <ReadingWord text={word.text} marks={wordMarks(word, topic)} />}
            </span>
          </span>
        const last = i === tajweedWords.length - 1
        if (last && endMarker) return <span key={word.id} className="whitespace-nowrap">{content}{endMarker}</span>
        return <React.Fragment key={word.id}>{content}{!last && ' '}</React.Fragment>
      })}
      {!tajweedWords.length && endMarker}
    </span>
  )
}
