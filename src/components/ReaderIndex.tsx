'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, Search, X } from 'lucide-react'
import { juzStarts, surahList, pageForAyah, pageCount } from '@/lib/readerIndex'

type Props = {
  currentSurah: number
  currentAyah: number
  onNavigate: (surah: number, ayah: number) => void
  onPageChange: (page: number) => void
  autoFocus?: boolean
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\p{M}ـ\s’'\-]/gu, '').replace(/ٱ/g, 'ا')
const digits = (s: string) => s.replace(/[٠-٩۰-۹]/g, ch => String(ch.charCodeAt(0) & 15))

export default function ReaderIndex({ currentSurah, currentAyah, onNavigate, onPageChange, autoFocus }: Props) {
  const [query, setQuery] = useState('')
  const [chapter, setChapter] = useState<number>()
  const [tab, setTab] = useState('Surah')
  const [cursor, setCursor] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const search = digits(query.trim())
  const page = search.match(/^p(?:age)?\s*(\d+)$/i)
  const direct = search.match(/^(.+?)[:\s/\-]+(\d+)$/)
  const name = normalize(direct?.[1] ?? search)
  const matches = surahList.filter(s => /^\d+$/.test(name) ? s.number === Number(name) :
    [s.name, s.englishName, s.englishNameTranslation].some(v => normalize(v).includes(name)))
  const chapterData = chapter ? surahList[chapter - 1] : null

  function reset() {
    setQuery('')
    setChapter(undefined)
    setCursor(0)
  }
  function jump(s: number, a: number) {
    reset()
    onNavigate(s, a)
  }
  useEffect(() => {
    const container = list.current
    if (!container) return
    const item = container.querySelector<HTMLElement>(query ? '[data-cursor="true"]' : '[aria-current="true"]')
    container.scrollTop = item ? Math.max(0, item.offsetTop - container.clientHeight / 3) : 0
  }, [tab, chapter, currentSurah, currentAyah, query, cursor])

  const results = page ? (Number(page[1]) > 0 && Number(page[1]) <= pageCount ? [
    <button key="page" data-result className="index-row" onClick={() => { reset(); onPageChange(Number(page[1])) }}>Go to page {Number(page[1])}</button>
  ] : []) : tab === 'Juz' && !query ? juzStarts.map(({surah, ayah}, i) =>
    <button key={i} data-result className="index-row" onClick={() => jump(surah, ayah)}>
      <b className="index-number">{i + 1}</b>
      <span className="flex-1">Juz {i + 1}</span>
      <span className="text-xs text-muted-foreground">{surahList[surah - 1].englishName} {surah}:{ayah}</span>
    </button>
  ) : matches.filter(s => !direct || pageForAyah(s.number, Number(direct[2]))).map((s, i) => (
    <div key={s.number} className="index-row" aria-current={s.number === currentSurah} data-cursor={!!query && cursor === i}>
      <button data-result className="flex flex-1 gap-3 items-center text-left min-w-0" onClick={() => jump(s.number, direct ? Number(direct[2]) : 1)}>
        <span className="index-number">{s.number}</span>
        <span className="flex-1 truncate">{s.englishName}{direct && ' · '+direct[2]}</span>
        <span className="font-arabic text-lg font-normal" dir="rtl" lang="ar">{s.name}</span>
      </button>
      {!direct && <button className="h-9 px-1 hover:text-primary" onClick={() => { reset(); setChapter(s.number) }}
        aria-label={`Choose ayah in ${s.englishName}`}><ChevronRight size={15} /></button>}
    </div>
  ))

  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex items-center gap-2 rounded-lg border bg-background px-3 h-11 shrink-0 focus-within:ring-2 focus-within:ring-primary/20">
      <Search className="text-muted-foreground shrink-0" size={17} />
      <input type="text" autoFocus={autoFocus} aria-label="Search surah, ayah or page" placeholder="Surah, 31:7 or page 411"
        className="min-w-0 flex-1 text-base lg:text-sm outline-none" value={query}
        onChange={e => { setQuery(e.target.value); setCursor(0); setChapter(undefined) }}
        onKeyDown={e => {
          if (e.key === 'Escape' && query) { e.preventDefault(); reset() }
          if (e.key === 'Enter') list.current?.querySelectorAll<HTMLButtonElement>('[data-result]')[cursor]?.click()
          if (['ArrowDown', 'ArrowUp'].includes(e.key) && results.length) {
            e.preventDefault()
            setCursor(i => (i + (e.key === 'ArrowUp' ? -1 : 1) + results.length) % results.length)
          }
        }} />
      {query && <button aria-label="Clear search" onClick={reset}><X size={16}/></button>}
    </div>
    {chapterData ? <button className="flex gap-2 items-center py-4 text-sm font-semibold" onClick={reset}>
      <ArrowLeft size={16} />{chapterData.englishName} · Choose ayah
    </button> : <div className="flex gap-5 border-b mb-2">
      {['Surah','Juz'].map(t => <button key={t} className="text-sm font-semibold py-3 text-muted-foreground border-b-2 border-transparent aria-pressed:border-primary aria-pressed:text-primary"
        aria-pressed={!!query ? t === 'Surah' : t === tab} onClick={() => { reset(); setTab(t) }}>{t}</button>)}
      <button className="ml-auto text-xs text-primary font-semibold" onClick={() => {reset(); setChapter(currentSurah)}}>Ayah {currentSurah}:{currentAyah}</button>
    </div>}
    <div className="flex-1 relative overflow-y-auto overscroll-contain [scrollbar-width:thin]" ref={list}>
      {chapterData ? <div className="grid grid-cols-5 gap-1.5">
        {Array.from({length: chapterData.numberOfAyahs}, (_, i) =>
          <button key={i} className="rounded-lg bg-secondary text-sm min-h-10 hover:bg-primary/15 aria-current:bg-primary aria-current:text-primary-foreground"
            aria-current={chapter === currentSurah && currentAyah === i+1} onClick={() => jump(chapterData.number, i + 1)}>{i + 1}</button>)}
      </div> : results.length ? results : <p className="text-sm text-muted-foreground py-4" role="status">No match. Try Luqman, 31:7 or page 411.</p>}
    </div>
  </div>
}
