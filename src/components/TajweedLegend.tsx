'use client'

import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useTajweedFocus } from './TajweedFocus'
import { TAJWEED_TOPICS } from './TajweedPalette'

export const topicNames: Record<string, string> = {
  'tafkheem-tarqeeq': 'Heavy & light', 'letter-relations': 'Letter relations',
  'noon-tanween': 'Noon & tanween', 'meem-sakinah': 'Meem sakinah',
  mushaddadatan: 'Ghunnah', madd: 'Madd', wasl: 'Wasl',
  waqf: 'Waqf', hams: 'Hams', qalqalah: 'Qalqalah',
}

export default function TajweedLegend({close}: {close: () => void}) {
  const { topic, select } = useTajweedFocus()
  const [expanded, setExpanded] = useState('')
  function choose(id: string) {
    select(id)
    close()
  }
  return <>
    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-muted mx-4 mb-2 text-sm font-medium">
      {[['', 'All colors'], ['none', 'No colors']].map(([id, label]) =>
        <button key={id} onClick={() => choose(id)} aria-pressed={topic === id}
          className="rounded-lg py-2 text-muted-foreground hover:text-primary aria-pressed:text-primary aria-pressed:bg-card aria-pressed:shadow-sm">{label}</button>
      )}
    </div>
    <div className="overflow-y-auto overscroll-contain px-3 pb-3">
      <p className="text-xs text-muted-foreground px-2 py-2">Or focus on one rule</p>
      {TAJWEED_TOPICS.map(({id, color, arabicName, description}) => (
        <div key={id}>
          <div className={`flex items-center rounded-lg ${topic === id ? 'bg-secondary' : ''}`}>
            <button className="flex items-center gap-2.5 grow text-left text-sm py-1 px-2 hover:bg-muted rounded-lg"
              aria-pressed={topic === id} onClick={() => choose(id)}>
              {topic === id ? <Check size={14} style={{color}}/> : <span className="size-3 rounded-full" style={{background:color}}/>}
              {topicNames[id]}
              <span lang="ar" dir="rtl" className="font-arabic ml-auto text-lg text-muted-foreground">{arabicName}</span>
            </button>
            <button aria-expanded={expanded === id} aria-label={'About '+topicNames[id]}
              className="size-9 rounded-lg grid place-items-center hover:bg-muted text-muted-foreground aria-expanded:rotate-180"
              onClick={() => setExpanded(expanded === id ? '' : id)}><ChevronDown size={15}/></button>
          </div>
          {expanded === id && <p className="text-sm leading-relaxed text-muted-foreground pl-7 pr-2 pb-3">{description}</p>}
        </div>
      ))}
    </div>
  </>
}
