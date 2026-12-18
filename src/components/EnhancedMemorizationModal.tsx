'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ArrowLeft, ChevronDown, Search } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
import { SURAH_NAMES, getAyahCount, validateAyahRange } from '@/lib/quran'
import { createMemorizationItem, dailyWorkload, getDueItems, type MemorizationItem } from '@/lib/spacedRepetition'
import { dailyTarget, getReviewSettings } from '@/lib/reviewAlgorithms'
import { getTodayISODate } from '@/lib/utils'
import { addNewReviews } from '@/lib/storageService'
import AyahRangeFields from './AyahRangeFields'
import { reviewRanges, reviewSearch, type ReviewVerse, type ReviewRange } from '@/lib/reviewRanges'

interface ReviewProps {
  isOpen: boolean
  currentPage: number
  currentSurah: number
  currentAyah?: number
  pageData: {ayahs: {surah: {number: number}; numberInSurah: number}[]} | null
  selectedAyahs?: Set<ReviewVerse>
  items: MemorizationItem[]
  onAdded: (reviews: MemorizationItem[]) => void | Promise<void>
  onClose: () => void
}

const familiarity = [
  {label:'New', age:0, hint:'Start today and come back tomorrow.'},
  {label:'Familiar', age:14, hint:'Test yourself today. Adaptive allows up to 2 days after Easy.'},
  {label:'Confident', age:90, hint:'Test yourself today. Adaptive allows up to 3 days after Easy.'},
]
type Mode = 'Page' | 'Range' | 'Pick ayahs'
const choice = 'min-h-11 rounded-lg text-sm font-medium text-muted-foreground hover:text-primary aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm'
const verseKey = (v: ReviewVerse) => v.surah + ':' + v.ayah
const ayahLabel = (r: ReviewRange) => r.ayahStart === r.ayahEnd ? 'Ayah '+r.ayahStart : 'Ayahs '+r.ayahStart+'–'+r.ayahEnd

export default function EnhancedMemorizationModal(props: ReviewProps) {
  return props.isOpen ? <ReviewEditor {...props}/> : null
}

