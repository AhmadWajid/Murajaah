'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
import { SURAH_NAMES, getAyahCount } from '@/lib/quran'
import { pageForAyah } from '@/lib/readerIndex'
import { reviewRanges, type ReviewVerse, type ReviewRange } from '@/lib/reviewRanges'

interface ReviewProps {
  isOpen: boolean
  currentPage: number
  currentSurah: number
  currentAyah?: number
  pageData: {ayahs: {surah: {number: number}; numberInSurah: number}[]} | null
  selectedAyahs?: Set<ReviewVerse>
  onConfirm: (selections: ReviewRange[], name: string, description?: string, memorizationLevel?: string,
    memorizationAge?: number, isBeginner?: boolean) => void | Promise<void>
  onClose: () => void
}

const familiarity = [
  {label:'New', age:0, hint:'Review often while you learn.'},
  {label:'Familiar', age:14, hint:'Start with moderate intervals between reviews.'},
  {label:'Confident', age:90, hint:'Leave more time between reviews.'},
]
type Mode = 'Page' | 'Surah' | 'Range' | 'Ayahs'
const modes: Mode[] = ['Page', 'Surah', 'Range', 'Ayahs']
const choice = 'py-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-primary aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm'
const verseKey = (v: ReviewVerse) => v.surah + ':' + v.ayah

export default function EnhancedMemorizationModal(props: ReviewProps) {
  return props.isOpen ? <ReviewEditor {...props}/> : null
}

