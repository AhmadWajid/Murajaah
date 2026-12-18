'use client'

import { useState } from 'react'
import { BookOpenText, Layers } from 'lucide-react'
import { TajweedBreakdownModal } from './TajweedBreakdownModal'
import { TafsirContent } from './TafsirContent'

type WordTranslation = { surah: number; ayah: number; position: number; translation: string }

type StudyProps = {
  surah: number
  ayah: number
  text: string
  translation: string
  wordTranslations?: WordTranslation[]
}

export function AyahStudyActions(props: StudyProps) {
  const { actions, dialog } = useAyahStudy(props)
  return <>{actions}{dialog}</>
}

export function useAyahStudy({ surah, ayah, text, translation, wordTranslations }: StudyProps) {
  const [view, setView] = useState<'tafsir' | 'tajweed' | number>()
  const close = () => setView(undefined)
  const ref = surah + ':' + ayah
  const actions = <div className="ayah-study-actions">
    <button type="button" title="Tajweed" aria-haspopup="dialog" aria-label={'Tajweed details for '+ref} onClick={() => setView('tajweed')}>
      <Layers size={17}/><span>Tajweed</span>
    </button>
    <button type="button" title="Tafsir" aria-haspopup="dialog" aria-label={'Tafsir for '+ref} onClick={() => setView('tafsir')}>
      <BookOpenText size={17}/><span>Tafsir</span>
    </button>
  </div>
  const dialog = view === 'tafsir' ?
    <TafsirContent surah={surah} ayah={ayah} text={text} translation={translation} onClose={close}/> :
    view !== undefined && <TajweedBreakdownModal surah={surah} ayah={ayah} onClose={close}
      initialWord={typeof view === 'number' ? view : undefined}
      meanings={wordTranslations && Object.fromEntries(wordTranslations
        .filter(w => w.surah === surah && w.ayah === ayah)
        .map(w => [w.position, w.translation]))}/>
  return { actions, dialog, openWord: (index: number) => setView(index) }
}
