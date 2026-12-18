'use client'

import { createPortal } from 'react-dom'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookOpenCheck, Check, ChevronDown, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react'
import { adjacentVerse } from '@/lib/recitationControls'
import { hasStudyData, loadStudyChapter, studyFor, wordExcerpt, wordMeanings, type Study } from '@/lib/hifdh'
import type { TajweedWord } from '@/lib/tajweedService'
import { TajweedAyahText } from './TajweedAyahText'
import AyahTranslation from './AyahTranslation'
import { alignReaderText } from '@/lib/readerAlignment'
import styles from './MemorizeAyah.module.css'

export function MemorizeToggle({ ref, verse, active, controls, disabled, onClick }: {
  ref: React.Ref<HTMLButtonElement>
  verse: string
  active: boolean
  controls: string
  disabled: boolean
  onClick: () => void
}) {
  const label = active ? 'Close practice' : 'Memorize '+verse
  return <button ref={ref} type="button" data-start-practice aria-label={label} title={label}
    disabled={disabled} aria-expanded={active} aria-controls={active ? controls : undefined} onClick={onClick}>
    {active ? <Check size={18}/> : <BookOpenCheck size={18}/>}
    <span>{active ? 'Done' : 'Memorize'}</span>
  </button>
}

interface Props {
  inline?: { controls: HTMLElement; marker: React.ReactNode }
  id: string
  surah: number
  ayah: number
  text: string
  words: TajweedWord[]
  translation: string
  arabicSize: number
  englishSize: number
  initiallyHidden: boolean
  close: () => void
  navigate: (ref: string) => void
}

export default function MemorizeAyah(props: Props) {
  const { surah, ayah, text, words, id, close } = props
  const ref = surah + ':' + ayah
  const supported = hasStudyData(surah)
  const [study, setStudy] = useState<Study | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!supported) return
    let stale = false
    loadStudyChapter(surah).then(chapter => {
      const result = studyFor(chapter, ref, text)
      if (words.map(word => word.text).join(' ') !== text) throw new Error('Reader words differ')
      if (!stale) setStudy(result)
    }).catch(() => { if (!stale) setFailed(true) })
    return () => { stale = true }
  }, [ref, surah, supported, text, words, retry])

  const loading = supported && !study && !failed
  const retryNotice = failed && <p role="status" className="text-sm text-muted-foreground">Phrase data unavailable.{' '}
    <button className="underline" onClick={() => { setFailed(false); setRetry(n => n+1) }}>Retry</button>
  </p>
  if (props.inline) return <>
    <Practice {...props} study={study} loading={loading} />
    {failed && createPortal(retryNotice, props.inline.controls)}
  </>
  return <section className={styles.panel} tabIndex={-1} id={id} aria-label={'Memorize ' + ref}
    onClick={event => event.stopPropagation()}
    onKeyDown={event => {
      event.stopPropagation()
      if (event.key === 'Escape') close()
    }}>
    <Practice {...props} study={study} loading={loading} />
    {retryNotice}
  </section>
}