function ReviewEditor({currentSurah, currentAyah, currentPage, pageData, selectedAyahs, onClose, onConfirm}: ReviewProps) {
  const params = useSearchParams()
  const heading = useRef<HTMLHeadingElement>(null)
  const page = (pageData?.ayahs ?? []).map(a => ({surah:a.surah.number, ayah:a.numberInSurah}))
  const [picked, setPicked] = useState(() => Array.from(selectedAyahs ?? []))
  const [mode, setMode] = useState<Mode>(picked.length ? 'Ayahs' : page.length && !params.get('addReview') ? 'Page' : 'Range')
  const [surah, setSurah] = useState(picked[0]?.surah || currentSurah || 1)
  const initialAyah = String(picked[0]?.ayah || currentAyah || 1)
  const [start, setStart] = useState(initialAyah)
  const [end, setEnd] = useState(initialAyah)
  const [anchor, setAnchor] = useState<number>()
  const [level, setLevel] = useState(0)
  const [name, setName] = useState<string>()
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const max = getAyahCount(surah)
  const first = Number(start), last = Number(end)
  const valid = first >= 1 && last >= first && last <= max
  const numbers = Array.from({length:max}, (_, i) => i+1)
  const range = valid ? numbers.slice(first-1,last).map(ayah => ({surah, ayah})) : []
  const verses = mode === 'Page' ? page : mode === 'Ayahs' ? picked : mode === 'Range' ? range
    : numbers.map(ayah => ({surah, ayah}))
  const selections = reviewRanges(verses)
  const summary = selections.map(r => r.surahName+' '+r.surah+':'+r.ayahStart+(r.ayahEnd === r.ayahStart ? '' : '–'+r.ayahEnd)).join(' · ')
  const autoName = mode === 'Page' ? 'Page '+currentPage+' · '+selections.map(r => r.surahName).join(', ')
    : mode === 'Surah' ? SURAH_NAMES[surah].name : summary
  const title = name ?? autoName
  const chosen = new Set(picked.map(verseKey))

  // Move only the number grid when switching surahs. Keep the form still on every pick.
  useLayoutEffect(() => {
    const list = grid.current
    if (!list) return
    const target = list.querySelector<HTMLElement>('[aria-pressed=true]') ?? list.querySelector<HTMLElement>('[data-current=true]')
    list.scrollTop = target ? target.offsetTop - 8 : 0
  }, [surah, mode])

  function pick(ayah: number) {
    if (mode === 'Range') {
      setStart(String(Math.min(anchor ?? ayah, ayah)))
      setEnd(String(Math.max(anchor ?? ayah, ayah)))
      setAnchor(anchor === undefined ? ayah : undefined)
    } else {
      const key = verseKey({surah, ayah})
      setPicked(chosen.has(key) ? picked.filter(v => verseKey(v) !== key) : [...picked, {surah,ayah}])
    }
  }

  async function save() {
    if (!selections.length || !title.trim() || saving) return
    setSaving(true)
    setFailed(false)
    try {
      await onConfirm(selections, title.trim(), description.trim(), undefined, familiarity[level].age, level === 0)
      onClose()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  return <Dialog open onOpenChange={open => {if (!open && !saving) onClose()}}>
    <DialogContent className="bg-card rounded-2xl p-0 gap-0 flex flex-col max-h-[90dvh] overflow-hidden"
      onOpenAutoFocus={e => {e.preventDefault(); heading.current?.focus()}}>
      <DialogTitle ref={heading} tabIndex={-1} className="outline-none px-5 pt-5 pb-3">Add review</DialogTitle>
      <DialogDescription className="sr-only">Choose verses and how well you know them.</DialogDescription>
      <div className="overflow-y-auto overscroll-contain px-5 pb-4 space-y-4">
        <div className="grid grid-flow-col auto-cols-fr p-1 gap-1 bg-muted rounded-xl" role="group" aria-label="Review by">
          {modes.filter(m => m !== 'Page' || page.length).map(m =>
            <button className={choice} key={m} aria-pressed={mode === m} onClick={() => {setMode(m); setAnchor(undefined)}}>{m}</button>)}
        </div>
        {mode === 'Page' ? <h3 className="font-semibold">Page {currentPage}</h3> :
          <label className="block text-sm font-medium">Surah
            <select value={surah} onChange={e => {
              setSurah(Number(e.target.value)); setStart('1'); setEnd('1'); setAnchor(undefined)
            }} className="w-full block mt-1.5 p-2.5 rounded-lg border bg-card text-sm">
              {Object.values(SURAH_NAMES).map(s => <option key={s.number} value={s.number}>{s.number}. {s.name} · {s.ayahCount} ayahs</option>)}
            </select>
          </label>}
        {mode === 'Range' && <div className="grid grid-cols-2 gap-3">
          {(['From ayah','To ayah'] as const).map((label,i) =>
            <label key={label} className="text-sm font-medium">{label}
              <Input inputMode="numeric" className="mt-1" value={i ? end : start} onFocus={e => e.target.select()}
                onChange={e => {
                  const value = e.target.value.replace(/\D/g,'').slice(0,3)
                  setAnchor(undefined)
                  if (i) setEnd(value)
                  else {setStart(value); if (Number(value) > last) setEnd(value)}
                }}/>
            </label>)}
          {!valid && <p role="alert" className="col-span-2 text-sm text-destructive">Use ayahs 1–{max} in reading order.</p>}
        </div>}
        {(mode === 'Ayahs' || mode === 'Range') && <div>
          <div className="flex gap-3 items-center text-sm mb-2 text-muted-foreground">
            {mode === 'Ayahs' ? <>
              <span className="mr-auto">{picked.length} selected</span>
              <button className="text-primary" onClick={() => setPicked([...picked.filter(v => v.surah !== surah), ...numbers.map(ayah => ({surah,ayah}))])}>Select surah</button>
              <button className="text-primary" onClick={() => setPicked([])}>Clear</button>
            </> : anchor ? 'Choose the end of the range.' : 'Tap an ayah to start a range.'}
          </div>
          <div ref={grid} className="relative max-h-40 overflow-y-auto overscroll-contain grid grid-cols-6 sm:grid-cols-9 gap-1">
            {numbers.map(n => {
              const pageNo = pageForAyah(surah,n)
              const boundary = pageNo !== pageForAyah(surah,n+1)
              return <button key={n} onClick={() => pick(n)} data-current={currentPage === pageNo}
                aria-label={`Ayah ${n}, page ${pageNo}`}
                aria-pressed={mode === 'Range' ? valid && n >= first && n <= last : chosen.has(verseKey({surah,ayah:n}))}
                className="rounded-lg h-9 text-sm hover:bg-muted data-[current=true]:bg-secondary aria-pressed:!bg-primary aria-pressed:text-primary-foreground">
                {n}{boundary && <sup className="ml-0.5 opacity-75">{pageNo}</sup>}
              </button>
            })}
          </div>
          <p className="text-xs text-muted-foreground mt-2">Raised numbers mark page ends.</p>
        </div>}
        <div aria-live="polite" className="text-sm bg-secondary rounded-lg px-3 py-2.5 text-primary break-words max-h-28 overflow-y-auto">
          {summary || 'Choose ayahs to review.'}
          {selections.length > 1 && <p className="text-xs mt-1">{selections.length} separate reviews</p>}
        </div>
        <div>
          <h3 className="text-sm font-medium mb-2">How well do you know this passage?</h3>
          <div className="grid grid-cols-3 gap-1 p-1 bg-muted rounded-xl">
            {familiarity.map(({label},i) => <button key={label} aria-pressed={level === i} className={choice} onClick={() => setLevel(i)}>{label}</button>)}
          </div>
          <p className="text-xs text-muted-foreground mt-2">{familiarity[level].hint}</p>
        </div>
        <details className="group text-sm">
          <summary className="list-none flex items-center justify-between cursor-pointer text-primary font-medium">
            Edit name and description <ChevronDown className="group-open:rotate-180" size={16}/>
          </summary>
          <label className="block mt-3">Name<Input value={title} onChange={e => setName(e.target.value)}/></label>
          <label className="block mt-3">Description<Input value={description} onChange={e => setDescription(e.target.value)}/></label>
        </details>
        {!title.trim() && selections.length > 0 && <button className="text-primary text-sm" onClick={() => setName(undefined)}>Use suggested name</button>}
        {failed && <p role="alert" className="text-sm text-destructive">Couldn’t finish saving. Check your reviews before retrying.</p>}
      </div>
      <div className="border-t flex items-center gap-3 px-5 py-4">
        <span className="text-sm text-muted-foreground mr-auto">{verses.length} {verses.length === 1 ? 'ayah' : 'ayahs'}</span>
        <Button variant="ghost" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={saving || !title.trim() || !selections.length}>
          {saving ? 'Saving…' : selections.length > 1 ? 'Add reviews' : 'Add review'}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
}
