'use client'

import PracticeLink from './PracticeLink'
import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ListChecks, Play, Search, X } from 'lucide-react'
import { matchesSurah, MistakeGroups, normalizeSearch, PracticePicker } from './MistakeGroups'
import { groupMistakesBySurah, type MistakeData } from '@/lib/mistakes'
import { practiceQueue } from '@/lib/mistakePractice'

const reference = (m: MistakeData) => m.surah + ':' + m.ayah
export default function ReaderMistakes({ ordered, current, jump }: {
  ordered: MistakeData[]
  current: string
  jump: (surah: number, ayah: number) => void
}) {
  const [query, setQuery] = useState<string | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [openGroup, setOpenGroup] = useState<{ current: string; surah: number | null }>()
  const searchButton = useRef<HTMLButtonElement>(null)
  const { marks, index } = practiceQueue(ordered, current, 0)
  const start = marks[index]
  const count = marks.length
  const search = normalizeSearch(query ?? '')
  const results = !search ? marks : marks.filter(m =>
    reference(m).startsWith(search) || String(m.ayah) === search ||
    matchesSurah(m.surah, search))
  const groups = Object.values(groupMistakesBySurah(results))
  const expanded = openGroup?.current === current ? openGroup.surah
    : groups.length === 1 ? groups[0][0].surah : Number(current.split(':')[0])

  function closeSearch() {
    setQuery(null)
    requestAnimationFrame(() => searchButton.current?.focus())
  }

  if (!start) return <p className="p-4 text-sm text-muted-foreground">No marked ayahs yet.</p>
  const previous = marks[(index + count - 1) % count]
  const next = reference(start) === current ? marks[(index + 1) % count] : start
  const layout = 'flex flex-col min-h-0 overflow-y-auto overscroll-contain p-3 gap-1.5 text-sm'
  if (choosing) return <div className={layout}>
    <PracticePicker groups={groups} initialSurah={expanded} cancel={() => setChoosing(false)}/>
  </div>
  return <div className={layout}>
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
    {query === null ? <div className="flex items-center gap-1 pl-1 text-xs font-semibold text-muted-foreground">
      <PracticeLink href={'/quran?mistakes=' + reference(start)} className="flex gap-1.5 items-center min-h-11 px-1 mr-auto text-primary hover:underline">
        <Play size={14}/>{count === 1 ? 'Practice' : 'Practice all'}
      </PracticeLink>
      {count > 1 && <button className="reader-tool text-primary min-h-11" onClick={() => setChoosing(true)}>
        <ListChecks size={16}/>Select
      </button>}
      {count > 5 && <button ref={searchButton} className="reader-tool size-11" aria-label="Search marked ayahs"
        onClick={() => setQuery('')}><Search size={17}/></button>}
    </div> : <div className="flex items-center gap-2 rounded-lg border pl-3 h-11 shrink-0 focus-within:ring-2 focus-within:ring-primary/20">
      <Search size={16} className="text-muted-foreground"/>
      <input autoFocus type="search" aria-label="Search marked ayahs" placeholder="Surah or ayah, e.g. 33:55"
        className="min-w-0 flex-1 text-base lg:text-sm" value={query} onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && results.length) {
            e.preventDefault()
            jump(results[0].surah, results[0].ayah)
          }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSearch() }
        }}/>
      <button aria-label="Close search" className="reader-tool size-11" onClick={closeSearch}><X size={16}/></button>
    </div>}
    <MistakeGroups groups={groups} current={current} search={search} jump={jump}
      expanded={expanded} onExpand={surah => setOpenGroup({ current, surah })}/>
  </div>
}
