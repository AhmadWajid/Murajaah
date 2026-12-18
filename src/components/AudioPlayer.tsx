'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as Slider from '@radix-ui/react-slider'
import { Check, Pause, Play, Repeat, RotateCcw, SkipBack, SkipForward, X } from 'lucide-react'
import { getAyahAudioPlan, getReciterById, type AudioPlan } from '@/lib/recitations'
import { getSurahName } from '@/lib/quran'
import { adjacentVerse, moveBoundary, speeds, timeLabel, type Section, type Verse } from '@/lib/recitationControls'
import { saveAudioSettings, loadAudioSettings } from '@/lib/storageService'

interface PlayerProps {
  bounds?: {ayahStart: number; ayahEnd: number}
  track: Verse | null
  reciterId: string
  paused: boolean
  setPaused: (value: boolean) => void
  onChange: (verse: Verse) => void
  onLocate: (verse: Verse) => void
  onStop: () => void
}

type Settings = {speed: number; repeat: boolean}
type Panel = 'speed' | 'repeat' | 'section'

export default function AudioPlayer(props: PlayerProps) {
  const [settings, setSettings] = useState<Settings>({speed:1, repeat:false})
  const edited = useRef(false)
  useEffect(() => {
    let cancelled = false
    loadAudioSettings().then(saved => {
      if (!cancelled && !edited.current) setSettings({
        speed:speeds.includes(saved.playbackSpeed) ? saved.playbackSpeed : 1,
        repeat:saved.loopMode === 'custom',
      })
    }).catch(() => {})
    return () => {cancelled = true}
  }, [])

  function update(changes: Partial<Settings>) {
    edited.current = true
    const next = {...settings,...changes}
    setSettings(next)
    // Times are specific to this recording. Only carry whole-ayah repeat and speed across tracks.
    void saveAudioSettings({loopMode:next.repeat ? 'custom' : 'none', playbackSpeed:next.speed})
  }

  const {track,reciterId} = props
  if (!track) return null
  return <TrackPlayer key={reciterId+'-'+track.surah+'-'+track.ayah} {...props} track={track}
    {...settings} update={update}/>
}