function ReviewEditor({currentSurah, currentAyah, currentPage, pageData, selectedAyahs, onClose, onAdded, items}: ReviewProps) {
  const params = useSearchParams()
  const heading = useRef<HTMLHeadingElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const page = (pageData?.ayahs ?? []).map(a => ({surah:a.surah.number, ayah:a.numberInSurah}))
  const [picked, setPicked] = useState(() => Array.from(selectedAyahs ?? []))
  const [mode, setMode] = useState<Mode>(picked.length ? 'Pick ayahs' : page.length && !params.get('addReview') ? 'Page' : 'Range')
  const [surah, setSurah] = useState(picked[0]?.surah || currentSurah)
  const [searching, setSearching] = useState(!surah)
  const initialAyah = String(picked[0]?.ayah || currentAyah || 1)
  const [start, setStart] = useState(initialAyah)
  const [end, setEnd] = useState(initialAyah)
  const [level, setLevel] = useState(0)
  const [workload] = useState(() => dailyWorkload(items, getTodayISODate(), getDueItems(items)))
  const target = dailyTarget(getReviewSettings().dailyAyahs)
  const [name, setName] = useState<string>()
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const max = getAyahCount(surah)
  const first = Number(start), last = Number(end)
  const numbers = Array.from({length:max}, (_, i) => i+1)
  const range = validateAyahRange(surah, first, last) ? numbers.slice(first-1,last) : []
  const verses = mode === 'Page' ? page : mode === 'Pick ayahs' ? picked :
    range.map(ayah => ({surah, ayah}))
  const ranges = reviewRanges(verses)
  const selections = ranges.filter(r => !items.some(item => item.surah === r.surah && item.ayahStart === r.ayahStart && item.ayahEnd === r.ayahEnd))
  const skipped = ranges.length - selections.length
  const addedAyahs = selections.reduce((sum, r) => sum + r.ayahEnd - r.ayahStart + 1, 0)
  const planned = workload.completed + workload.remaining + addedAyahs
  const summary = selections.map(r => r.surahName+' · '+ayahLabel(r)).join(', ')
  const whole = mode === 'Range' && first === 1 && last === max
  const autoName = mode === 'Page' ? 'Page '+currentPage+' · '+selections.map(r => r.surahName).join(', ')
    : whole ? SURAH_NAMES[surah].name : summary
  const title = name ?? autoName
  const saveLabel = selections.length > 1 ? 'Add '+selections.length+' reviews'
    : !selections.length || mode === 'Page' ? 'Add review'
    : whole ? 'Add whole surah' : 'Add '+ayahLabel(selections[0]).toLowerCase()
  const chosen = new Set(picked.map(verseKey))

  useLayoutEffect(() => {
    if (!searching) heading.current?.focus()
  }, [searching])

  useLayoutEffect(() => {
    const list = grid.current
    if (!list) return
    const target = list.querySelector<HTMLElement>('[aria-pressed=true]') ?? list.querySelector<HTMLElement>('[data-current=true]')
    list.scrollTop = target ? target.offsetTop - 8 : 0
  }, [surah, mode, searching])

  function select(r: ReviewRange, direct: boolean) {
    setSurah(r.surah)
    setStart(String(r.ayahStart))
    setEnd(String(r.ayahEnd))
    if (direct || mode !== 'Pick ayahs') setMode('Range')
    setSearching(false)
  }

  async function save() {
    if (!selections.length || !title.trim() || saving) return
    setSaving(true)
    setFailed(false)
    let reviews: MemorizationItem[]
    try {
      reviews = await Promise.all(selections.map(async (r, index) => {
        const item = await createMemorizationItem(r.surah, r.ayahStart, r.ayahEnd, undefined, undefined, familiarity[level].age)
        item.name = name === undefined && mode === 'Pick ayahs' ? r.surahName+' · '+ayahLabel(r)
          : title.trim() + (selections.length > 1 ? ' - Part '+(index+1) : '')
        item.description = description.trim()
        item.tags = []
        return item
      }))
      await addNewReviews(reviews)
    } catch {
      setFailed(true)
      setSaving(false)
      return
    }
    onClose()
    await onAdded(reviews)
  }

  return <Dialog open onOpenChange={open => {if (!open && !saving) onClose()}}>
    <DialogContent className="bg-card rounded-2xl p-0 gap-0 flex flex-col max-h-[92dvh] overflow-hidden sm:max-w-md [&>[data-slot=dialog-close]]:size-10 [&>[data-slot=dialog-close]]:grid [&>[data-slot=dialog-close]]:place-items-center [&>[data-slot=dialog-close]]:top-2 [&>[data-slot=dialog-close]]:right-2"
      showCloseButton={!saving}
      onEscapeKeyDown={e => {if (searching && surah) {e.preventDefault(); setSearching(false)}}}
      onOpenAutoFocus={e => {if (!searching) {e.preventDefault(); heading.current?.focus()}}}>
      <DialogTitle ref={heading} tabIndex={-1} className="outline-none px-5 pt-5 pb-4 flex items-center gap-2">
        {searching && !!surah && <button aria-label="Back to passage" className="p-2 -my-2 -ml-2 rounded-lg hover:bg-muted" onClick={() => setSearching(false)}><ArrowLeft size={18}/></button>}
        {searching ? 'Choose a passage' : 'Add review'}
      </DialogTitle>
      <DialogDescription className="sr-only">Choose verses and how well you know them.</DialogDescription>
      {searching ? <SurahPicker onSelect={select}/> : <>
        <div className="overflow-y-auto overscroll-contain px-5 pb-3 space-y-3">
          <div className="space-y-2">
            {mode === 'Page' ?
              <div className="flex items-center gap-2 justify-between">
                <h3 className="font-semibold">Page {currentPage}</h3>
                <Button variant="outline" size="lg" onClick={() => setMode('Range')}>Choose ayahs</Button>
              </div> : <>
              <button className="flex gap-3 items-center border rounded-xl w-full p-3 hover:bg-muted text-left" onClick={() => setSearching(true)}>
                <span className="index-number">{surah}</span>
                <span className="flex-1 text-sm font-semibold">{SURAH_NAMES[surah].name}
                  <span className="text-xs block text-muted-foreground font-normal">{max} ayahs</span>
                </span>
                <span className="text-sm font-medium text-primary">Change</span>
              </button>
              {mode === 'Range' && <AyahRangeFields surah={surah} start={start} end={end} onChange={(a,b) => {setStart(a); setEnd(b)}}/>}
              <div className="flex items-center justify-between gap-2 text-sm font-medium text-primary">
                <button type="button" className="min-h-11 hover:underline" onClick={() => setMode(mode === 'Range' ? 'Pick ayahs' : 'Range')}>
                  {mode === 'Range' ? 'Pick individually' : 'Use a range'}
                </button>
                {mode === 'Range' && !whole && <button type="button" className="min-h-11 hover:underline" onClick={() => {
                  setStart('1'); setEnd(String(max)); setMode('Range')
                }}>Whole surah</button>}
              </div>
              {mode === 'Pick ayahs' && <div>
                <div className="flex gap-3 items-center text-sm mb-2 text-muted-foreground">
                  <span className="mr-auto">{picked.length} selected</span>
                  <button className="text-primary min-h-11" onClick={() => setPicked([...picked.filter(v => v.surah !== surah), ...numbers.map(ayah => ({surah,ayah}))])}>Select surah</button>
                  <button className="text-primary min-h-11" onClick={() => setPicked([])}>Clear</button>
                </div>
                <div ref={grid} className="relative max-h-40 overflow-y-auto overscroll-contain grid grid-cols-[repeat(auto-fit,minmax(42px,1fr))] gap-1">
                  {numbers.map(ayah => {
                    const key = verseKey({surah,ayah})
                    const selected = chosen.has(key)
                    return <button key={ayah} data-current={surah === currentSurah && ayah === currentAyah}
                      onClick={() => setPicked(selected ? picked.filter(v => verseKey(v) !== key) : [...picked, {surah,ayah}])}
                      aria-label={'Ayah '+ayah} aria-pressed={selected}
                      className="rounded-lg h-11 text-sm bg-muted hover:bg-secondary aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                      {ayah}
                    </button>
                  })}
                </div>
              </div>}
              {!!page.length && <button className="text-sm font-medium text-primary py-1" onClick={() => setMode('Page')}>Use page {currentPage}</button>}
            </>}
            {(skipped > 0 || mode !== 'Range') && <div role="status" className="text-sm text-primary break-words overflow-y-auto max-h-24">
              {mode !== 'Range' && (summary || (!skipped && 'Choose ayahs to review.'))}
              {skipped > 0 && <p>{summary ? skipped+' already scheduled and left unchanged.' : 'Already in your reviews.'}</p>}
            </div>}
          </div>
          <div>
            <h3 className="text-sm font-medium mb-2">How well do you know it?</h3>
            <div className="grid grid-cols-3 p-1 bg-muted rounded-xl">
              {familiarity.map(({label},i) => <button key={label} aria-pressed={level === i} className={choice} onClick={() => setLevel(i)}>{label}</button>)}
            </div>
            <p className="text-xs text-muted-foreground mt-2">{familiarity[level].hint}</p>
          </div>
          <details className="group text-sm">
            <summary className="list-none flex items-center justify-between cursor-pointer text-primary font-medium min-h-10">
              Name and description <ChevronDown className="group-open:rotate-180" size={16}/>
            </summary>
            <label className="block mt-2">Name<Input value={title} onChange={e => setName(e.target.value)}/></label>
            <label className="block mt-3">Description<Input value={description} onChange={e => setDescription(e.target.value)}/></label>
          </details>
          {!title.trim() && selections.length > 0 && <button className="text-primary text-sm" onClick={() => setName(undefined)}>Use suggested name</button>}
          {addedAyahs > 0 && planned > target && <p className="rounded-lg bg-secondary p-3 text-xs leading-relaxed">
            This brings today’s total to {planned} ayahs. Your goal is {target}. You can add a shorter range or keep the full passage.
          </p>}
          {failed && <p role="alert" className="text-sm text-destructive">Couldn’t save. Check your reviews before retrying.</p>}
        </div>
        <div className="border-t flex items-center px-5 py-4">
          <Button size="xl" className="flex-1" onClick={save} disabled={saving || !title.trim() || !selections.length}>
            {saving ? 'Saving…' : saveLabel}
          </Button>
        </div>
      </>}
    </DialogContent>
  </Dialog>
}

