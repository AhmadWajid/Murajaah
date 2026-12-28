'use client'

import { useRef, useState } from 'react'
import { Eye, EyeOff, Flag, Trash2 } from 'lucide-react'
import { markedWords, wordCountLabel, type MistakeData, type Mistakes, type MistakeSelection } from '@/lib/mistakes'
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
  review?: boolean
  onOpen?: () => void
  onSaved: MistakeSaved
}

export default function MistakeButton({ surah, ayah, words, mistake, hidden, review, onOpen, onSaved }: Props) {
  const [open, setOpen] = useState(false)
  const [covered, setCovered] = useState(false)
  const [selected, setSelected] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const key = surah + ':' + ayah
  const positions = markedWords(mistake)
  const label = positions ? wordCountLabel(positions.length) : mistake ? 'Marked' : 'Mistake'
  const title = (mistake ? 'Edit mistake at ' : 'Mark mistake at ') + key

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
      setCovered(!!hidden)
      setFailed(false)
      onOpen?.()
    }
    setOpen(next)
  }}>
    <DialogTrigger asChild>
      <button type="button" data-flag data-marked={!!mistake} aria-label={title + (positions ? ', ' + label : '')}
        title={title} onClick={e => e.stopPropagation()}>
        <Flag size={17} fill={mistake ? 'currentColor' : 'none'}/>
        <span>{review ? label : 'Flag'}</span>
      </button>
    </DialogTrigger>
    <DialogContent showCloseButton={!saving} onOpenAutoFocus={e => { e.preventDefault(); heading.current?.focus() }}
      className="flex flex-col gap-3 bg-card rounded-2xl p-4 sm:p-5 sm:max-w-xl max-h-[90dvh] max-w-[calc(100%-1rem)] [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:grid [&>[data-slot=dialog-close]]:place-items-center [&>[data-slot=dialog-close]]:top-1.5 [&>[data-slot=dialog-close]]:right-1.5">
      <DialogTitle ref={heading} tabIndex={-1} className="outline-none leading-snug flex items-center gap-2">
        <Flag size={18} className="text-warning"/>Mistake · {key}
      </DialogTitle>
      <div className="flex items-center gap-2 justify-between">
        <DialogDescription>Tap the words you missed.</DialogDescription>
        {hidden && <button type="button" className="text-primary text-sm font-medium min-h-11 flex items-center gap-1 shrink-0"
          onClick={() => setCovered(!covered)}>
          {covered ? <><Eye size={16}/>Show words</> : <><EyeOff size={16}/>Hide words</>}
        </button>}
      </div>
      <div className="overflow-y-auto overscroll-contain min-h-0 py-2 px-1">
        <div lang="ar" dir="rtl" className="flex flex-wrap gap-1.5 justify-center font-arabic text-[26px] sm:text-[30px]">
          {words?.map(({word, text}) => {
            if (text === '۞') return null
            const checked = selected.includes(word)
            const masked = covered && !checked
            return <button key={word} type="button" aria-pressed={checked} disabled={saving}
              aria-label={masked ? 'Word ' + word : undefined}
              className="group min-w-10 px-1.5 leading-[1.85] rounded-lg border border-transparent hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary aria-pressed:bg-warning/15 aria-pressed:border-warning data-[masked=true]:border-dashed data-[masked=true]:border-muted-foreground/50"
              data-masked={masked}
              onClick={() => setSelected(prev => prev.includes(word) ? prev.filter(n => n !== word) : [...prev, word])}>
              <span className={masked ? 'invisible group-hover:visible' : undefined}>{text}</span>
            </button>
          })}
        </div>
      </div>
      {failed && <p role="alert" className="text-destructive text-sm">Couldn’t save this mistake. Try again.</p>}
      <div className="flex items-center gap-2 border-t pt-3">
        {mistake && <Button variant="ghost" size="icon-lg" className="text-destructive" aria-label="Remove mistake"
          title="Remove mistake" disabled={saving} onClick={() => save(null)}><Trash2/></Button>}
        <Button variant={selected.length ? 'outline' : 'default'} size="xl" className="flex-1 px-1 text-sm max-[350px]:text-xs"
          disabled={saving} onClick={() => save('ayah')}>{mistake && !positions && !selected.length ? 'Keep whole ayah' : 'Whole ayah'}</Button>
        {!!selected.length && <Button size="xl" className="flex-1 px-1 text-sm max-[350px]:text-xs" disabled={saving}
          onClick={() => save(selected)}>Save {wordCountLabel(selected.length)}</Button>}
      </div>
    </DialogContent>
  </Dialog>
}
