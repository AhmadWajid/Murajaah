'use client'

import Link from 'next/link'
import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Flag, Search } from 'lucide-react'
import { getSurahName, getSurahNameArabic } from '@/lib/quran'
import { wordCountLabel, type MistakeData } from '@/lib/mistakes'
import { practiceQueue } from '@/lib/mistakePractice'

const reference = (m: MistakeData) => m.surah + ':' + m.ayah
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\p{M}ـ\s’'-]/gu, '')
  .replace(/ٱ/g, 'ا').replace(/[٠-٩۰-۹]/g, ch => String(ch.charCodeAt(0) & 15))

export default function ReaderMistakes({ ordered, current, jump }: {
  ordered: MistakeData[]
  current: string
  jump: (surah: number, ayah: number) => void
}) {
  const [query, setQuery] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const { marks, index } = practiceQueue(ordered, current, 0)
  const start = marks[index]
  const count = marks.length
  const search = normalize(query)
  const results = !search ? marks : marks.filter(m =>
    reference(m).startsWith(search) || String(m.ayah) === search ||
    [getSurahName(m.surah), getSurahNameArabic(m.surah)].some(name => normalize(name).includes(search)))
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const row = el.querySelector<HTMLElement>('[data-start]')
    el.scrollTop = !search && row ? Math.max(0, row.offsetTop - el.clientHeight / 3) : 0
  }, [search, start])

  if (!start) return <p className="p-4 text-sm text-muted-foreground">No marked ayahs yet.</p>
  const previous = marks[(index + count - 1) % count]
  const next = reference(start) === current ? marks[(index + 1) % count] : start
  return <div className="flex flex-col min-h-0 overflow-y-auto overscroll-contain p-3 gap-3 text-sm">
    {previous !== next && <div className="grid grid-cols-2 gap-2">
      {[previous, next].map((m, i) => <button key={reference(m)} onClick={() => jump(m.surah, m.ayah)}
        aria-label={(i ? 'Next' : 'Previous') + ' mistake, ' + reference(m)}
        className="flex items-center justify-between gap-1 px-2.5 py-2 text-primary rounded-xl bg-secondary hover:bg-primary/15">
        {!i && <ChevronLeft size={17}/>}
        <span className="flex-1 text-center">
          <span className="block text-xs text-muted-foreground">{i ? 'Next' : 'Previous'}</span>
          <span className="font-semibold tabular-nums">{reference(m)}</span>
        </span>
        {!!i && <ChevronRight size={17}/>}
      </button>)}
    </div>}
    <div className="flex items-center justify-between px-1 text-xs font-semibold text-muted-foreground">
      <span>Marked ayahs · {count}</span>
      <Link href={'/quran?mistakes=' + reference(start)} className="flex gap-1.5 items-center min-h-9 text-primary hover:underline">
        <Flag size={14}/>Practice all
      </Link>
    </div>
    {count > 5 && <label className="flex items-center gap-2 rounded-lg border px-3 h-11 shrink-0 focus-within:ring-2 focus-within:ring-primary/20">
      <Search size={16} className="text-muted-foreground"/>
      <input type="search" aria-label="Search marked ayahs" placeholder="Surah or ayah, e.g. 33:55"
        className="min-w-0 flex-1 text-base lg:text-sm" value={query} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && results.length) {
            e.preventDefault()
            jump(results[0].surah, results[0].ayah)
          }
          if (e.key === 'Escape' && query) { e.preventDefault(); e.stopPropagation(); setQuery('') }
        }}/>
    </label>}
    <div ref={list} className="relative min-h-16 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
      {results.map(m => <button key={reference(m)} aria-current={reference(m) === current} data-start={m === start || undefined}
        onClick={() => jump(m.surah, m.ayah)}
        className="w-full flex items-center gap-2 px-2.5 py-3 rounded-xl text-left hover:bg-muted aria-current:bg-secondary aria-current:text-primary">
        <span className="text-primary font-semibold tabular-nums">{reference(m)}</span>
        <span className="truncate font-medium">{getSurahName(m.surah)}</span>
        <span className="ml-auto text-xs text-muted-foreground shrink-0">{m.wordPositions ? wordCountLabel(m.wordPositions.length) : 'Whole ayah'}</span>
        <ChevronRight size={14} className="text-muted-foreground shrink-0"/>
      </button>)}
      {!results.length && <p role="status" className="p-2 text-muted-foreground">No matching marked ayahs.</p>}
    </div>
  </div>
}
