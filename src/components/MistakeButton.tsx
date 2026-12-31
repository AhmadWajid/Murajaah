'use client'

import { useRef, useState } from 'react'
import { Eye, EyeOff, Flag, Pencil, Trash2 } from 'lucide-react'
import { markedWords, mistakeRange, wordCountLabel, type MistakeData, type Mistakes, type MistakeSelection } from '@/lib/mistakes'
import { setMistake } from '@/lib/storageService'
import type { TajweedWord } from '@/lib/tajweedService'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog'

export type MistakeSaved = (key: string, mistakes: Mistakes) => void

type Props = {
  surah: number
  ayah: number
  words: TajweedWord[]
  mistake?: MistakeData | boolean
  hidden?: boolean
  variant?: 'review' | 'practice' | 'reader'
  onOpen?: () => void
  onSaved: MistakeSaved
}

export default function MistakeButton({ surah, ayah, words, mistake, hidden, variant = 'reader', onOpen, onSaved }: Props) {
  const [open, setOpen] = useState(false)
  const [covered, setCovered] = useState(false)
  const [selected, setSelected] = useState<number[]>([])
  const [rangeMode, setRangeMode] = useState(false)
  const [rangeStart, setRangeStart] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const key = surah + ':' + ayah
  const positions = markedWords(mistake)
  const practice = variant === 'practice'
  const label = positions ? wordCountLabel(positions.length) : practice ? 'Whole ayah' : mistake ? 'Marked' : 'Mistake'
  const choosingEnd = rangeStart !== null
  const title = (mistake ? 'Edit mistake at ' : 'Mark mistake at ') + key

  function chooseWord(word: number) {
    if (!rangeMode) {
      setSelected(prev => prev.includes(word) ? prev.filter(n => n !== word) : [...prev, word])
    } else if (rangeStart === null) {
      setRangeStart(word)
    } else {
      setSelected(mistakeRange(words, rangeStart, word))
      setRangeStart(null)
    }
  }

  async function save(selection: MistakeSelection) {
    if (saving) return
    if ((selection === 'ayah' && mistake && !positions) ||
      (Array.isArray(selection) && positions?.length === selection.length && selection.every(n => positions.includes(n)))) {
      setOpen(false)
      return
    }
    setSaving(true)
    setFailed(false)
    try {
      const updated = await setMistake(surah, ayah, selection)
      onSaved(key, updated)
      setOpen(false)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return <Dialog open={open} onOpenChange={next => {
    if (saving) return
    if (next) {
      setSelected(positions ?? [])
      setRangeMode(false)
      setRangeStart(null)
      setCovered(!!hidden)
      setFailed(false)
      onOpen?.()
    }
    setOpen(next)
  }}>
    <DialogTrigger asChild>
      <button type="button" data-flag data-marked={!!mistake} aria-label={title + (positions ? ', ' + label : '')}
        title={title} onClick={e => e.stopPropagation()}
        className={practice ? 'inline-flex items-center gap-1.5 rounded-lg min-h-11 px-2.5 font-medium text-muted-foreground bg-warning/10 hover:bg-warning/20' : undefined}>
        <Flag size={practice ? 14 : 17} className={practice ? 'text-warning' : undefined} fill={mistake ? 'currentColor' : 'none'}/>
        <span>{variant === 'reader' ? 'Flag' : label}</span>
        {practice && <Pencil size={13}/>}
      </button>
    </DialogTrigger>
    <DialogContent showCloseButton={!saving} onOpenAutoFocus={e => { e.preventDefault(); heading.current?.focus() }}
      className="flex flex-col gap-3 bg-card rounded-2xl p-4 sm:p-5 sm:max-w-xl max-h-[90dvh] max-w-[calc(100%-1rem)] [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:grid [&>[data-slot=dialog-close]]:place-items-center [&>[data-slot=dialog-close]]:top-1.5 [&>[data-slot=dialog-close]]:right-1.5">
      <DialogTitle ref={heading} tabIndex={-1} className="outline-none leading-snug flex items-center gap-2">
        <Flag size={18} className="text-warning"/>{mistake ? 'Edit mistake' : 'Mistake'} · {key}
      </DialogTitle>
      <div className="flex items-center gap-2 justify-between">
        <div role="group" aria-label="Word selection" className="flex rounded-xl bg-muted p-1">
          {['Words', 'Range'].map((name, i) => <button key={name} type="button" disabled={saving}
            className="min-h-10 px-3 max-[360px]:px-2 rounded-lg text-sm font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm"
            aria-pressed={rangeMode === (i === 1)} onClick={() => {setRangeMode(i === 1); setRangeStart(null)}}>
            {name}
          </button>)}
        </div>
        {hidden && <button type="button" className="text-primary text-sm font-medium min-h-11 flex items-center gap-1 shrink-0"
          onClick={() => setCovered(!covered)}>
          {covered ? <><Eye size={16}/>Show words</> : <><EyeOff size={16}/>Hide words</>}
        </button>}
      </div>
      <DialogDescription aria-live="polite">
        {!rangeMode ? 'Tap words to add or remove them.'
          : choosingEnd ? 'Now tap the last word.'
          : 'Tap the first and last words of a phrase.'}
      </DialogDescription>
      <div className="overflow-y-auto overscroll-contain min-h-0 py-2 px-1">
        <div lang="ar" dir="rtl" className="flex flex-wrap gap-1.5 justify-center font-arabic text-[26px] sm:text-[30px]">
          {words?.map(({word, text}) => {
            if (text === '۞') return null
            const checked = rangeStart === null ? selected.includes(word) : word === rangeStart
            const masked = covered && !checked
            return <button key={word} type="button" aria-pressed={checked} disabled={saving}
              aria-label={masked ? 'Word ' + word : undefined}
              className="group min-w-10 px-1.5 leading-[1.85] rounded-lg border border-transparent hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary aria-pressed:bg-warning/15 aria-pressed:border-warning data-[masked=true]:border-dashed data-[masked=true]:border-muted-foreground/50"
              data-masked={masked}
              onClick={() => chooseWord(word)}>
              <span className={masked ? 'invisible group-hover:visible' : undefined}>{text}</span>
            </button>
          })}
        </div>
      </div>
      {failed && <p role="alert" className="text-destructive text-sm">Couldn’t save this mistake. Try again.</p>}
      <div className="flex items-center gap-2 border-t pt-3">
        {mistake && <Button variant="ghost" size="icon-lg" className="text-destructive" aria-label="Remove mistake"
          title="Remove mistake" disabled={saving} onClick={() => save(null)}><Trash2/></Button>}
        <Button variant={selected.length || choosingEnd ? 'outline' : 'default'} size="xl" className="flex-1 px-1 text-sm max-[350px]:text-xs"
          disabled={saving} onClick={() => save('ayah')}>{mistake && !positions && !selected.length && !choosingEnd ? 'Keep whole ayah' : 'Whole ayah'}</Button>
        {(!!selected.length || choosingEnd) && <Button size="xl" className="flex-1 px-1 text-sm max-[350px]:text-xs"
          disabled={saving || choosingEnd} onClick={() => save(selected)}>
          {choosingEnd ? 'Select end' : 'Save ' + wordCountLabel(selected.length)}
        </Button>}
      </div>
    </DialogContent>
  </Dialog>
}
