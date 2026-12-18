'use client'

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Pause, Play, Flag, AlignRight, GalleryHorizontal } from 'lucide-react'
import { AyahMarker, PassageHeading } from './PassageText'
import { getSurahName, formatAyahRange } from '@/lib/quran'
import { getAllMemorizationItems, getMistakes, loadFontSettings, loadSelectedReciter, toggleMistake, updateMemorizationItem } from '@/lib/storageService'
import { getReviewPassage } from '@/lib/readerPage'
import { getTodayISODate } from '@/lib/utils'
import { getDueItems, type MemorizationItem } from '@/lib/spacedRepetition'
import { resolveReciterId } from '@/lib/recitations'
import type { Verse } from '@/lib/recitationControls'
import styles from './ReviewSession.module.css'
import passage from './PassageText.module.css'
import LoadingPlaceholder from './LoadingPlaceholder'
import AudioPlayer from './AudioPlayer'
import ReviewRatingDialog from './ReviewRatingDialog'
import { Button } from './ui/button'

async function loadSession(id: string) {
  const [review, mistakes, fonts, reciter] = await Promise.all([
    getAllMemorizationItems().then(async items => {
      const item = items.find(entry => entry.id === id)
      if (!item) return null
      return {items, item, verses: await getReviewPassage(item.surah, item.ayahStart, item.ayahEnd)}
    }),
    getMistakes(), loadFontSettings(), loadSelectedReciter(),
  ])
  if (!review) return null
  const {items, item, verses} = review
  const next = getDueItems(items).sort((a,b) => a.nextReview.localeCompare(b.nextReview)).find(entry => entry.id !== id && entry.completedToday !== getTodayISODate())
  return {item, items, next, verses, mistakes, fontSize: fonts.arabicFontSize || 32, reciterId: resolveReciterId(reciter)}
}

type Session = NonNullable<Awaited<ReturnType<typeof loadSession>>>

export default function ReviewSession({id}: {id: string}) {
  const [data, setData] = useState<Session | null>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let stale = false
    loadSession(id).then(result => { if (!stale) setData(result) })
      .catch(() => { if (!stale) setFailed(true) })
    return () => { stale = true }
  }, [id, retry])

  if (data) return <Passage {...data}/>
  if (!failed && data === undefined) return <main className={styles.surface}>
    <div className="shrink-0 border-b"><div className={styles.toolbar}>
      <Link href="/" replace className={styles.tool} aria-label="Back to reviews"><ArrowLeft size={19}/><span>Reviews</span></Link>
    </div></div>
    <LoadingPlaceholder view="review"/>
  </main>
  return <main className="min-h-dvh grid place-content-center justify-items-center gap-4">
    <p role="status">{failed ? 'Couldn’t load this passage.' : 'Review not found.'}</p>
    {failed && <Button onClick={() => {setFailed(false); setRetry(n => n+1)}}>Try again</Button>}
    <Link href="/" className="text-primary underline">Back to reviews</Link>
  </main>
}

