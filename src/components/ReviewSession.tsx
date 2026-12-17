'use client'

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Pause, Play, Flag } from 'lucide-react'
import { AyahMarker, PassageHeading } from './PassageText'
import { getSurahName, formatAyahRange } from '@/lib/quran'
import { getAllMemorizationItems, getMistakes, loadFontSettings, loadSelectedReciter, toggleMistake, updateMemorizationItem } from '@/lib/storageService'
import { getReviewPassage } from '@/lib/readerPage'
import { getTodayISODate } from '@/lib/utils'
import { getDueItems, updateInterval, type MemorizationItem } from '@/lib/spacedRepetition'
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
  const next = getDueItems(items).find(entry => entry.id !== id && entry.completedToday !== getTodayISODate())
  return {item, next, verses, mistakes, fontSize: fonts.arabicFontSize || 32, reciterId: resolveReciterId(reciter)}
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

function Passage({item, next, verses, mistakes: initialMistakes, fontSize, reciterId}: Session) {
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
  const manual = useRef(false)
  const marked = !!mistakes[surah+':'+active]
  const playing = track?.ayah === active && !paused
  const position = active - ayahStart
  const last = active === ayahEnd

  // Leave visible lines in place. Only move the passage when the target needs room.
  function locate(ayah: number) {
    const viewport = list.current
    const line = lines.current?.children[ayah - ayahStart]
    if (!viewport || !line) return
    manual.current = false
    const rect = line.getBoundingClientRect()
    const frame = viewport.getBoundingClientRect()
    if (rect.top >= frame.top && rect.bottom <= frame.bottom) {
      viewport.scrollTo({top:viewport.scrollTop, behavior:'instant'})
      return
    }
    const margin = Math.max(0, Math.min(frame.height * 0.2, (frame.height - rect.height) / 2))
    viewport.scrollBy({top:rect.top-frame.top-margin, behavior:
      window.matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(rect.top-frame.top) > frame.height * 1.5
        ? 'instant' : 'smooth'})
  }

  function move(ayah: number) {
    if (ayah < ayahStart || ayah > ayahEnd) return
    setActive(ayah)
    setRevealed(undefined)
    if (track && track.ayah !== ayah) setTrack(null)
    locate(ayah)
  }

  function follow(verse: Verse) {
    setActive(verse.ayah)
    setRevealed(undefined)
    setTrack(verse)
    setPaused(false)
  }

  useLayoutEffect(() => {
    if (track) locate(track.ayah)
  }, [track, ayahStart])

  function followScroll() {
    const viewport = list.current
    if (!manual.current || !viewport) return
    const {scrollTop, scrollHeight, clientHeight} = viewport
    const y = viewport.getBoundingClientRect().top + clientHeight * 0.3
    const index = Array.from(lines.current?.children ?? []).findIndex(line => line.getBoundingClientRect().bottom > y)
    const ayah = scrollTop <= 1 ? ayahStart : scrollTop + clientHeight >= scrollHeight-1 ? ayahEnd : ayahStart + index
    if (index >= 0 && active !== ayah) {
      setActive(ayah)
      setRevealed(undefined)
    }
  }

  useEffect(() => {
    if (rating || completed || track) return
    function keyboard(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLSelectElement) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const target = active + (e.key === 'ArrowLeft' ? -1 : 1)
        move(target)
        if (list.current?.contains(document.activeElement)) {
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
    <h1 className="font-semibold text-2xl">Review complete</h1>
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
        <button className={styles.tool} aria-label={playing ? 'Pause' : 'Listen'} title={playing ? 'Pause' : 'Listen'}
          onClick={() => track?.ayah === active ? setPaused(!paused) : follow({surah, ayah:active})}>
          {playing ? <Pause size={18}/> : <Play size={18}/>}<span>{playing ? 'Pause' : 'Listen'}</span>
        </button>
        <button className={styles.tool} aria-pressed={hidden} aria-label={hidden ? 'Show text' : 'Hide text'}
          title={hidden ? 'Show text' : 'Hide text'} onClick={() => {setHidden(!hidden); setRevealed(undefined)}}>
          {hidden ? <Eye size={18}/> : <EyeOff size={18}/>}<span>{hidden ? 'Show text' : 'Hide text'}</span>
        </button>
        <Link className={styles.tool} href={`/quran?ayah=${surah}:${active}-${ayahEnd}`} title="Open in Quran" aria-label="Open in Quran">
          <BookOpen size={18}/><span>Reader</span>
        </Link>
        <Button size="lg" className="ml-1 sm:ml-4 px-3" onClick={finish}>Finish</Button>
      </div>
      <AudioPlayer track={track} bounds={item} reciterId={reciterId} paused={paused} setPaused={setPaused}
        onChange={follow} onStop={() => setTrack(null)} onLocate={verse => {setActive(verse.ayah); locate(verse.ayah)}}/>
    </div>

    <div ref={list} className={styles.sheet} aria-label="Passage" role="region"
      onWheel={() => {manual.current = true}} onPointerDown={() => {manual.current = true}}
      onKeyDown={() => {manual.current = true}} onScroll={followScroll}>
      <PassageHeading surah={surah}/>
      <div ref={lines} dir="rtl" lang="ar" className={passage.text} style={{fontSize}}>
        {verses.map(({ayah,text}) => {
          const covered = hidden && revealed !== ayah
          function select() {
            manual.current = false
            if (track && track.ayah !== ayah) setTrack(null)
            setActive(ayah)
            if (hidden) setRevealed(covered ? ayah : undefined)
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
      </div>
    </div>

    <div className={styles.footer}>
      {markError && <p role="alert" className="text-sm text-destructive text-center">Couldn’t update the mistake. Try again.</p>}
      {hidden && <p className="text-xs text-center text-muted-foreground py-2">Tap an ayah to reveal it</p>}
      <div className={styles.progress}>
        <div className="h-full bg-primary motion-safe:transition-[width]" style={{width:(position+1)/verses.length*100+'%'}}/>
      </div>
      <div className={styles.controls}>
        <Button variant="ghost" size="xl" className="justify-self-start text-muted-foreground px-2" disabled={position === 0}
          aria-label="Previous ayah" onClick={() => move(active-1)}>
          <ChevronLeft/><span className={styles.previous}>Previous</span><span className={styles.shortPrevious}>Prev</span>
        </Button>
        <div className="flex items-center gap-1 sm:gap-2">
          <label className="relative text-center rounded-lg px-2 py-1 hover:bg-muted focus-within:ring-2 focus-within:ring-primary">
            <span className="flex items-center justify-center gap-1 text-sm font-semibold tabular-nums">Ayah {active}<ChevronDown size={14}/></span>
            <span className="block text-xs text-muted-foreground tabular-nums" aria-live="polite">{position+1} of {verses.length}</span>
            <select className="absolute inset-0 opacity-0 w-full cursor-pointer" aria-label="Jump to ayah" value={active} onChange={e => move(Number(e.target.value))}>
              {verses.map(v => <option key={v.ayah} value={v.ayah}>Ayah {v.ayah}</option>)}
            </select>
          </label>
          <span className="h-5 border-l"/>
          <button className={styles.tool} aria-pressed={marked} title={marked ? 'Remove mistake' : 'Mark mistake'}
            aria-label={(marked ? 'Remove mistake at ayah ' : 'Mark mistake at ayah ')+active} disabled={marking} onClick={mark}>
            <Flag size={17} className={marked ? 'text-warning' : ''} fill={marked ? 'currentColor' : 'none'}/><span>{marked ? 'Marked' : 'Mistake'}</span>
          </button>
        </div>
        <Button size="xl" variant="secondary" className="justify-self-end px-3 sm:px-5" onClick={() => last ? finish() : move(active+1)} aria-label={last ? 'Finish review' : 'Next ayah'}>
          {last ? <>Finish<Check/></> : <>Next<ChevronRight/></>}
        </Button>
      </div>
    </div>
    {rating && <ReviewRatingDialog item={item} onClose={() => setRating(false)} onSubmit={async rating => {
      const updated = updateInterval(item, rating)
      await updateMemorizationItem(updated)
      setCompleted(updated)
    }}/>}
  </main>
}
