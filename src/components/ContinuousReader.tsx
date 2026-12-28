'use client'

import { Fragment, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BookOpen, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pause, Play, Plus } from 'lucide-react'
import { adjacentVerse, type Verse } from '@/lib/recitationControls'
import Link from 'next/link'
import { markedWords } from '@/lib/mistakes'
import { pageCount } from '@/lib/readerIndex'
import type { ReaderPage } from '@/lib/readerPage'
import type { QuranContentProps } from './QuranContent'
import MemorizeAyah, { MemorizeToggle } from './MemorizeAyah'
import { formatTranslation } from './AyahTranslation'
import AyahCard from './AyahCard'
import { AyahStudyActions } from './useAyahStudy'
import { MemorizeContext } from './MemorizeContext'
import { AyahMarker, PassageHeading } from './PassageText'
import { TajweedAyahText } from './TajweedAyahText'
import styles from './PassageText.module.css'
import layout from './ContinuousReader.module.css'

type Ayah = ReaderPage['ayahs'][number]
const reference = (verse: Ayah) => verse.surah.number + ':' + verse.numberInSurah

export default function ContinuousReader(props: QuranContentProps) {
  const {pageData, previousPageData, layoutMode, activeAyah, playingAyah, arabicFontSize = 32,
    hideWords, hideWordsDelay, hideMistakes, mistakes, revealedMistakes, selectedAyahs} = props
  const pages: ReaderPage[] = layoutMode === 'spread' && previousPageData
    ? [pageData, previousPageData].sort((a,b) => a.number - b.number) : [pageData]
  const practice = useContext(MemorizeContext)
  const dock = useRef<HTMLDivElement>(null)
  const practiceButton = useRef<HTMLButtonElement>(null)
  const studyButton = useRef<HTMLButtonElement>(null)
  const {studyOpen, onStudyChange} = props
  const panel = useRef<HTMLElement>(null)
  const [practiceControls, setPracticeControls] = useState<HTMLDivElement | null>(null)
  const active = practice?.active ?? (activeAyah && activeAyah.surah + ':' + activeAyah.ayah)
  const detailPage = pages.find(p => p.ayahs.some(v => reference(v) === active))
  const detail = detailPage?.ayahs.find(v => reference(v) === active)
  const concealed = (key: string) => !!(mistakes?.[key] && hideMistakes && !revealedMistakes?.has(key))
  const practicing = !!(detail && practice?.active && !concealed(practice.active))
  const expanded = !!detail && (studyOpen || !!practice?.active)
  const position = detail ? {surah:detail.surah.number, ayah:detail.numberInSurah} : null
  const translation = detail && position && props.showTranslation && !concealed(reference(detail))
    ? formatTranslation(detail.translation, position.ayah === 1 && position.surah !== 1 && position.surah !== 9) : ''
  const previous = position && adjacentVerse(position, -1)
  const next = position && adjacentVerse(position, 1)
  const selected = (s: number, a: number) => Array.from(selectedAyahs).some(v => v.surah === s && v.ayah === a)
  const playing = (s: number, a: number) => playingAyah?.surah === s && playingAyah.ayah === a

  const listening = position && playing(position.surah, position.ayah)

  function close() {
    onStudyChange(false)
    practice?.setActive(null)
    const trigger = practicing ? practiceButton : studyButton
    trigger.current?.focus({preventScroll:true})
  }

  useEffect(() => {
    if (!expanded) return
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) {
        e.preventDefault()
        close()
      }
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  })

  // Only explicit navigation and opening Study may move the page. Tapping
  // words or a number changes the reading position without recentering it.
  const revealOnChange = useRef(false)
  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
    practiceControls?.scrollTo({top:0})
    if (!revealOnChange.current || !active || !dock.current) return
    revealOnChange.current = false
    const verse = document.getElementById('ayah-' + active.replace(':', '-'))
    if (!verse) return
    const rect = verse.getBoundingClientRect()
    const top = (document.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + 14
    const bottom = dock.current.getBoundingClientRect().top - 14
    const offset = rect.top < top ? rect.top - top : Math.max(0, Math.min(rect.top - top, rect.bottom - bottom))
    if (Math.abs(offset) > 1) window.scrollBy({
      top: offset,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }, [active, expanded, practicing, practiceControls])

  function focusVerse(verse: Verse) {
    if (practice?.active) practice.setActive(verse.surah+':'+verse.ayah)
    props.onActiveAyahChange?.(verse)
  }

  function step(verse: Verse | null) {
    if (!verse) return
    if (pages.some(page => page.ayahs.some(v => v.surah.number === verse.surah && v.numberInSurah === verse.ayah))) {
      revealOnChange.current = true
      focusVerse(verse)
    } else if (practice?.active) {
      practice.navigate(verse.surah+':'+verse.ayah)
    } else {
      props.onNavigateToAyah(verse.surah, verse.ayah)
    }
  }

  function renderVerse(verse: Ayah) {
    const {surah: {number: s}, numberInSurah: a} = verse
    const key = reference(verse)
    const marked = !!mistakes?.[key]
    const hidden = concealed(key)
    const inPractice = practicing && practice?.active === key
    const marker = <button type="button" className={layout.number} aria-label={'Focus ayah '+key}
      aria-pressed={active === key}>
      <AyahMarker ayah={a} marked={marked}/>
    </button>
    function activate(event: React.MouseEvent) {
      if (event.detail && window.getSelection()?.toString()) return
      if (active !== key) focusVerse({surah:s, ayah:a})
    }
    return <Fragment key={key}>
      <span id={'ayah-'+s+'-'+a} data-ayah={key} className={styles.ayah + " font-arabic"}
        aria-current={active === key ? 'step' : undefined}
        data-practicing={inPractice} data-selected={selected(s,a)} data-playing={playing(s,a)}
        data-bookmarked={props.isAyahBookmarked?.(s,a)} onClick={activate}>
        {inPractice && practice && practiceControls ?
          <MemorizeAyah id="practice-ayah" inline={{controls:practiceControls, marker}}
            text={verse.text} words={verse.words} surah={s} ayah={a}
            initiallyHidden={!!hideWords} arabicSize={arabicFontSize} englishSize={props.translationFontSize ?? 17}
            translation={translation}
            close={close} navigate={practice.navigate}/>
          : <TajweedAyahText displayMode="inline" ayahText={verse.text} words={verse.words}
            surahNumber={s} ayahNumber={a} arabicFontSize={arabicFontSize}
            hideWords={hideWords} hideWordsDelay={hideWordsDelay}
            hideMistake={hidden} mistakeWords={markedWords(mistakes?.[key])} endMarker={marker}/>}
        {verse.sajda && <span className="font-arabic text-primary" aria-label="Sajdah">۩</span>}
      </span>{' '}
    </Fragment>
  }

  function renderPage(page: ReaderPage) {
    const sections: Ayah[][] = []
    for (const verse of page.ayahs) {
      if (sections.at(-1)?.[0].surah.number !== verse.surah.number) sections.push([])
      sections[sections.length - 1].push(verse)
    }
    return <article key={page.number} aria-label={'Page '+page.number} className={layout.page}>
      <div className="flex justify-between items-center text-xs text-muted-foreground">
        <span>Juz {page.ayahs[0].juz}</span>
        {page.number === props.currentPage && props.onTogglePageBookmark ?
          <button className="reader-tool aria-pressed:text-primary" aria-pressed={props.isPageBookmarked}
            aria-label={props.isPageBookmarked ? 'Remove page bookmark' : 'Bookmark this page'}
            onClick={props.onTogglePageBookmark}>
            {page.number}<Bookmark size={16} fill={props.isPageBookmarked ? 'currentColor' : 'none'}/>
          </button> : <span className="py-3">{page.number}</span>}
      </div>
      {sections.map(verses => {
        const first = verses[0]
        const s = first.surah.number
        return <section key={s} data-verse="" aria-label={first.surah.englishName}>
          {first.numberInSurah === 1 && <>
            <PassageHeading surah={s}/>
            {s !== 1 && s !== 9 && <div className="font-arabic text-center mb-5" dir="rtl" lang="ar"
              style={{fontSize:arabicFontSize}}>بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>}
          </>}
          <div dir="rtl" lang="ar" className={styles.text} style={{fontSize:arabicFontSize}}>
            {verses.map(renderVerse)}
          </div>
        </section>
      })}
      {layoutMode === 'single' && page.number < pageCount && <div className="border-t pt-4 flex justify-center">
        <Link href={'/quran?page='+(page.number+1)} className="reader-tool text-primary bg-secondary">
          <ChevronLeft size={17}/>Continue to page {page.number+1}
        </Link>
      </div>}
    </article>
  }

  function renderTools(page: ReaderPage, verse: Ayah) {
    const {surah:{number:s}, numberInSurah:a} = verse
    const checked = selected(s,a)
    const inReview = props.memorizationItems.some(item => item.surah === s && item.ayahStart <= a && item.ayahEnd >= a)
    return <section ref={panel} className={layout.tools+" ayah-controls"} id="ayah-tools" data-ayah-tools="" aria-label={'Ayah tools for '+active}>
      <AyahCard key={reference(verse)} {...props} pageData={page} ayah={verse} index={page.ayahs.indexOf(verse)}
        isMemorization={inReview} status={null} isSelected={checked} isInHighlightedRange={false}
        onAyahClick={() => props.onAyahClick(s,a)} isCurrentlyPlaying={playing(s,a)}
        isAyahBookmarked={props.isAyahBookmarked?.(s,a)}
        onToggleAyahBookmark={() => props.onToggleAyahBookmark?.(s,a)}
        toolsHeader={<div className={layout.heading}>
          <span className="text-primary font-semibold text-sm tabular-nums">{active}</span>
          <button className="reader-tool text-primary aria-pressed:bg-secondary" aria-pressed={checked}
            aria-label={'Select '+active+' for review'} onClick={() => props.onAyahClick(s,a)}>
            {checked ? <Check size={16}/> : <Plus size={16}/>}{checked ? 'Selected' : 'Select'}
          </button>
          {inReview && <span className="text-xs text-muted-foreground">In review</span>}
        </div>}/>
    </section>
  }

  return <div className={layout.reader} data-selecting={selectedAyahs.size > 0}>
    <div className={layout.pages} style={{paddingInline:'min('+(props.padding ?? 16)+'px, 10%)'}}>
      {pages.map(renderPage)}
    </div>
    <div ref={dock} data-reader-dock="" className={layout.dock}>
      <div ref={setPracticeControls} hidden={!practicing} className={layout.tools} id="practice-controls"/>
      {expanded && !practicing && detailPage && detail && renderTools(detailPage, detail)}
      <div className={layout.bar} role="group" aria-label="Reading controls">
        <button aria-label="Previous ayah" disabled={!previous} onClick={() => step(previous)}>
          <ChevronLeft size={19}/>
        </button>
        <span className={layout.reference} aria-live="polite">{active}</span>
        <button aria-label="Next ayah" disabled={!next} onClick={() => step(next)}>
          <ChevronRight size={19}/>
        </button>
        <span className={layout.divider}/>
        <button disabled={!position} onClick={() => position && props.onPlayAudio(position.surah, position.ayah)}
          aria-label={(listening ? 'Pause' : 'Play')+' audio for '+active}>
          {listening ? <Pause size={16}/> : <Play size={16}/>}
          <span>{listening ? 'Pause' : 'Listen'}</span>
        </button>
        {detail && position && <AyahStudyActions key={active} {...position} text={detail.text} translation={translation}
          wordTranslations={props.showWordByWordTooltip ? props.wordByWordData : undefined}/>}
        {practice && active && <MemorizeToggle ref={practiceButton} verse={active} active={practicing}
          controls="practice-ayah" disabled={!position || concealed(active)} onClick={() => {
            if (practicing) return close()
            revealOnChange.current = true
            onStudyChange(false)
            practice.setActive(active)
          }}/>}
        <button ref={studyButton} aria-label="Study" aria-expanded={expanded && !practicing} aria-controls={expanded && !practicing ? 'ayah-tools' : undefined}
          disabled={!position} onClick={() => {
            if (expanded && !practicing) return close()
            if (practicing) practice?.setActive(null)
            revealOnChange.current = true
            onStudyChange(true)
          }}>
          <BookOpen size={17}/><span>Study</span>{expanded && !practicing ? <ChevronDown size={15}/> : <ChevronUp size={15}/>}
        </button>
      </div>
    </div>
  </div>
}
