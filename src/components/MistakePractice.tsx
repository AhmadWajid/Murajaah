'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, BookOpen, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Pause, Play, TextQuote } from 'lucide-react'
import { practiceQueue, practiceVisibility, type PracticeMode } from '@/lib/mistakePractice'
import { mistakesInVerseOrder, type MistakeData } from '@/lib/mistakes'
import { getSurahName } from '@/lib/quran'
import { getReviewPassage } from '@/lib/readerPage'
import { resolveReciterId } from '@/lib/recitations'
import { getMistakesInVerseOrder, loadFontSettings, loadSelectedReciter } from '@/lib/storageService'
import AudioPlayer from './AudioPlayer'
import MistakeButton, { type MistakeSaved } from './MistakeButton'
import LoadingPlaceholder from './LoadingPlaceholder'
import { AyahMarker, PassageHeading } from './PassageText'
import { TajweedAyahText } from './TajweedAyahText'
import { Button } from './ui/button'
import styles from './ReviewSession.module.css'

const modes = [
  ['marks', 'Hide mistakes'],
  ['ayah', 'Hide ayah'],
  ['read', 'Read'],
] as const

async function loadPractice() {
  const [ordered, fonts, reciter] = await Promise.all([
    getMistakesInVerseOrder(), loadFontSettings(), loadSelectedReciter(),
  ])
  return { ordered, fontSize: fonts.arabicFontSize || 32, reciterId: resolveReciterId(reciter) }
}

function passage({surah, ayah}: MistakeData) {
  return getReviewPassage(surah, Math.max(1, ayah - 1), ayah)
}

const reference = ({surah, ayah}: MistakeData) => surah + ':' + ayah

type Session = Awaited<ReturnType<typeof loadPractice>>

export default function MistakePractice({start, scope, pick}: {start: string; scope: number; pick: string | null}) {
  const [data, setData] = useState<Session | null>()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let stale = false
    loadPractice().then(result => { if (!stale) setData(result) })
      .catch(() => { if (!stale) setData(null) })
    return () => { stale = true }
  }, [retry])

  if (data === undefined) return <main className={styles.surface}><LoadingPlaceholder view="review"/></main>
  const {marks, index} = practiceQueue(data?.ordered ?? [], start, scope, pick)
  if (!data || !marks.length) return <main className="min-h-dvh grid place-content-center justify-items-center gap-4">
    <p role="status">{data ? 'No marked ayahs to practice here.' : 'Couldn’t load your mistakes.'}</p>
    {!data && <Button onClick={() => {setData(undefined); setRetry(n => n+1)}}>Try again</Button>}
    <Link className="text-primary underline" href="/?section=mistakes" replace>Back to mistakes</Link>
  </main>
  const onSaved: MistakeSaved = (_, updated) => {
    setData({ ...data, ordered: mistakesInVerseOrder(updated) })
  }
  return <Practice onSaved={onSaved} marks={marks} index={index} fontSize={data.fontSize} reciterId={data.reciterId}/>
}