function SurahPicker({onSelect}: {onSelect: (range: ReviewRange, direct: boolean) => void}) {
  const [query, setQuery] = useState('')
  const results = reviewSearch(query)
  const direct = query.includes(':')
  const [cursor, setCursor] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    list.current?.children[cursor]?.scrollIntoView({block:'nearest'})
  }, [query,cursor])
  return <div className="flex flex-col min-h-0 px-4 pb-4">
    <label className="flex items-center gap-2 px-3 bg-muted rounded-xl h-12 shrink-0 focus-within:ring-2 focus-within:ring-primary/40">
      <Search size={18} className="text-muted-foreground"/>
      <input autoFocus type="search" value={query} aria-label="Search surah or passage" placeholder="Surah name, number or 32:11–22"
        className="min-w-0 flex-1 outline-none text-base sm:text-sm" onChange={e => {setQuery(e.target.value); setCursor(0)}}
        onKeyDown={e => {
          if (!results.length) return
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); onSelect(results[cursor], direct) }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setCursor((cursor + (e.key === 'ArrowUp' ? -1 : 1) + results.length) % results.length)
          }
        }}/>
    </label>
    <div ref={list} className="mt-3 h-[min(48dvh,24rem)] overflow-y-auto overscroll-contain">
      {results.map((r,i) =>
        <button key={r.surah} onClick={() => onSelect(r,direct)} data-cursor={!!query && cursor === i}
          className="flex items-center gap-3 px-2 rounded-xl w-full min-h-14 text-left hover:bg-muted data-[cursor=true]:bg-secondary">
          <span className="index-number">{r.surah}</span>
          <span className="text-left flex-1 text-sm font-medium">{r.surahName}
            <span className="block font-normal text-xs text-muted-foreground">{direct ? ayahLabel(r) : r.ayahEnd+' ayahs'}</span>
          </span>
          <span className="font-arabic text-lg text-primary" lang="ar" dir="rtl">{SURAH_NAMES[r.surah].nameArabic}</span>
        </button>)}
      {!results.length && <p className="text-sm text-muted-foreground p-3">No matching passage. Try a surah name or a reference like 32:11–22.</p>}
    </div>
  </div>
}