function Passage({item, items, next, verses, mistakes: initialMistakes, fontSize, reciterId}: Session) {
  const { surah, ayahStart, ayahEnd } = item
  const [active, setActive] = useState(ayahStart)
  const [hidden, setHidden] = useState(false)
  const [revealed, setRevealed] = useState<number>()
  const [mistakes, setMistakes] = useState(initialMistakes)
  const [marking, setMarking] = useState(false)
  const [markError, setMarkError] = useState(false)
  const [rating, setRating] = useState(false)
  const [completed, setCompleted] = useState<MemorizationItem>()
  const [track, setTrack] = useState<Verse | null>(null)
  const [paused, setPaused] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const lines = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(() => verses.length > 1 && localStorage.getItem('review-layout') === 'full')
  function changeLayout(showFull: boolean) {
    setFull(showFull)
    localStorage.setItem('review-layout', showFull ? 'full' : 'single')
  }
  const swipe = useRef<{x: number; y: number} | null>(null)
  const marked = !!mistakes[surah+':'+active]
  const position = active - ayahStart
  const last = active === ayahEnd

  function locate() {
    const viewport = list.current
    if (!viewport) return
    if (!full) {
      viewport.scrollTop = 0
      return
    }
    const line = lines.current?.children[position]
    if (!line) return
    const rect = line.getBoundingClientRect()
    const frame = viewport.getBoundingClientRect()
    if (rect.top >= frame.top && rect.bottom <= frame.bottom) return
    const margin = Math.max(0, Math.min(24, (frame.height - rect.height) / 2))
    const distance = rect.height > frame.height || rect.top < frame.top
      ? rect.top - frame.top - margin : rect.bottom - frame.bottom + margin
    viewport.scrollBy({top:distance, behavior:
      window.matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(distance) > frame.height
        ? 'instant' : 'smooth'})
  }

  // The selection only changes on explicit navigation or recitation, never while scrolling.
  useLayoutEffect(locate, [full, position])

  function move(ayah: number) {
    if (ayah < ayahStart || ayah > ayahEnd) return
    setActive(ayah)
    setRevealed(undefined)
    if (track && track.ayah !== ayah) setTrack(null)
  }

  function follow(verse: Verse) {
    if (verse.ayah !== active) setRevealed(undefined)
    setActive(verse.ayah)
    setTrack(verse)
    setPaused(false)
  }

  useEffect(() => {
    if (rating || completed || track) return
    function keyboard(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLSelectElement) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const target = active + (e.key === 'ArrowLeft' ? -1 : 1)
        move(target)
        if (full && list.current?.contains(document.activeElement)) {
          const line = lines.current?.children[target-ayahStart]
          if (line instanceof HTMLElement) line.focus({preventScroll:true})
        }
      }
    }
    document.addEventListener('keydown', keyboard)
    return () => document.removeEventListener('keydown', keyboard)
  })

  async function mark() {
    setMarking(true)
    setMarkError(false)
    try { setMistakes(await toggleMistake(surah, active)) }
    catch { setMarkError(true) }
    finally { setMarking(false) }
  }

  function finish() {
    setTrack(null)
    setRating(true)
  }

  if (completed) return <main className="min-h-dvh grid place-content-center justify-items-center text-center gap-4 p-5">
    <span className="rounded-full bg-secondary text-primary size-14 grid place-items-center"><Check size={26}/></span>
    <h1 className="font-semibold text-2xl">{item.nextReview > getTodayISODate() ? 'Practice complete' : 'Review complete'}</h1>
    <p className="text-muted-foreground">{formatAyahRange(surah, ayahStart, ayahEnd)} · Next review {new Date(completed.nextReview+'T12:00:00').toLocaleDateString(undefined, {month:'short', day:'numeric'})}</p>
    {next && <Button asChild size="xl" className="mt-3"><Link href={'/quran?review='+encodeURIComponent(next.id)} replace>
      Next · {formatAyahRange(next.surah, next.ayahStart, next.ayahEnd)}<ChevronRight/>
    </Link></Button>}
    <Button asChild size="xl" variant={next ? 'ghost' : 'default'}><Link href="/" replace>Back to reviews</Link></Button>
  </main>

  return <main className={'reading-surface '+styles.surface}>
    <div className="shrink-0 border-b">
      <div className={styles.toolbar}>
        <Link href="/" replace className={styles.tool} aria-label="Back to reviews" title="Back to reviews">
          <ArrowLeft size={19}/><span>Reviews</span>
        </Link>
        <div className={styles.reference}>
          <h1 className="truncate text-sm sm:text-base font-semibold">{getSurahName(surah)}</h1>
          <p className="text-xs text-muted-foreground">{ayahStart === ayahEnd ? 'Ayah '+ayahStart : `Ayahs ${ayahStart}–${ayahEnd}`}</p>
        </div>
        {verses.length > 1 && <div role="group" aria-label="Review layout" className={styles.layout}>
          <button aria-pressed={!full} onClick={() => changeLayout(false)}><GalleryHorizontal size={16}/>One ayah</button>
          <button aria-pressed={full} onClick={() => changeLayout(true)}><AlignRight size={16}/>Full passage</button>
        </div>}
        <Link className={styles.tool} href={`/quran?ayah=${surah}:${active}-${ayahEnd}`} title="Open in Quran" aria-label="Open in Quran">
          <BookOpen size={18}/><span>Reader</span>
        </Link>
      </div>
    </div>

    <div ref={list} className={styles.sheet} aria-label="Passage" role="region" data-full={full}
      onTouchStart={event => {
        const point = event.touches[0]
        swipe.current = !full && event.touches.length === 1 ? {x:point.clientX, y:point.clientY} : null
      }}
      onTouchCancel={() => {swipe.current = null}}
      onTouchEnd={event => {
        const start = swipe.current
        swipe.current = null
        if (!start || window.getSelection()?.type === 'Range') return
        const point = event.changedTouches[0]
        const dx = point.clientX - start.x
        if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(point.clientY - start.y)) move(active + (dx < 0 ? 1 : -1))
      }}>
      <PassageHeading surah={surah}/>
      {full ? <div ref={lines} dir="rtl" lang="ar" className={passage.text} style={{fontSize}}>
        {verses.map(({ayah,text}) => {
          const covered = hidden && revealed !== ayah
          function select() {
            move(ayah)
            if (hidden && covered) setRevealed(ayah)
          }
          return <Fragment key={ayah}>
            <span role="button" tabIndex={ayah === active ? 0 : -1} aria-current={active === ayah ? 'step' : undefined}
              aria-label={covered ? 'Reveal ayah '+ayah : undefined} data-covered={covered}
              className={passage.ayah} onClick={select} onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select() }
              }}>
              <span className={'font-arabic '+passage.words} aria-hidden={covered}>{text}</span>{'\u2060'}
              <AyahMarker ayah={ayah} marked={!!mistakes[surah+':'+ayah]}/>
            </span>{' '}
          </Fragment>
        })}
      </div> : <div className={styles.focus} aria-live="polite" aria-atomic="true">
        {hidden && revealed !== active ?
          <button className={styles.reveal} onClick={() => setRevealed(active)}>
            <Eye size={20}/> Reveal ayah {active}
          </button> :
          <p key={active} className={styles.verse} lang="ar" dir="rtl" style={{fontSize}}>
            <span className="font-arabic">{verses[position].text}</span>{'\u2060'}
            <AyahMarker ayah={active} marked={marked}/>
          </p>}
      </div>}
      {full && !last && <div className="flex justify-center pb-8">
        <Button variant="outline" size="xl" onClick={finish}><Check/>Finish review</Button>
      </div>}
    </div>

    <AudioPlayer track={track} bounds={item} reciterId={reciterId} paused={paused} setPaused={setPaused}
      onChange={follow} onStop={() => setTrack(null)} onLocate={locate}/>
    <div className={styles.footer}>
      {markError && <p role="alert" className="text-sm text-destructive text-center">Couldn’t update the mistake. Try again.</p>}
      {full && hidden && <p className="text-xs text-center text-muted-foreground">Tap an ayah to reveal it</p>}
      <div className={styles.actions}>
        <button onClick={() => track ? setPaused(!paused) : follow({surah, ayah:active})}>
          {track && !paused ? <><Pause size={17}/>Pause</> : <><Play size={17}/>Listen</>}
        </button>
        <button aria-pressed={hidden} onClick={() => {setHidden(!hidden); setRevealed(undefined)}}>
          {hidden ? <><Eye size={17}/>End recall</> : <><EyeOff size={17}/>Hide text</>}
        </button>
        <button aria-pressed={marked} data-marked={marked}
          aria-label={(marked ? 'Remove mistake at ayah ' : 'Mark mistake at ayah ')+active} disabled={marking} onClick={mark}>
          <Flag size={17} fill={marked ? 'currentColor' : 'none'}/>{marked ? 'Marked' : 'Mistake'}
        </button>
      </div>
      <div className={styles.progress}>
        <div className="h-full bg-primary motion-safe:transition-[width]" style={{width:(position+1)/verses.length*100+'%'}}/>
      </div>
      <div className={styles.controls}>
        {verses.length > 1 && <Button variant="outline" size="xl" disabled={position === 0}
          aria-label="Previous ayah" onClick={() => move(active-1)}>
          <ChevronLeft/><span className={styles.previous}>Previous</span><span className={styles.shortPrevious}>Prev</span>
        </Button>}
        {verses.length > 1 && <label className="relative text-center rounded-lg px-2 py-1 hover:bg-muted focus-within:ring-2 focus-within:ring-primary">
          <span className="flex items-center justify-center gap-1 text-sm font-semibold tabular-nums">Ayah {active}<ChevronDown size={14}/></span>
          <span className="block text-xs text-muted-foreground tabular-nums" aria-live="polite">{position+1} of {verses.length}</span>
          <select className="absolute inset-0 opacity-0 w-full cursor-pointer" aria-label="Jump to ayah" value={active} onChange={e => move(Number(e.target.value))}>
            {verses.map(v => <option key={v.ayah} value={v.ayah}>Ayah {v.ayah}</option>)}
          </select>
        </label>}
        <Button size="xl" onClick={() => last ? finish() : move(active+1)} aria-label={last ? 'Finish review' : 'Next ayah'}>
          {last ? <>Finish<Check/></> : <>Next<ChevronRight/></>}
        </Button>
      </div>
    </div>
    {rating && <ReviewRatingDialog item={item} items={items} onClose={() => setRating(false)} onSubmit={async updated => {
      await updateMemorizationItem(updated)
      setCompleted(updated)
    }}/>}
  </main>
}