function Practice({marks, index, fontSize, reciterId, onSaved}: {
  marks: MistakeData[]; index: number; onSaved: MistakeSaved; fontSize: number; reciterId: string
}) {
  const [mode, setMode] = useState<PracticeMode>('marks')
  const [context, setContext] = useState<boolean>()
  const [revealed, setRevealed] = useState(false)
  const mark = marks[index]
  const ref = reference(mark)
  const count = marks.length
  const previous = (index + count - 1) % count
  const next = (index + 1) % count

  // Keep one history entry for the session, including when returning from Reader.
  function jump(to: number) {
    if (to === index) return
    setRevealed(false)
    const url = new URL(window.location.href)
    url.searchParams.set('mistakes', reference(marks[to]))
    window.history.replaceState(null, '', url)
  }

  return <main className={'reading-surface ' + styles.surface}>
    <div className="shrink-0 border-b">
      <div className={styles.toolbar + ' justify-between'}>
        <Link href="/?section=mistakes" replace className={styles.tool} aria-label="Back to mistakes" title="Back to mistakes">
          <ArrowLeft size={19}/><span>Mistakes</span>
        </Link>
        <div className={styles.layout} role="group" aria-label="Practice mode">
          {modes.map(([id, label]) => <button key={id} aria-pressed={mode === id}
            onClick={() => {setRevealed(false); setMode(id)}}>{label}</button>)}
        </div>
        <Link href={'/quran?ayah=' + ref} className={styles.tool} aria-label="Open in Quran" title="Open in Quran">
          <BookOpen size={18}/><span>Reader</span>
        </Link>
      </div>
    </div>

    <PracticeAyah key={ref} mark={mark} mode={mode} context={context} setContext={setContext}
      onSaved={(key, updated) => {setRevealed(false); onSaved(key, updated)}}
      revealed={revealed} onReveal={() => setRevealed(value => !value)}
      fontSize={fontSize} reciterId={reciterId} before={marks[previous]} after={marks[next]}
      step={direction => jump(direction === 1 ? next : previous)}/>

    <div className={styles.footer}>
      <div className={styles.progress}>
        <div className="h-full bg-primary motion-safe:transition-[width]" style={{width:(index+1)/count*100+'%'}}/>
      </div>
      <div className={styles.controls}>
        {count === 1 ? <Button asChild size="xl"><Link replace href="/?section=mistakes">Done</Link></Button> : <>
          <Button variant="outline" size="xl" onClick={() => jump(previous)} aria-label="Previous mistake">
            <ChevronLeft/><span className={styles.previous}>Previous mistake</span><span className={styles.shortPrevious}>Prev</span>
          </Button>
          <label className="relative text-center rounded-lg py-1 hover:bg-muted focus-within:ring-2 focus-within:ring-primary">
            <span className="flex items-center justify-center gap-1 text-sm font-semibold tabular-nums">{ref}<ChevronDown size={14}/></span>
            <span className="block text-xs text-muted-foreground tabular-nums" aria-live="polite">{index+1} of {count}</span>
            <select aria-label="Jump to mistake" className="absolute inset-0 w-full opacity-0 cursor-pointer"
              value={index} onChange={event => jump(Number(event.target.value))}>
              {marks.map((m,i) => <option key={reference(m)} value={i}>{getSurahName(m.surah)} · {reference(m)}</option>)}
            </select>
          </label>
          <Button size="xl" onClick={() => jump(next)} aria-label="Next mistake"><span>Next<span className={styles.previous}> mistake</span></span><ChevronRight/></Button>
        </>}
      </div>
    </div>
  </main>
}

