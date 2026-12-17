'use client'

import { useEffect, useState } from 'react'
import { Check, Search, Star } from 'lucide-react'
import { RECITER_GROUPS, RECITERS, getReciterById } from '@/lib/recitations'
import { loadFavoriteReciters, toggleFavoriteReciter } from '@/lib/storageService'
import * as local from '@/lib/storage'

const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '')

export default function ReciterPicker({selected, choose}: {selected: string; choose: (id: string) => void}) {
  const [query, setQuery] = useState('')
  const [favorites, setFavorites] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    loadFavoriteReciters().catch(() => local.loadFavoriteReciters()).then(setFavorites)
  }, [])

  async function favorite(id: string) {
    setSaving(true)
    try {
      setFavorites(await toggleFavoriteReciter(id).catch(() => local.toggleFavoriteReciter(id)))
    } finally {
      setSaving(false)
    }
  }

  const current = getReciterById(selected)
  const search = normalize(query)
  const groups = [
    {labelEn: 'Current', reciters: [current]},
    {labelEn: 'Favorites', reciters: RECITERS.filter(r => favorites.includes(r.id) && r.id !== current.id)},
    ...RECITER_GROUPS.map(group => ({
      labelEn: group.labelEn,
      reciters: group.reciters.filter(r => !favorites.includes(r.id) && r.id !== current.id),
    })),
  ].map(group => ({
    ...group,
    reciters: group.reciters.filter(r => normalize(r.englishName).includes(search) || normalize(r.name).includes(search)),
  }))

  return <>
    <label className="mx-4 flex gap-2 items-center border rounded-lg px-3 focus-within:border-primary">
      <Search size={16} className="text-muted-foreground"/>
      <input type="search" placeholder="Search in English or Arabic" aria-label="Search reciters"
        className="w-full h-10 outline-none text-sm" value={query} onChange={e => setQuery(e.target.value)}/>
    </label>
    <div key={query} className="px-3 py-2 mt-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
      {groups.every(g => !g.reciters.length) && <p role="status" className="text-muted-foreground text-sm text-center py-5">No reciters found</p>}
      {groups.map(({labelEn, reciters}) => reciters.length > 0 && <section key={labelEn}>
        <h4 className="text-xs font-medium text-muted-foreground px-2 py-1.5">{labelEn}</h4>
        {reciters.map(r => {
          const active = r.id === current.id
          const starred = favorites.includes(r.id)
          return <div key={r.id} className={`flex items-center rounded-lg ${active ? 'bg-secondary text-primary' : 'hover:bg-muted'}`}>
            <button className="flex items-center gap-2 flex-1 text-left py-1.5 px-2 text-sm font-medium"
              onClick={() => choose(r.id)} aria-pressed={active}>
              <span>{r.englishName}<span lang="ar" dir="rtl" className="block font-arabic text-base text-muted-foreground">{r.name}</span></span>
              {active && <Check size={16} className="ml-auto shrink-0"/>}
            </button>
            <button className="grid place-items-center size-10 shrink-0 text-muted-foreground hover:text-primary aria-pressed:text-primary"
              disabled={saving} aria-pressed={starred} aria-label={'Favorite '+r.englishName} onClick={() => favorite(r.id)}>
              <Star size={17} fill={starred ? 'currentColor' : 'none'}/>
            </button>
          </div>
        })}
      </section>)}
    </div>
    <details className="border-t text-xs text-muted-foreground px-5 py-3 overflow-y-auto shrink-0 max-h-32">
      <summary className="cursor-pointer font-medium">Playback shortcuts</summary>
      <p className="leading-5 mt-2">Play an ayah to change speed or loop a passage. Space pauses and resumes. Esc stops playback. Use ← → to seek 10 seconds and ↑ ↓ for volume.</p>
      <p className="leading-5">Use M or [ and ] to mark a loop. C clears the markers.</p>
    </details>
  </>
}
