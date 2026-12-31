'use client'

import PracticeLink from './PracticeLink'
import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, Play, Search } from 'lucide-react'
import { getSurahName, getSurahNameArabic } from '@/lib/quran'
import { wordCountLabel, type MistakeData } from '@/lib/mistakes'
import { practiceSelection } from '@/lib/mistakePractice'
import { Button } from './ui/button'

const reference = (m: MistakeData) => m.surah + ':' + m.ayah
export const normalizeSearch = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\p{M}ـ\s’'-]/gu, '')
  .replace(/ٱ/g, 'ا').replace(/[٠-٩۰-۹]/g, ch => String(ch.charCodeAt(0) & 15))

export function matchesSurah(surah: number, search: string) {
  return String(surah) === search ||
    [getSurahName(surah), getSurahNameArabic(surah)].some(name => normalizeSearch(name).includes(search))
}

type GroupProps = {
  groups: MistakeData[][]
  current?: string
  expanded: number | null
  onExpand: (surah: number | null) => void
} & (
  | { jump: (surah: number, ayah: number) => void; search: string; selected?: never }
  | { selected: Set<string>; toggle: (marks: MistakeData[]) => void; search?: never }
)

export function MistakeGroups(props: GroupProps) {
  const { groups, current, search, selected, expanded, onExpand } = props
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    if (search) { el.scrollTop = 0; return }
    const group = el.querySelector('[aria-expanded="true"]')?.closest('section')
    if (!group) return
    const top = group.offsetTop
    const bottom = top + group.offsetHeight
    if (group.offsetHeight > el.clientHeight) {
      const active = group.querySelector<HTMLElement>('[aria-current="true"]')
      el.scrollTop = active ? Math.max(top, active.offsetTop - el.clientHeight / 2) : top
    } else if (top < el.scrollTop || bottom > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(top, bottom - el.clientHeight)
    }
  }, [expanded, current, search])

  return <div ref={list} className="relative min-h-28 scroll-pt-14 overflow-y-auto overscroll-contain divide-y [scrollbar-width:thin]">
    {groups.map(group => {
      const surah = group[0].surah
      const name = getSurahName(surah)
      const open = !!search || expanded === surah
      const picked = selected ? group.filter(m => selected.has(reference(m))).length : 0
      const heading = <>
        {!selected && <span className="index-number">{surah}</span>}
        <span className="truncate font-semibold">{name}</span>
        <span className="ml-auto text-xs text-muted-foreground shrink-0">
          {picked ? picked + ' of ' + group.length : group.length + (group.length === 1 ? ' ayah' : ' ayahs')}
        </span>
      </>
      return <section key={surah} aria-label={name}>
        <div className="sticky top-0 z-10 bg-card flex items-center">
          {selected && <label className="grid place-items-center size-11 shrink-0 cursor-pointer">
            <input type="checkbox" aria-label={'Select all in ' + name} checked={picked === group.length}
              ref={el => { if (el) el.indeterminate = picked > 0 && picked < group.length }}
              className="size-[18px] accent-primary cursor-pointer" onChange={() => props.toggle(group)}/>
          </label>}
          {search ? <h4 className="flex flex-1 items-center gap-2.5 p-2">{heading}</h4> :
            <button aria-expanded={open} onClick={() => onExpand(open ? null : surah)}
              className="flex flex-1 min-w-0 items-center gap-2.5 px-2 min-h-13 rounded-lg hover:bg-muted aria-expanded:text-primary">
              {heading}<ChevronDown size={16} className={open ? 'rotate-180' : ''}/>
            </button>}
        </div>
        {open && <div className="pb-2 px-1">
          <div className="grid gap-1.5 grid-cols-[repeat(auto-fill,minmax(56px,1fr))]">
            {group.map(m => {
              const scope = m.wordPositions ? wordCountLabel(m.wordPositions.length) : 'Whole ayah'
              const label = name + ' ' + reference(m) + ', ' + scope
              return <button key={m.ayah} aria-label={label} title={label}
                aria-current={selected ? undefined : reference(m) === current}
                aria-pressed={selected?.has(reference(m))}
                onClick={() => selected ? props.toggle([m]) : props.jump(m.surah, m.ayah)}
                className="flex flex-col justify-center items-center min-h-11 py-1 rounded-lg font-semibold tabular-nums bg-muted text-primary hover:bg-secondary aria-current:bg-primary aria-current:text-primary-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                {m.ayah}
                {m.wordPositions && <span className="text-[11px] font-normal">{scope}</span>}
              </button>
            })}
          </div>
          {!selected && !search && groups.length > 1 &&
            <PracticeLink href={'/quran?mistakes=all&surah=' + surah} aria-label={'Practice only ' + name}
              className="flex min-h-11 items-center justify-center gap-1.5 text-xs font-semibold text-primary mt-1 rounded-lg hover:bg-secondary">
              <Play size={14}/>Practice {name}
            </PracticeLink>}
        </div>}
      </section>
    })}
    {!groups.length && <p role="status" className="p-2 text-muted-foreground">No matching marked ayahs.</p>}
  </div>
}

export function PracticePicker({ groups, initialSurah, cancel }: {
  groups: MistakeData[][]; initialSurah?: number | null; cancel: () => void
}) {
  const [expanded, setExpanded] = useState(initialSurah === undefined && groups.length === 1 ? groups[0][0].surah : initialSurah ?? null)
  const [selected, setSelected] = useState(new Set<string>())
  const [query, setQuery] = useState('')
  const search = normalizeSearch(query)
  const shown = search ? groups.filter(group => matchesSurah(group[0].surah, search)) : groups
  const pick = practiceSelection(groups, selected)
  const count = groups.flat().filter(m => selected.has(reference(m))).length

  function toggle(marks: MistakeData[]) {
    const next = new Set(selected)
    const remove = marks.every(m => selected.has(reference(m)))
    for (const m of marks) {
      if (remove) next.delete(reference(m))
      else next.add(reference(m))
    }
    setSelected(next)
  }

  return <>
    <p className="text-sm text-muted-foreground px-1 py-1">Check a surah or open it to pick ayahs.</p>
    {groups.length > 6 && <label className="flex items-center gap-2 rounded-lg border px-3 h-11 shrink-0 focus-within:ring-2 focus-within:ring-primary/20">
      <Search size={16} className="text-muted-foreground"/>
      <input type="search" aria-label="Filter surahs" placeholder="Find a surah" value={query}
        className="min-w-0 flex-1 text-base lg:text-sm" onChange={e => setQuery(e.target.value)}/>
    </label>}
    <MistakeGroups groups={shown} selected={selected} toggle={toggle} expanded={expanded} onExpand={setExpanded}/>
    <div className="flex gap-2 shrink-0 border-t pt-3">
      <Button size="xl" variant="ghost" className="px-3" onClick={cancel}>Cancel</Button>
      {pick ? <Button size="xl" className="flex-1 px-2 text-sm" asChild>
        <PracticeLink href={'/quran?mistakes=all&pick=' + pick}>Practice {count} {count === 1 ? 'ayah' : 'ayahs'}</PracticeLink>
      </Button> : <Button size="xl" className="flex-1" disabled>Practice</Button>}
    </div>
  </>
}
