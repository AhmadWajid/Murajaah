'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { formatAyahRange } from '@/lib/quran'
import { getReviewSettings, previewIntervals } from '@/lib/reviewAlgorithms'
import type { MemorizationItem, ReviewRating } from '@/lib/spacedRepetition'

const choices = [
  ['easy', 'Easy', 'I remembered it clearly'],
  ['medium', 'Medium', 'I recalled it with effort'],
  ['hard', 'Hard', 'I needed help or forgot'],
] as const

export default function ReviewRatingDialog({ item, onClose, onSubmit, quick }: {
  item: MemorizationItem
  onClose: () => void
  onSubmit: (rating: ReviewRating) => void | Promise<void>
  quick?: boolean
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const intervals = previewIntervals(item, getReviewSettings())

  async function rate(rating: ReviewRating) {
    if (saving) return
    setSaving(true)
    setFailed(false)
    try {
      await onSubmit(rating)
      onClose()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose() }}>
    <DialogContent className="bg-card rounded-2xl sm:max-w-md p-5 gap-3 max-h-[90dvh] overflow-y-auto"
      showCloseButton={!saving} onOpenAutoFocus={e => { e.preventDefault(); heading.current?.focus() }}>
      <DialogTitle ref={heading} tabIndex={-1} className="pr-7 outline-none leading-snug">How did you recall it?</DialogTitle>
      <DialogDescription>{formatAyahRange(item.surah, item.ayahStart, item.ayahEnd)} · Choose a rating to schedule your next review.</DialogDescription>
      {choices.map(([rating, label, hint]) =>
        <button key={rating} onClick={() => rate(rating)} disabled={saving}
          className="flex items-center gap-2 justify-between text-left rounded-xl border p-3 hover:border-primary hover:bg-secondary disabled:opacity-60">
          <span className="text-sm font-semibold">{label}<span className="block font-normal text-xs text-muted-foreground mt-1">{hint}</span></span>
          <span className="text-sm text-primary font-medium shrink-0">{intervals[rating] === 1 ? 'Tomorrow' : 'In '+intervals[rating]+' days'}</span>
        </button>)}
      {failed && <p role="alert" className="text-sm text-destructive">Couldn’t save your rating. Try again.</p>}
      {quick && <Link className="text-sm font-medium text-center py-2 text-primary hover:underline"
        href={'/quran?review='+encodeURIComponent(item.id)}>Read passage first</Link>}
    </DialogContent>
  </Dialog>
}
