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

function ReadingGuide() {
  return <details className="group/guide text-sm">
    <summary className="flex items-center justify-between gap-2 cursor-pointer list-none text-xs sm:text-[13px] font-medium pb-3 pt-1">
      <span>Ḥafṣ ʿan ʿĀṣim · al-Shāṭibiyyah</span>
      <span className="inline-flex items-center gap-1 text-primary shrink-0">Guide &amp; sources<ChevronDown size={15} className="group-open/guide:rotate-180"/></span>
    </summary>
    <div className="pb-4 space-y-2 leading-relaxed">
      <p><strong>Which reading?</strong> Ḥafṣ transmitted the reading of ʿĀṣim. Word sounds follows the route of al-Shāṭibiyyah, joining words within each ayah and stopping at its end. Other routes can have different lengths.</p>
      <p><strong>Practicing madd?</strong> Munfaṣil and muttaṣil can be the same length. When joining, try 4 counts for both and match greater ṣilah to munfaṣil. If you learned 5 counts, keep the pattern your teacher taught you.</p>
      <p><strong>Which letter?</strong> Tap an example to isolate its sound. Nearby letters can explain the rule. A letter can have several rules even though it shows only one color at a time.</p>
      <p><strong>Where to pause?</strong> Continuing (waṣl) and stopping (waqf) describe how to pronounce a word. Use the stop signs to decide where to pause.</p>
      <p><strong>Why two levels?</strong> Ibn al-Jazarī and Ibn al-Ṭaḥḥān use different scales for tafkhīm, the heaviness of a letter. Level 1 is the heaviest on both. These labels don’t change the recitation route.</p>
      <p className="text-muted-foreground text-[13px]">
        <a className="underline" href="https://github.com/quranpedia/tajweed-engine" target="_blank" rel="noreferrer">Quranpedia</a> supplies written rules for Ḥafṣ without specifying a route.{' '}
        <a className="underline" href="https://huggingface.co/datasets/Quran-Lab/quran-tajweed-phonetics" target="_blank" rel="noreferrer">Quran Lab</a> supplies sounds for al-Shāṭibiyyah. Murajaah adds reading cues, translations and comparisons. These matches are automated. Quranpedia flags some patterns, including qalqalah, for scholarly review.{' '}
        <a className="underline" href="https://alitkaan.com/المد-الذي-سببه-الهمز/" target="_blank" rel="noreferrer">Madd reference (Arabic)</a>
      </p>
    </div>
  </details>
}

const echoLetters: Record<string, string> = { ق: 'Qāf', ط: 'Ṭāʾ', ب: 'Bāʾ', ج: 'Jīm', د: 'Dāl' }