// Remount on every jump so individual hints and audio never carry over.
function PracticeAyah({mark, onSaved, mode, context, setContext, revealed, onReveal, fontSize, reciterId, before, after, step}: {
  mark: MistakeData; onSaved: MistakeSaved; mode: PracticeMode; context?: boolean; setContext: (show: boolean) => void
  revealed: boolean; onReveal: () => void
  fontSize: number; reciterId: string; before: MistakeData; after: MistakeData; step: (direction: -1 | 1) => void
}) {
  const {surah, ayah, wordPositions} = mark
  const [lines, setLines] = useState<Awaited<ReturnType<typeof passage>> | null>()
  const [retry, setRetry] = useState(0)
  const [listening, setListening] = useState(false)
  const [paused, setPaused] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLDivElement>(null)
  const target = useRef<HTMLDivElement>(null)
  const swipe = useRef<{x: number; y: number} | null>(null)
  const verse = lines?.at(-1)
  const cue = lines?.at(-2)
  const showCue = ayah > 1 && (context ?? (mode === 'ayah' || (mode === 'marks' && !wordPositions)))

  useEffect(() => {
    let stale = false
    passage(mark).then(result => {
      if (stale) return
      setLines(result)
      // The passage cache shares requests and evicts failed loads for retry.
      for (const neighbor of [after, before]) void passage(neighbor).catch(() => {})
    }).catch(() => { if (!stale) setLines(null) })
    return () => { stale = true }
  }, [mark, before, after, retry])

  function locate() {
    const viewport = sheet.current
    const current = target.current
    if (!viewport || !current) return
    // Measure the header in its original position, before it sticks.
    viewport.scrollTop = 0
    const frame = viewport.getBoundingClientRect()
    const rect = current.getBoundingClientRect()
    const headerHeight = heading.current?.offsetHeight ?? 0
    const available = frame.height - headerHeight
    // Keep the whole ayah in view when possible. On long ayahs, land
    // near the first missed word with room for the words that follow it.
    let offset = rect.bottom - frame.bottom + 20
    if (rect.height + 20 > available) {
      const first = current.querySelector('[data-mistake]')
      offset = showCue || mode === 'ayah' || !first
        ? rect.top - frame.top - headerHeight - available * (showCue ? .4 : 0)
        : first.getBoundingClientRect().top - frame.top - headerHeight - available * .45
    }
    // Avoid stopping halfway through the surah heading.
    const top = Math.max(0, offset)
    const referenceTop = heading.current ? heading.current.getBoundingClientRect().top - frame.top : 0
    viewport.scrollTop = top > referenceTop / 2 ? Math.max(top, referenceTop - 12) : top
  }
  useLayoutEffect(locate, [lines, showCue, mode, listening, mark])

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        document.querySelector('[role="dialog"]') ||
        (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], [role="slider"]'))) return
      if (event.key.toLowerCase() === 'n' && mode !== 'read') {
        event.preventDefault()
        onReveal()
      } else if (!listening && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        step(event.key === 'ArrowRight' ? 1 : -1)
      }
    }
    document.addEventListener('keydown', keyboard)
    return () => document.removeEventListener('keydown', keyboard)
  })

  return <>
    <div className={styles.sheet + ' ' + styles.practiceSheet} ref={sheet} role="region" aria-label="Mistake practice"
      onTouchStart={event => {
        if (!event.currentTarget.contains(event.target as Node)) return
        const touch = event.touches[0]
        swipe.current = event.touches.length === 1 ? {x:touch.clientX,y:touch.clientY} : null
      }}
      onTouchCancel={() => {swipe.current = null}}
      onTouchEnd={event => {
        const start = swipe.current
        swipe.current = null
        if (!start || window.getSelection()?.type === 'Range') return
        const point = event.changedTouches[0]
        const dx = point.clientX - start.x
        if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(point.clientY - start.y)) step(dx < 0 ? 1 : -1)
      }}>
      <PassageHeading surah={surah}/>
      <div ref={heading} className="sticky top-0 z-10 bg-card flex items-center gap-2 justify-center text-sm mb-2 py-1 min-h-13">
        <h1 className="font-semibold" aria-live="polite">{getSurahName(surah)} {reference(mark)}</h1>
        {verse && <MistakeButton variant="practice" surah={surah} ayah={ayah} words={verse.words}
          mistake={mark} onOpen={() => { if (listening) setPaused(true) }} onSaved={onSaved}/>}
      </div>
      <div className={styles.focus}>
        {showCue && cue && <div className={styles.cue} aria-label="Previous ayah" dir="rtl" lang="ar">
          <TajweedAyahText ayahText={cue.text} words={cue.words} surahNumber={surah} ayahNumber={cue.ayah}
            arabicFontSize={Math.max(18, Math.round(fontSize * .8))} disableTajweedColors
            endMarker={<AyahMarker ayah={cue.ayah} marked={false}/>}/>
        </div>}
        {verse ? <div ref={target} className={styles.verse} dir="rtl" lang="ar" style={{fontSize}}>
          <TajweedAyahText key={mode} ayahText={verse.text} words={verse.words} surahNumber={surah} ayahNumber={ayah}
            arabicFontSize={fontSize} mistake={mark} {...practiceVisibility(mode, revealed)}
            endMarker={<AyahMarker ayah={ayah} marked/>}/>
        </div> : lines === null ? <>
          <p role="alert" className="mb-3">Couldn’t load this ayah.</p>
          <Button variant="outline" onClick={() => {setLines(undefined); setRetry(n => n+1)}}>Try again</Button>
        </> : <p role="status" className="text-sm text-muted-foreground">Loading ayah…</p>}
      </div>
    </div>
    <AudioPlayer track={listening ? {surah, ayah} : null} reciterId={reciterId} bounds={{ayahStart:ayah, ayahEnd:ayah}}
      paused={paused} setPaused={setPaused} onStop={() => setListening(false)} onChange={() => step(1)} onLocate={locate}/>
    <div className={styles.actions}>
      {ayah > 1 && <button aria-pressed={showCue} title={showCue ? "Hide previous ayah" : "Show previous ayah"} onClick={() => setContext(!showCue)}>
        <TextQuote size={17}/>Context
      </button>}
      <button onClick={() => {setListening(true); setPaused(listening && !paused)}}>
        {listening && !paused ? <><Pause size={17}/>Pause</> : <><Play size={17}/>Listen</>}
      </button>
      {mode !== 'read' && <button aria-pressed={revealed} disabled={!verse} onClick={onReveal}>
        {revealed ? <><EyeOff size={17}/>Hide again</> : <><Eye size={17}/>Reveal</>}
      </button>}
    </div>
  </>
}