function TrackPlayer({track, bounds, reciterId, paused, setPaused, onStop, onChange, onLocate, speed, repeat, update}:
  PlayerProps & Settings & {track: Verse; update: (changes:Partial<Settings>) => void}) {
  const root = useRef<HTMLElement>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const advanced = useRef(false)
  const [panel, setPanel] = useState<Panel>()
  const [plan, setPlan] = useState<AudioPlan>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [section, setSection] = useState<Section>()
  const [startMarked, setStartMarked] = useState(false)
  const [endMarked, setEndMarked] = useState(false)
  const offset = plan?.segmentStart ?? 0
  const range = section ?? {start:0, end:duration}
  const previous = track.ayah === bounds?.ayahStart ? null : adjacentVerse(track,-1)
  const next = track.ayah === bounds?.ayahEnd ? null : adjacentVerse(track,1)
  const name = getSurahName(track.surah)
  const ref = track.surah+':'+track.ayah
  const reciter = getReciterById(reciterId)

  // Keep sticky practice and selection controls above the player at every width.
  useLayoutEffect(() => {
    const bar = root.current!
    const surface = bar.closest<HTMLElement>('.reading-surface[data-layout]')
    if (!surface) return
    const measure = () => surface.style.setProperty('--player-height', bar.offsetHeight+'px')
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    return () => {
      observer.disconnect()
      surface.style.removeProperty('--player-height')
    }
  }, [])

  useEffect(() => {
    let stale = false
    const element = audio.current!
    getAyahAudioPlan(reciterId,track.surah,track.ayah).then(result => {
      if (!stale) setPlan(result)
    }).catch(() => {
      if (!stale) {setError(true); setPaused(true)}
    })
    return () => {
      stale = true
      element.pause()
      element.removeAttribute('src')
      element.load()
    }
  }, [reciterId, track.surah, track.ayah, attempt, setPaused])

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = speed
  }, [speed, plan])

  useEffect(() => {
    const element = audio.current
    if (!element || !plan || error) return
    if (paused) {element.pause(); return}
    // Full-surah tracks must be positioned before the first sound.
    if (plan.mode === 'surah' && !duration) return
    let stale = false
    element.play().catch(reason => {
      if (stale) return
      setPaused(true)
      if (reason.name !== 'NotAllowedError' && reason.name !== 'AbortError') setError(true)
    })
    return () => {stale = true}
  }, [plan, paused, error, duration, setPaused])

  function seek(seconds: number) {
    const element = audio.current
    if (!element || !duration) return
    const target = Math.min(range.end, Math.max(range.start, seconds))
    element.currentTime = offset + target
    setTime(target)
  }

  function boundary() {
    const element = audio.current
    if (!element || paused || advanced.current || error) return
    if (repeat) {
      seek(range.start)
      if (element.paused) element.play().catch(() => {if (audio.current === element) setPaused(true)})
    } else {
      advanced.current = true
      element.pause()
      if (next) onChange(next)
      else onStop()
    }
  }

  function changeRange(value: Section) {
    setSection(value)
    if (time < value.start || time >= value.end) {
      const element = audio.current
      if (element) element.currentTime = offset + value.start
      setTime(value.start)
    }
  }

  function resetRange() {
    setSection(undefined)
    setStartMarked(false)
    setEndMarked(false)
  }

  function mark(edge: keyof Section) {
    if (!duration) return
    if (!repeat) update({repeat:true})
    changeRange(moveBoundary(range, edge, (audio.current?.currentTime ?? offset) - offset, duration))
    if (edge === 'start') setStartMarked(true)
    else setEndMarked(true)
  }

  function togglePlayback() {
    if (error) {
      setPlan(undefined)
      setDuration(0)
      setTime(0)
      resetRange()
      setError(false)
      setAttempt(v => v+1)
      setPaused(false)
      return
    }
    if (paused && time >= range.end) seek(range.start)
    setPaused(!paused)
  }

  const [returnTo, setReturnTo] = useState<'speed' | 'repeat'>()

  function openPanel(value: Panel) {
    setReturnTo(undefined)
    setPanel(current => value !== 'section' && current === value ? undefined : value)
  }

  function closePanel() {
    setReturnTo(panel === 'speed' ? 'speed' : 'repeat')
    setPanel(undefined)
  }

  useLayoutEffect(() => {
    if (panel) {
      root.current?.querySelector<HTMLElement>('.audio-editor [aria-pressed=true], .audio-editor [role=slider]')?.focus({preventScroll:true})
    } else if (returnTo) {
      root.current?.querySelector<HTMLElement>(`[data-setting="${returnTo}"]`)?.focus({preventScroll:true})
    }
  }, [panel, returnTo])

  useEffect(() => {
    if (!panel) return
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setPanel(undefined)
    }
    document.addEventListener('click',outside,true)
    return () => {
      document.removeEventListener('click',outside,true)
    }
  }, [panel])

  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role=dialog]')) return
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable]')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        if (panel) closePanel()
        else onStop()
        return
      }
      if (e.target instanceof HTMLElement && (e.target.closest('[role=slider]') ||
          (e.key === ' ' && e.target.closest('button,[role=button]')))) return
      const element = audio.current
      if (!element) return
      switch (e.key.toLowerCase()) {
        case ' ': togglePlayback(); break
        case 'arrowleft': seek(time-10); break
        case 'arrowright': seek(time+10); break
        case 'arrowup': element.volume = Math.min(1,element.volume+0.1); break
        case 'arrowdown': element.volume = Math.max(0,element.volume-0.1); break
        case 'm':
        case '[':
        case ']':
          if (e.repeat || !duration) return
          openPanel('section')
          if (e.key === '[' || (e.key !== ']' && !startMarked)) mark('start')
          else if (e.key === ']' || !endMarked) mark('end')
          else {resetRange(); closePanel()}
          break
        case 'c':
          if (!section) return
          resetRange()
          if (panel === 'section') closePanel()
          break
        default: return
      }
      e.preventDefault()
    }
    document.addEventListener('keydown',keyboard)
    return () => document.removeEventListener('keydown',keyboard)
  })

  const timelineLength = range.end - range.start
  const timelinePosition = Math.min(timelineLength, Math.max(0, time - range.start))
  const repeatMode = section ? 'Section' : repeat ? 'Whole ayah' : 'Off'
  const transport = error ? 'Retry audio' : paused ? 'Play' : 'Pause'
  return <section className="recitation border-t" ref={root} aria-label="Recitation player"
    onKeyDown={event => {
      // Handle Escape here before the reader's document shortcuts can exit practice.
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      event.stopPropagation()
      if (panel) closePanel()
      else onStop()
    }}>
    <audio ref={audio} src={plan?.url} preload="auto"
      onLoadedMetadata={e => {
        if (!plan) return
        const media = e.currentTarget
        const length = plan.mode === 'surah' ? plan.segmentEnd-offset : media.duration
        if (!Number.isFinite(length) || length <= 0 || offset >= media.duration) {
          setError(true); setPaused(true); return
        }
        if (offset) media.currentTime = offset
        media.playbackRate = speed
        setDuration(length)
      }}
      onError={() => {if (plan) {setError(true); setPaused(true)}}}
      onTimeUpdate={e => {
        if (!duration) return
        const element = e.currentTarget
        const elapsed = element.currentTime-offset
        setTime(Math.max(0,Math.min(elapsed,duration)))
        // Use ended for per-ayah files so the final consonant is never cut short.
        if (!element.paused && (section || plan?.mode === 'surah') && elapsed >= range.end) boundary()
      }}
      onPause={e => {
        if (!advanced.current && !e.currentTarget.ended && !paused && e.currentTarget.paused) setPaused(true)
      }}
      onEnded={boundary}
    />
    <div className="recitation-row">
      <div className="audio-transport">
        <button className="transport-step" aria-label="Previous ayah" disabled={!previous} onClick={() => previous && onChange(previous)}>
          <SkipBack size={15} fill="currentColor"/>
        </button>
        <button className="size-9 rounded-full grid place-items-center bg-primary text-primary-foreground hover:opacity-90"
          onClick={togglePlayback} aria-label={transport}>
          {error ? <RotateCcw size={18}/> : paused ? <Play size={16} fill="currentColor" className="ml-0.5"/> : <Pause size={16} fill="currentColor"/>}
        </button>
        <button className="transport-step" aria-label="Next ayah" disabled={!next} onClick={() => next && onChange(next)}>
          <SkipForward size={15} fill="currentColor"/>
        </button>
      </div>
      <button className="recitation-info text-left rounded-md hover:text-primary" aria-label={'Go to '+name+' '+ref}
        onClick={() => onLocate(track)}>
        <span className="flex gap-1.5 items-center text-sm font-semibold">
          <span className="truncate">{name}</span><span className="text-primary tabular-nums">{ref}</span>
        </span>
        <span className="block truncate text-xs text-muted-foreground">{reciter.englishName}</span>
      </button>

      <div className="recitation-center" id="playback-controls">
        {panel === 'speed' || panel === 'repeat' ? (
          <div className="audio-editor audio-choices" role="group" aria-label={panel === 'speed' ? 'Playback speed' : 'Repeat'}>
            {panel === 'speed' ? speeds.map(value =>
              <button key={value} aria-pressed={speed === value}
                onClick={() => {update({speed:value}); closePanel()}}>{value}×</button>
            ) : ['Off','Whole ayah','Section'].map(mode =>
              <button key={mode} aria-pressed={mode === repeatMode}
                disabled={mode === 'Section' && !duration}
                onClick={() => {
                  update({repeat:mode !== 'Off'})
                  if (mode === 'Section') {setSection(range); openPanel('section')}
                  else {resetRange(); closePanel()}
                }}>{mode === 'Section' ? section ? 'Edit section' : 'Pick a section' : mode}</button>
            )}
          </div>
        ) : panel === 'section' ? (
          <div className="audio-editor audio-timeline" role="group" aria-label="Repeat section">
            <button className="mark-time" aria-label="Set loop start at current time" onClick={() => mark('start')}>
              Start <b>{timeLabel(range.start,true)}</b>
            </button>
            <Slider.Root className="audio-track" min={0} max={duration} step={0.05} minStepsBetweenThumbs={6}
              value={[range.start,range.end]} onValueChange={([start,end]) => {
                changeRange({start,end})
                setStartMarked(true)
                setEndMarked(true)
              }}>
              <Slider.Track className="audio-rail">
                <Slider.Range className="audio-fill"/>
                <span className="audio-playhead" style={{left:time/duration*100+'%'}}/>
              </Slider.Track>
              <Slider.Thumb aria-label="Loop start" aria-valuetext={timeLabel(range.start,true)} className="audio-thumb"/>
              <Slider.Thumb aria-label="Loop end" aria-valuetext={timeLabel(range.end,true)} className="audio-thumb"/>
            </Slider.Root>
            <button className="mark-time" aria-label="Set loop end at current time" onClick={() => mark('end')}>
              End <b>{timeLabel(range.end,true)}</b>
            </button>
          </div>
        ) : error ? (
          <p role="status" className="text-sm text-muted-foreground">Audio unavailable. <button className="text-primary font-semibold" onClick={togglePlayback}>Retry</button></p>
        ) : (
          <div className="audio-timeline">
            <span>{timeLabel(timelinePosition,timelineLength < 1)}</span>
            <Slider.Root className="audio-track" min={0} max={timelineLength || 1} step={0.05} disabled={!duration}
              value={[timelinePosition]} onValueChange={([v]) => seek(range.start + v)}>
              <Slider.Track className="audio-rail"><Slider.Range className="audio-fill"/></Slider.Track>
              <Slider.Thumb aria-label={section ? 'Seek in section' : 'Seek in ayah'}
                aria-valuetext={timeLabel(timelinePosition,true)} className="audio-thumb"/>
            </Slider.Root>
            <span>{duration ? timeLabel(timelineLength,timelineLength < 1) : <span role="status" aria-label="Loading audio">–:––</span>}</span>
          </div>
        )}
      </div>

      <div className="recitation-options">
        {panel === 'section' ? <>
          <button className="reader-tool text-muted-foreground" aria-label="Reset loop markers" onClick={() => {
            setStartMarked(false)
            setEndMarked(false)
            setSection({start:0,end:duration})
          }}>Reset</button>
          <button className="reader-tool bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
            onClick={closePanel}><Check size={15}/>Done</button>
        </> : <>
          <button aria-label={'Playback speed '+speed+'×'} data-setting="speed" aria-expanded={panel === 'speed'}
            aria-controls="playback-controls" className="reader-tool tabular-nums" onClick={() => openPanel('speed')}>{speed}×</button>
          <button aria-label={'Repeat · '+repeatMode} data-setting="repeat" data-active={repeat}
            aria-expanded={panel === 'repeat'} aria-controls="playback-controls"
            className="reader-tool" onClick={() => openPanel('repeat')}>
            <Repeat size={16}/><span>{section ? 'Section' : repeat ? 'Ayah' : 'Repeat'}</span>
          </button>
        </>}
        <button className="reader-tool text-muted-foreground" onClick={onStop} aria-label="Close player"><X size={18}/></button>
      </div>
    </div>
  </section>
}