function RuleOccurrence({ example, active, onSelect, expanded }: {
  expanded: boolean;
  example: Example; active?: Example; onSelect: (example: Example) => void
}) {
  const { item: rule, related, guidance, words } = example
  const sample = words.map(w => w.text).join(' ')
  const selected = active === example
  const letter = rule.topicId === 'qalqalah' && echoLetters[rule.text[0]]
  const location = locationLabel(words)
  const caption = location + (letter ? ' · '+letter : '')
  const title = guidance.title ?? rule.hukumLabelEn
  const classifications = [rule, ...related]
  const color = TOPIC_COLORS[rule.topicId]
  return <details open={expanded} className="group/rule">
    <summary className="flex items-center gap-3 cursor-pointer py-4 list-none hover:text-primary">
      <span className="size-2.5 shrink-0 rounded-full" style={{backgroundColor: color}}/>
      <span className="font-semibold flex-1 text-[15px] leading-snug">
        {title}
        {guidance.condition && <span className="block mt-1 font-medium text-xs text-primary">{guidance.condition}</span>}
      </span>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{location}</span>
      <ChevronDown size={17} className="text-muted-foreground group-open/rule:rotate-180"/>
    </summary>
    <div className="pb-4 pl-5">
      <p className="text-sm leading-relaxed">{guidance.detail ?? rule.ruleLabelEn}</p>
      {guidance.rows && <dl className="mt-2 text-sm rounded-lg bg-secondary/60 px-3 py-1 divide-y">
        {guidance.rows.map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 items-baseline py-1.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>)}
      </dl>}
      {!guidance.rows && related.map(item =>
        <p key={item.ruleId} className="text-sm mt-1 text-muted-foreground">{item.hukumLabelEn}</p>)}
      <div className="flex flex-wrap gap-2 mt-3" dir="rtl">
        <button aria-pressed={selected}
          aria-label={`${caption} · ${sample} · ${title}`}
          onClick={() => onSelect(example)}
          className="min-w-[66px] max-w-full rounded-xl border flex flex-col items-center px-2 pt-1 pb-1.5 hover:shadow-sm transition-colors"
          style={{borderColor: selected ? color : 'var(--border)', backgroundColor: selected ? color+'14' : 'var(--card)'}}>
          <span className="text-[26px] leading-[1.8]">
            <ColoredText text={sample} marks={[example.target]} offset={words[0].start} emphasize />
          </span>
          <span dir="ltr" className="text-xs font-medium tabular-nums text-muted-foreground">{caption}</span>
        </button>
      </div>
      <div className="flex items-baseline justify-between flex-wrap gap-x-3 mt-2 text-muted-foreground">
        <span className="text-xs">Source · {Array.from(new Set(classifications.map(item => item.source))).join(' · ')}
          {rule.source === 'Quran Lab' && ' · al-Shāṭibiyyah'}
        </span>
        <details dir="rtl" lang="ar" className="group ml-auto max-w-full">
          <summary className="flex w-fit items-center gap-1 cursor-pointer list-none font-arabic text-lg hover:text-primary">
            {related.length ? 'التفاصيل بالعربية' : rule.hukumLabel}<ChevronDown className="group-open:rotate-180" size={14}/>
          </summary>
          {classifications.map(item => <div className="font-arabic text-lg leading-relaxed text-foreground mt-1" key={item.ruleId}>
            {related.length > 0 && <p className="font-semibold">{item.hukumLabel}</p>}
            <p>{item.ruleLabel}</p>
          </div>)}
        </details>
      </div>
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
  const soundMarks = (step === undefined ? sounds.flatMap(s => s.marks) : range ? [range] : [])
    .map(r => ({...r, start: words[index].start + r.start, end: words[index].start + r.end}))
  const marks = tab === 1 ? soundMarks
    : tab === 2 ? letterMarks(data.text, letter) : tab === 0 && active ? [active.target] : guide.marks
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
            : tab === 0 && active ? intersects(word, active.target) : focus === word.index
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
            {active ? locationLabel(active.words)+' · '+(active.guidance.title ?? active.item.hukumLabelEn)
              : filter === undefined ? 'Choose a word to see its rules.' : 'Word '+words[filter].number+' · '+matches.length+(matches.length === 1 ? ' match' : ' matches')}
          </span>
          {(active || filter !== undefined) && <button className="flex items-center gap-1 shrink-0 text-primary font-semibold py-1"
            onClick={() => {
              setActive(undefined)
              setFilter(undefined)
              if (body.current) body.current.scrollTop = 0
            }}><X size={13}/>Show all</button>}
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
      {tab !== 2 && <ReadingGuide/>}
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
        </> : matches.length === 0 ? <div className="py-6 text-sm text-center">
          <p>No color rules here. You can still study the pronunciation.</p>
          <button className="text-primary font-semibold mt-2" onClick={() => setTab(1)}>View word sounds</button>
        </div> : matches.map((example, i) =>
          <RuleOccurrence key={`${filter}-${example.key}-${example.item.start}-${example.item.end}`}
            expanded={i === 0 || filter !== undefined} example={example} active={active} onSelect={chooseExample} />)}
    </div>
    <p className="text-[11px] sm:text-xs text-muted-foreground border-t py-2.5 px-4 sm:px-6">
      {tab === 2 ? 'Consonants in isolation · Hamza forms grouped as ء' : tab === 1 ? 'Quran Lab · Join within the ayah and stop at its end' : 'Ḥafṣ ʿan ʿĀṣim · Madd lengths follow al-Shāṭibiyyah'}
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
