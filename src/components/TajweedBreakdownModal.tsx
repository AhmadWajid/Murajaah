'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import StudyDialog from './StudyDialog'
import styles from './StudyDialog.module.css'
import { TOPIC_COLORS } from '@/lib/tajweed/colors'
import { ColoredText } from './ColoredText'
import { WordPronunciation } from './WordPronunciation'
import { soundGroups } from '@/lib/tajweed/soundGroups'
import { consonants, qualities } from '@/lib/tajweed/sifat'
import { intersects, letterMarks, locationLabel, studyGuide, type Breakdown, type Example } from '@/lib/tajweed/study'

function RuleGroup({ examples, active, onSelect, expanded }: {
  expanded: boolean;
  examples: Example[]; active?: Example; onSelect: (example: Example) => void
}) {
  const rule = examples[0].item
  const color = TOPIC_COLORS[rule.topicId]
  return <details open={expanded} className="group/rule">
    <summary className="flex items-center gap-3 cursor-pointer py-4 list-none hover:text-primary">
      <span className="size-2.5 shrink-0 rounded-full" style={{backgroundColor: color}}/>
      <span className="font-semibold flex-1 text-[15px] leading-snug">{rule.hukumLabelEn}</span>
      <span className="text-xs tabular-nums text-muted-foreground">{examples.length}</span>
      <ChevronDown size={17} className="text-muted-foreground group-open/rule:rotate-180"/>
    </summary>
    <div className="pb-4 pl-5">
      <p className="text-sm leading-relaxed">{rule.ruleLabelEn}</p>
      <div className="flex flex-wrap gap-2 mt-3" dir="rtl">
      {examples.map((example, i) => {
        const { item, words } = example
        const sample = words.map(w => w.text).join(' ')
        const selected = active === example
        return <button key={item.start + '-' + item.end} aria-pressed={selected}
          aria-label={`${locationLabel(words)} · ${sample} · ${item.hukumLabelEn} · ${i + 1} of ${examples.length}`}
          onClick={() => onSelect(example)}
          className="min-w-[66px] max-w-full rounded-xl border flex flex-col items-center px-2 pt-1 pb-1.5 hover:shadow-sm transition-colors"
          style={{borderColor: selected ? color : 'var(--border)', backgroundColor: selected ? color+'14' : 'var(--card)'}}>
          <span className="text-[26px] leading-[1.8]">
            <ColoredText text={sample} marks={[item]} offset={words[0].start} emphasize />
          </span>
          <span dir="ltr" className="text-xs font-medium tabular-nums text-muted-foreground">{locationLabel(words)}</span>
        </button>
      })}
      </div>
      <details dir="rtl" lang="ar" className="mt-2 text-muted-foreground group">
        <summary className="flex w-fit items-center gap-1 cursor-pointer list-none font-arabic text-lg hover:text-primary">
          {rule.hukumLabel}<ChevronDown className="group-open:rotate-180" size={14}/>
        </summary>
        <p className="font-arabic text-lg leading-relaxed text-foreground mt-1">{rule.ruleLabel}</p>
      </details>
    </div>
  </details>
}