function Practice({ surah, ayah, text, words, arabicSize, englishSize, translation, initiallyHidden,
  inline, navigate, study, loading, id }: Props & { study: Study | null; loading: boolean }) {
  const [step, setStep] = useState(0)
  const [whole, setWhole] = useState(initiallyHidden)
  const [position, setPosition] = useState(0)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const sourceButton = useRef<HTMLButtonElement>(null)
  const [revealed, setRevealed] = useState<number | null>(initiallyHidden ? 0 : null)
  const { entry, english } = study ?? {}
  const offset = words[0]?.text === '۞' ? 1 : 0
  const total = words.length - offset
  const chunks = entry?.chunks ?? []
  const phrase = whole ? undefined : chunks[step]
  const start = phrase?.start ?? 1
  const end = phrase?.end ?? total
  const meanings = useMemo(() => entry?.chunks.flatMap(p => wordMeanings(entry, p)) ?? [], [entry])
  const match = meanings[position-1]
  const contextPhrase = match?.quranCom
    ? phrase ?? chunks.find(p => p.start <= position && position <= p.end)
    : undefined
  const expression = entry?.links[position-1]?.expression
  const notes = entry?.context?.filter(note => note.range[0] >= start && note.range[1] <= end)
  // Combined meanings have one stop, even if the reader tapped the second word.
  function adjacentMeaning(direction: -1 | 1) {
    let next = position + direction
    while (next >= 1 && next <= total) {
      const item = meanings[next-1]
      if (item.start !== match.start || item.end !== match.end) return next
      next += direction
    }
  }
  const alignment = useMemo(() => english && alignReaderText(translation, english, phrase), [translation, english, phrase])
  function tone(first: number, last: number) {
    if (match && match.tokens.includes(first) && match.tokens.includes(last)) return match.quranCom ? 'context' : 'word'
    if (expression && first >= expression[0] && last <= expression[1]) return 'context'
    if (phrase && chunks.length > 1 && first >= phrase.enStart && last <= phrase.enEnd) return 'phrase'
  }
  // Paint contiguous runs so whitespace and wrapping stay identical to reading.
  const highlights: {start: number; end: number; color: string}[] = []
  for (const token of alignment ?? []) {
    const color = tone(token.first, token.last)
    if (!color) continue
    const prev = highlights[highlights.length-1]
    if (prev?.color === color && !translation.slice(prev.end, token.start).trim()) prev.end = token.end
    else highlights.push({start:token.start, end:token.end, color})
  }
  const hidden = revealed !== null
  const multiple = chunks.length > 1
  const arabic = useRef<HTMLSpanElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const follow = useRef<'phrase' | 'word' | null>(null)
  const translationBox = useRef<HTMLDivElement>(null)
  const next = adjacentVerse({surah, ayah}, 1)
  const from = whole || step === 0 ? study?.from : null
  const through = whole || step >= chunks.length-1 ? study?.through : null
  const tafsir = `https://quran.ksu.edu.sa/tafseer/saadi/sura${surah}-aya${ayah}.html`
  const publisher = `https://quranenc.com/en/browse/english_hilali_khan/${surah}#ayah-${ayah}`
  const wordSource = `https://quran.com/${surah}/${ayah}`

  function readingTop() {
    const verse = arabic.current?.closest('[data-verse], [id^=ayah-]')
    return verse ? parseFloat(getComputedStyle(verse).scrollMarginTop) : 16
  }

  // Keep a long translation aligned with the active phrase inside its own pane.
  useLayoutEffect(() => {
    const box = translationBox.current
    if (!inline || !box || box.scrollHeight <= box.clientHeight) return
    const match = box.querySelector('[data-tone=word]') ?? box.querySelector('[data-tone]')
    if (!match) return
    const bounds = box.getBoundingClientRect()
    const line = match.getBoundingClientRect()
    if (line.top < bounds.top || line.bottom > bounds.bottom) {
      box.scrollBy({top: line.top - bounds.top - 6, behavior:'instant'})
    }
  }, [inline, position, step, translation, alignment])

  // Only follow deliberate steps that leave the visible reading area.
  // Opening study or selecting a word should never recenter the reader.
  useLayoutEffect(() => {
    if (!follow.current) return
    const selector = follow.current === 'word' ? '.reader-word[aria-pressed="true"]' : '[data-phrase]'
    follow.current = null
    const active = arabic.current?.querySelectorAll(selector)
    if (!active?.length) return
    const top = readingTop()
    const bottom = (inline?.controls.getBoundingClientRect().top ??
      Math.min(controls.current?.getBoundingClientRect().top ?? Infinity, window.innerHeight)) - 12
    const first = active[0].getBoundingClientRect().top
    const last = active[active.length-1].getBoundingClientRect().bottom
    const delta = first < top ? first - top : last > bottom ? Math.min(first - top, last - bottom) : 0
    if (Math.abs(delta) > 1) window.scrollBy({top: delta,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})
  }, [step, whole, position])

  function move(index: number) {
    follow.current = 'phrase'
    setStep(index)
    setWhole(false)
    setPosition(position ? chunks[index].start : 0)
    setSourcesOpen(false)
    if (hidden) setRevealed(0)
  }
  function toggleWhole() {
    if (whole) return move(step)
    setWhole(true)
    setSourcesOpen(false)
    if (hidden) setRevealed(0)
  }
  function reveal(position: number) {
    setRevealed(position >= end-start+1 ? null : position)
  }
  function choose(word: number, viaArrow = false) {
    if (hidden) {
      reveal(Math.max(revealed, word-start+1))
      return
    }
    if (!entry) return
    const index = chunks.findIndex(p => p.start <= word && p.end >= word)
    if (index < 0) return
    setStep(index)
    if (viaArrow) follow.current = 'word'
    setPosition(!viaArrow && word === position ? 0 : word)
    setSourcesOpen(false)
  }

  const previousWord = match ? adjacentMeaning(-1) : undefined
  const nextWord = match ? adjacentMeaning(1) : undefined
  const last = step === chunks.length-1
  const nextAyah = !inline && next && (() => navigate(next.surah+':'+next.ayah))
  const passage = <span className={styles.arabic} ref={arabic}>
    <TajweedAyahText ayahText={text} words={words} surahNumber={surah} ayahNumber={ayah}
      arabicFontSize={arabicSize} displayMode={inline ? 'inline' : 'block'} endMarker={inline?.marker}
      practice={{start, end, highlight: !!phrase && multiple, selected: match, revealed}}
      onStudyWord={!loading && (entry || hidden) ? index => choose(index+1-offset) : undefined} />
  </span>
  const studyControls = <div onKeyDown={event => {
    if (event.key !== 'Escape' || !position) return
    event.stopPropagation()
    if (sourcesOpen) {
      setSourcesOpen(false)
      sourceButton.current?.focus({preventScroll:true})
    } else {
      arabic.current?.querySelector<HTMLElement>('.reader-word[aria-pressed=true]')?.focus({preventScroll:true})
      setPosition(0)
    }
  }}>
    <div>
      {!inline && <div className="text-right">{passage}</div>}
      {translation && <div ref={translationBox} className={inline ? styles.translation : undefined}><AyahTranslation size={englishSize}>
        {highlights.map(({start, end, color}, i) =>
          <span key={start}>
            {translation.slice(highlights[i-1]?.end ?? 0, start)}
            <span className={styles.tint} data-tone={color}>{translation.slice(start, end)}</span>
          </span>)}
        {translation.slice(highlights[highlights.length-1]?.end ?? 0)}
      </AyahTranslation></div>}

      {(multiple || nextAyah || match || hidden || loading) && <div className={styles.guide} ref={controls}>
        {entry && english && match && !hidden &&
          <div className={styles.meaning}>
            <div role="status" aria-atomic="true" className={styles.gloss}>
              <bdi dir="rtl" lang="ar" className="font-arabic">{entry.words.slice(match.start-1,match.end).join(' ')}</bdi>
              <div>
                <span>{match.quranCom ?? wordExcerpt(match.tokens, english)}</span>
                <small>
                  <button ref={sourceButton} className={styles.publisher} aria-expanded={sourcesOpen}
                    aria-controls={sourcesOpen ? id+'-sources' : undefined} onClick={() => setSourcesOpen(!sourcesOpen)}>
                    {match.quranCom ? 'Quran.com' : 'Hilali & Khan'}<ChevronDown/>
                  </button>
                  {match.shared && (match.wider && !match.quranCom ? ' · Wider wording' : ' · Shared meaning')}
                </small>
                {contextPhrase && <details key={position} className={styles.context}>
                  <summary>Hilali &amp; Khan context</summary>
                  {english.slice(contextPhrase.enStart-1, contextPhrase.enEnd).join(' ')}{' '}
                  <a href={publisher} target="_blank" rel="noreferrer" aria-label="Read the full Hilali & Khan translation">↗</a>
                </details>}
              </div>
            </div>
            {total > 1 && <div className={styles.wordNav}>
              <button aria-label="Previous word" disabled={!previousWord} onClick={() => previousWord && choose(previousWord, true)}><ChevronLeft/></button>
              <button aria-label="Next word" disabled={!nextWord} onClick={() => nextWord && choose(nextWord, true)}><ChevronRight/></button>
            </div>}
          </div>}
        {sourcesOpen && <div id={id+'-sources'} className={styles.options}>
          {match?.quranCom && <a href={wordSource} target="_blank" rel="noreferrer">Quran.com · Word meanings ↗</a>}
          {from && <button className={styles.connection} onClick={() => navigate(from)}>Continued from {from}</button>}
          {through && <button className={styles.connection} onClick={() => navigate(through)}>Continues in {through} →</button>}
          {entry && <p className={styles.foot}>Study draft · Phrase boundaries don’t mark recitation stops.</p>}
          {english && !alignment && !hidden && phrase && multiple &&
            <div className={styles.excerpt}>
              <small>Phrase translation · Hilali &amp; Khan</small>
              <p>{english.slice(phrase.enStart-1, phrase.enEnd).join(' ')}</p>
            </div>}
          {!hidden && entry && !!notes?.length && <details className={styles.sources}>
            <summary>Al-Saʿdī · Tafsir<ChevronDown/></summary>
            {notes.map(note =>
              <blockquote key={note.range[0]} className={styles.quote}>
                <a href={tafsir} target="_blank" rel="noreferrer">Al-Saʿdī · {surah}:{ayah} ↗</a>
                <p lang="ar" dir="rtl"><bdi className="font-arabic">{entry.words.slice(note.range[0]-1, note.range[1]).join(' ')}</bdi> — «{note.quote}»</p>
              </blockquote>)}
          </details>}
          {study && entry && <div className={styles.sources}>
            <a href={publisher} target="_blank" rel="noreferrer">Hilali &amp; Khan · QuranEnc.com v{study.version} ↗</a>
            <p>{entry.translation}</p>
            {entry.footnotes && <details><summary>Translation notes</summary><p>{entry.footnotes}</p></details>}
            <a href={tafsir} target="_blank" rel="noreferrer">Tafsir al-Saʿdī · Arabic ↗</a>
            {meanings.some(m => m.quranCom) && <p>Words labeled <a href={wordSource} target="_blank" rel="noreferrer">Quran.com ↗</a>
              {' '}use its English word meanings for this ayah. The green highlight shows the surrounding Hilali &amp; Khan wording.</p>}
            <p>Word links and study groups are drafts awaiting review. Groups adapted from the{' '}
              <a href="https://data.mendeley.com/datasets/v7hyhk7krd/1" target="_blank" rel="noreferrer">Quran Semantic Units Dataset v1</a>
              {' '}by Abdelraouf Abdelmonem Hawash, Tamer Medhat, Mahmoud Shams and Nora Mahmoud. Selected, aligned and subdivided under{' '}
              <a href="https://creativecommons.org/licenses/by-nc/3.0/" target="_blank" rel="noreferrer">CC BY-NC 3.0</a>.</p>
          </div>}
        </div>}
        <div className={styles.bar}>
          {loading ? <span role="status" className="sr-only">Loading phrases…</span> :
            <div className={styles.steps}>
              {multiple && <button aria-label={whole ? 'Back to phrases' : 'Previous phrase'}
                disabled={!whole && !step} onClick={() => whole ? toggleWhole() : move(step-1)}>
                <ChevronLeft/>
              </button>}
              {multiple && !whole ? <>
                <span aria-live="polite" aria-atomic="true">
                  Phrase {step+1} of {chunks.length}
                </span>
                <button aria-label={last ? 'Practice whole ayah' : 'Next phrase'}
                  onClick={() => last ? toggleWhole() : move(step+1)}>
                  {last ? <Maximize2/> : <ChevronRight/>}
                </button>
              </> : nextAyah && <button aria-label="Next ayah" onClick={nextAyah}>
                Next ayah<ArrowRight/>
              </button>}
            </div>}
          {hidden && !loading && <button onClick={() => setRevealed(null)}>Show all</button>}
        </div>
        {hidden && !loading && <div className={styles.recall}>
          <span aria-live="polite">{revealed} of {end-start+1} revealed</span>
          <button onClick={() => reveal(revealed+1)}>Reveal next word <ArrowRight/></button>
        </div>}
      </div>}
    </div>
  </div>
  if (!inline) return studyControls
  return <>
    {passage}
    {createPortal(
      <section id={id} className={styles.panel} aria-label={'Memorize '+surah+':'+ayah}
        onClick={e => e.stopPropagation()}>{studyControls}</section>,
      inline.controls
    )}
  </>
}
