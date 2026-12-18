'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { formatAyahRange } from '@/lib/quran'
import { calculateReviewInterval, elapsedReviewDays, getReviewSettings, REVIEW_SETTINGS_EVENT } from '@/lib/reviewAlgorithms'
import { getTodayISODate, getUserTimeZone } from '@/lib/utils'
import type { MemorizationItem } from '@/lib/spacedRepetition'

const choices = [
  ['easy', 'Easy', 'I recited it fluently without help'],
  ['medium', 'Medium', 'I recalled it unaided with effort'],
  ['hard', 'Hard', 'I needed help or forgot'],
] as const

export default function ReviewRatingDialog({ item, items, onClose, onSubmit, quick }: {
  item: MemorizationItem
  items: MemorizationItem[]
  onClose: () => void
  onSubmit: (updated: MemorizationItem) => void | Promise<void>
  quick?: boolean
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [today, setToday] = useState(getTodayISODate)
  const [settings, setSettings] = useState(getReviewSettings)
  useEffect(() => {
    const refresh = () => { setToday(getTodayISODate()); setSettings(getReviewSettings()) }
    const timer = window.setInterval(() => setToday(getTodayISODate()), 15000)
    window.addEventListener(REVIEW_SETTINGS_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener(REVIEW_SETTINGS_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])
  const zone = getUserTimeZone()
  const options = choices.map(([rating, label, hint]) => ({
    rating, label, hint, updated: calculateReviewInterval(item, rating, settings, zone, undefined, items),
  }))
  const sameDate = options.every(option => option.updated.nextReview === options[0].updated.nextReview)
  const practice = item.reviewCount > 0 && item.nextReview > today
  const broughtForward = practice && item.nextReview > options[0].updated.nextReview
  function dateLabel(date: string) {
    const days = elapsedReviewDays(today, date, zone)
    return days === 1 ? 'Tomorrow' : 'In '+days+' days'
  }

  async function rate(updated: MemorizationItem) {
    if (getTodayISODate() !== today) { setToday(getTodayISODate()); return }
    if (saving) return
    setSaving(true)
    setFailed(false)
    try {
      await onSubmit(updated)
      onClose()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose() }}>
    <DialogContent className="bg-card rounded-2xl sm:max-w-md p-5 gap-3 max-h-[90dvh] overflow-y-auto [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:grid [&>[data-slot=dialog-close]]:place-items-center [&>[data-slot=dialog-close]]:top-2 [&>[data-slot=dialog-close]]:right-2"
      showCloseButton={!saving} onOpenAutoFocus={e => { e.preventDefault(); heading.current?.focus() }}>
      <DialogTitle ref={heading} tabIndex={-1} className="pr-7 outline-none leading-snug">How did it go?</DialogTitle>
      <DialogDescription>
        {formatAyahRange(item.surah, item.ayahStart, item.ayahEnd)}
        {broughtForward ? ' · Extra practice. Your pace brings the old date forward.'
          : sameDate ? ' · Next review '+dateLabel(options[0].updated.nextReview).toLowerCase()
          : practice ? ' · Extra practice. Easy and Medium keep your scheduled date.'
          : ' · Rate your recitation from memory.'}
      </DialogDescription>
      {options.map(({rating, label, hint, updated}) =>
        <button key={rating} onClick={() => rate(updated)} disabled={saving}
          className="flex items-center gap-2 justify-between text-left rounded-xl border p-3 hover:border-primary hover:bg-secondary disabled:opacity-60">
          <span className="text-sm font-semibold">{label}<span className="block font-normal text-xs text-muted-foreground mt-1">{hint}</span></span>
          {!sameDate && <span className="text-sm text-primary font-medium shrink-0">{dateLabel(updated.nextReview)}<span className="block text-right text-xs text-muted-foreground">{new Date(updated.nextReview+'T12:00:00').toLocaleDateString(undefined, {month:'short', day:'numeric'})}</span></span>}
        </button>)}
      {failed && <p role="alert" className="text-sm text-destructive">Couldn’t save your rating. Try again.</p>}
      {quick && <Link className="text-sm font-medium text-center py-2 text-primary hover:underline"
        href={'/quran?review='+encodeURIComponent(item.id)}>Read passage first</Link>}
    </DialogContent>
  </Dialog>
}
