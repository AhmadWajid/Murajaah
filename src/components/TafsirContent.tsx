'use client'

import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { ChevronDown } from 'lucide-react'
import StudyDialog from './StudyDialog'
import styles from './StudyDialog.module.css'

type Commentary = { author: string; content: string }

export function TafsirContent({ surah, ayah, text, translation, onClose }: {
  surah: number
  ayah: number
  text: string
  translation: string
  onClose: () => void
}) {
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<Commentary[]>()
  const [author, setAuthor] = useState('')
  const [showVerse, setShowVerse] = useState(false)
  const selected = result?.find(entry => entry.author === author) ?? result?.[0]

  useEffect(() => {
    const controller = new AbortController()
    fetch(`https://quranapi.pages.dev/api/tafsir/${surah}_${ayah}.json`, {signal:controller.signal})
      .then(response => {
        if (!response.ok) throw new Error('Commentary unavailable')
        return response.json()
      })
      .then((data: {tafsirs: Commentary[]}) => {
        const entries = data.tafsirs.filter(entry => entry.author && entry.content?.trim())
        if (!controller.signal.aborted) setResult(entries)
      })
      .catch(() => { if (!controller.signal.aborted) setResult([]) })
    return () => controller.abort()
  }, [surah, ayah, attempt])

  return <StudyDialog title="Tafsir" surah={surah} ayah={ayah} onClose={onClose}>
    <div className={styles.split}>
      <div className={styles.context}>
        <button aria-expanded={showVerse} onClick={() => setShowVerse(!showVerse)}>
          {showVerse ? 'Hide ayah' : 'Read ayah '+surah+':'+ayah}<ChevronDown size={16}/>
        </button>
        <div className={styles.contextText}>
          <p className="font-arabic" dir="rtl" lang="ar">{text}</p>
          {translation && <p className={styles.translation}>{translation}</p>}
        </div>
      </div>
      <div className={styles.detail}>
        {!result ? <p className="p-6 text-sm" role="status">Loading commentary…</p>
          : !selected ? <div className="p-6 text-sm" role="alert">Commentary unavailable.{' '}
            <button className="text-primary font-medium underline" onClick={() => {setResult(undefined); retry(n => n+1)}}>Try again</button>
          </div> : <>
            <label className={styles.source}>Commentary
              <select aria-label="Commentary source" value={selected.author} onChange={event => setAuthor(event.target.value)}>
                {result.map(entry => <option key={entry.author}>{entry.author}</option>)}
              </select>
            </label>
            <article className={styles.article} key={selected.author} tabIndex={0} aria-label={selected.author}>
              {/* Keep mixed-script quotations in their original order, including repeated phrases. */}
              <ReactMarkdown components={{
                h1: ({children}) => <h3>{children}</h3>,
                h2: ({children}) => <h3>{children}</h3>,
                p: ({children}) => typeof children === 'string' && /\p{Script=Arabic}/u.test(children) && !/[A-Za-z]/.test(children)
                  ? <p dir="rtl" lang="ar" className="font-arabic">{children}</p> : <p>{children}</p>,
              }}>{selected.content.replaceAll('`', '\\`')}</ReactMarkdown>
            </article>
          </>}
      </div>
    </div>
  </StudyDialog>
}