type WordMeanings = Record<number, string>
function StudyPanel({ data, initialWord, meanings }: {data: Breakdown; initialWord?: number; meanings?: WordMeanings}) {
  const guide = useMemo(() => studyGuide(data), [data])
  const { words, examples, total } = guide
  const [tab, setTab] = useState(initialWord === undefined ? 0 : 1)
  const first = words.find(w => w.number)?.index ?? 0
  const [index, setIndex] = useState(initialWord !== undefined && words[initialWord]?.number ? initialWord : first)
  const [filter, setFilter] = useState<number | undefined>(initialWord !== undefined && words[initialWord]?.number ? initialWord : undefined)
  const [active, setActive] = useState<Example>()
  const [step, setStep] = useState<number>()
  const sounds = useMemo(() => soundGroups(data.pronunciation[index]), [data, index])
  const range = step === undefined ? undefined : sounds[step]?.range
  const [selected, setSelected] = useState('')
  const passage = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const letters = consonants(data.text)
  const letter = selected || letters[0]
  const matches = filter === undefined ? examples : examples.filter(e => intersects(words[filter], e.item))
  const groups = new Map<string, Example[]>()
  for (const example of matches) {
    const key = example.item.ruleId
    const group = groups.get(key) ?? []
    group.push(example)
    groups.set(key, group)
  }
  const soundMarks = (step === undefined ? sounds.flatMap(s => s.marks) : range ? [range] : [])
    .map(r => ({...r, start: words[index].start + r.start, end: words[index].start + r.end}))
  const marks = tab === 1 ? soundMarks
    : tab === 2 ? letterMarks(data.text, letter) : tab === 0 && active ? [active.item] : guide.marks
  const focus = tab === 1 ? index : tab === 0 ? (active?.words[0].index ?? filter) : undefined

  // Move only the verse strip, keeping the rule list and the reader behind it still.
  useLayoutEffect(() => {
    const container = passage.current
    const target = container?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!container) return
    if (!target) { container.scrollTop = 0; return }
    const keepVisible = () => {
      const top = target.offsetTop
      const bottom = top + target.offsetHeight
      if (top < container.scrollTop || bottom > container.scrollTop + container.clientHeight) {
        container.scrollTop = top - 4
      }
    }
    keepVisible()
    const observer = new ResizeObserver(keepVisible)
    observer.observe(container)
    observer.observe(target)
    return () => observer.disconnect()
  }, [focus, tab, active, letter, step])

  useLayoutEffect(() => {
    if (tab !== 1 || step === undefined || !body.current) return
    const row = body.current.querySelector<HTMLElement>('[aria-expanded="true"]')?.closest('li')
    if (!row) return
    const bounds = body.current.getBoundingClientRect()
    const item = row.getBoundingClientRect()
    if (item.top < bounds.top || item.height > bounds.height) body.current.scrollTop += item.top - bounds.top
    else if (item.bottom > bounds.bottom) body.current.scrollTop += item.bottom - bounds.bottom
  }, [step, tab])

  function chooseWord(i: number) {
    setStep(undefined)
    setIndex(i)
    setActive(undefined)
    if (tab !== 2) setFilter(tab === 0 && filter === i ? undefined : i)
    if (tab === 2) setSelected(consonants(words[i].text)[0] ?? '')
    if (body.current) body.current.scrollTop = 0
  }

  function chooseExample(example: Example) {
    setActive(active === example ? undefined : example)
    setStep(undefined)
    setIndex(filter ?? example.words[0].index)
  }

  return <div className={styles.split}>
    <div className={styles.words}>
      <div dir="rtl" role="group" aria-label="Ayah words" ref={passage}
        className="relative flex flex-wrap justify-start gap-x-0.5 gap-y-1 min-h-0 overflow-y-auto overscroll-contain snap-y snap-proximity scroll-py-1 [scrollbar-width:thin] py-1">
        {words.map(word => {
          if (!word.number) return <span className="font-arabic text-2xl" key={word.index}>{word.text}</span>
          const lit = tab === 2 ? marks.some(mark => intersects(word, mark))
            : tab === 0 && active ? intersects(word, active.item) : focus === word.index
          const color = tab === 0 && active && lit ? TOPIC_COLORS[active.item.topicId] : undefined
          return <button key={word.index} aria-pressed={lit} aria-label={`Word ${word.number} · ${word.text}`}
            onClick={() => chooseWord(word.index)}
            className="snap-start flex flex-col items-center rounded-lg px-1.5 py-1 text-[24px] sm:text-[28px] leading-[1.8] hover:bg-muted aria-pressed:bg-secondary aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-primary/40"
            style={color ? {backgroundColor: color+'0c', boxShadow: 'inset 0 0 0 1px '+color+'77'}
              : tab === 1 && lit ? {backgroundColor: 'var(--card)'} : undefined}>
            <ColoredText text={word.text} offset={word.start} marks={marks} sounds={tab === 1 && lit} emphasize={tab === 2 || (tab === 0 && !!active) || (tab === 1 && !!range)}/>

          </button>
        })}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs min-h-8 mt-1 text-muted-foreground shrink-0" aria-live="polite">
        {tab === 0 ? <>
          <span className="truncate" style={{color: active && TOPIC_COLORS[active.item.topicId]}}>
            {active ? locationLabel(active.words)+' · '+active.item.hukumLabelEn
              : filter === undefined ? 'Choose a word to see its rules.' : 'Word '+words[filter].number+' · '+matches.length+(matches.length === 1 ? ' match' : ' matches')}
          </span>
          {(active || filter !== undefined) && <button className="flex items-center gap-1 shrink-0 text-primary font-semibold py-1"
            onClick={() => {setActive(undefined); setFilter(undefined)}}><X size={13}/>Show all</button>}
        </> : tab === 1 ? <span>Word {words[index].number} of {total} · {step === undefined ? meanings?.[words[index].number!] || 'Tap a sound for details' : sounds[step].name}</span>
          : <span>Choose a letter below to find it in the ayah.</span>}
      </div>
    </div>
    <div className={styles.detail}>
    <div className="grid grid-cols-3 p-1 rounded-xl bg-muted mx-4 my-3 shrink-0">
      {['Ayah rules', 'Word sounds', 'Letters'].map((title, i) => (
        <button key={title} aria-pressed={tab === i} onClick={() => setTab(i)}
          className="min-h-11 rounded-lg text-xs sm:text-sm font-semibold text-muted-foreground hover:text-primary aria-pressed:shadow-sm aria-pressed:bg-card aria-pressed:text-primary">{title}</button>
      ))}
    </div>
    <div ref={body} className={styles.rules+' divide-y'} key={tab}>
      {tab === 1 ? <WordPronunciation groups={sounds} selected={step} onChange={setStep} />
        : tab === 2 ? <>
          <div className="flex flex-wrap gap-1.5 py-3" dir="rtl">
            {letters.map(value => <button className="font-arabic text-xl size-10 rounded-lg border aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              aria-pressed={value === letter} key={value} onClick={() => setSelected(value)}>{value}</button>)}
          </div>
          {letter && qualities(letter).map(([name, ar, detail]) => (
            <div key={name} className="py-3">
              <div className="flex justify-between items-center text-sm font-semibold">{name}<span dir="rtl" className="text-xl font-arabic">{ar}</span></div>
              <p className="text-sm text-muted-foreground">{detail}</p>
            </div>
          ))}
        </> : groups.size === 0 ? <div className="py-6 text-sm text-center">
          <p>No color rules here. You can still study the pronunciation.</p>
          <button className="text-primary font-semibold mt-2" onClick={() => setTab(1)}>View word sounds</button>
        </div> : Array.from(groups, ([id, entries], i) =>
          <RuleGroup key={id+'-'+filter} expanded={i === 0 || filter !== undefined} examples={entries} active={active} onSelect={chooseExample} />)}
    </div>
    <p className="text-[11px] sm:text-xs text-muted-foreground border-t py-2.5 px-4 sm:px-6">
      {tab === 2 ? 'Consonants in isolation · Hamza forms grouped as ء' : tab === 1 ? 'Hafs via al-Shatibiyyah · Stop at ayah end · Quran Lab' : 'Quranpedia · Quran Lab · Murajaah reading cues'}
    </p>
    </div>
  </div>
}

export function TajweedBreakdownModal({ surah, ayah, onClose, initialWord, meanings }: {
  meanings?: WordMeanings
  initialWord?: number
  surah: number
  ayah: number
  onClose: () => void
}) {
  const [attempt, retry] = useState(0)
  const request = `${surah}:${ayah}:${attempt}`
  const [result, setResult] = useState<{ request: string; data?: Breakdown; failed?: boolean }>()
  const { data, failed } = result?.request === request ? result : {}

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/tajweed-engine?action=breakdown&surah=${surah}&ayah=${ayah}`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Could not load Tajweed')
        return response.json()
      })
      .then(data => { if (!controller.signal.aborted) setResult({request, data}) })
      .catch(() => { if (!controller.signal.aborted) setResult({request, failed:true}) })
    return () => controller.abort()
  }, [surah, ayah, request])

  return <StudyDialog title="Tajweed" surah={surah} ayah={ayah} onClose={onClose}>
      {failed ? <button className="py-4 text-primary" onClick={() => retry(attempt + 1)}>Couldn’t load rules. Try again</button>
        : !data ? <p className="p-6 text-sm" role="status">Loading…</p>
        : <StudyPanel data={data} initialWord={initialWord} meanings={meanings} />}
  </StudyDialog>
}
