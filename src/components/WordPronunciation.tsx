'use client'

import { ChevronDown } from 'lucide-react'
import type { soundGroups } from '@/lib/tajweed/soundGroups'
import { ColoredText } from './ColoredText'
import { TOPIC_COLORS } from '@/lib/tajweed/colors'

const attributes: Record<string,string> = {
  hams:'Hams', jahr:'Jahr', shadeed:'Shiddah', between:'Tawassut', rikhw:'Rakhawah',
  motbaq:'Itbaq', monfateh:'Infitah', safeer:'Safeer', moqalqal:'Qalqalah', mokarar:'Takrir',
  motafashie:'Tafashshi', mostateel:'Istitalah', monharif:'Inhiraf', mothlaq:'Idhlaq',
  mosmat:'Ismat', maghnoon:'Ghunnah', mofakham:'Heavy', low_mofakham:'Lightest heavy', moraqaq:'Light',
}

// Reader-facing names for the source rules. Keep the original Arabic beside them.
const ruleNames: Record<string, string> = {
  R011_MUQATTAAT:'Opening letters', R012_SEEN_SAD:'Sīn and ṣād variants',
  R110_WASL_START:'Starting with hamzat al-wasl', R112_STRIP_INITIAL_SHADDA:'Single consonant at the start',
  R121_MADD_EWAD:'Madd ʿiwaḍ at a stop', R122_TAA_MARBUTA_WAQF:'Tāʾ marbūṭah at a stop',
  R131_NOON_WIQAYA:'Connecting tanween', R132_SAKT:'Brief breathless pause',
  R133_R160_IDGHAM_KAMIL:'Complete merging', R134_LAM_JALALA_ALIF:'Alif in the name of Allah',
  R140_IZHAR:'Clear nūn', R140_IZHAR_HALQI:'Clear tanween',
  R141_IDGHAM_GHUNNA:'Complete merging with ghunnah', R141_IDGHAM_GHUNNA_NAQIS:'Partial merging with ghunnah',
  R141_IZHAR_MUTLAQ:'Clear nūn within a word', R142_IDGHAM_BILA_GHUNNA:'Merging without ghunnah',
  R143_IQLAB:'Iqlab before bāʾ', R144_IKHFA:'Ikhfa', R150_IKHFA_SHAFAWI:'Ikhfa of mīm',
  R160_MUTAMATHILAYN:'Merging identical letters', R170_GHUNNA_MUSHADDADAH:'Ghunnah on a doubled letter',
  R180_TABEEI:'Natural madd', R180_PAUSAL_GLIDE:'Soft glide at a stop', R181_BADAL:'Madd badal',
  R184_SILAH_KUBRA:'Greater silah', R185_MUTTASIL:'Connected madd', R185_MUTTASIL_WAQF:'Connected madd at a stop',
  R186_MUNFASIL:'Separated madd', R187_LAZIM_MUTHAQQAL:'Necessary madd', R187_R188_LAZIM:'Necessary letter madd',
  R188_AIN_LEEN_LAZIM:'Opening ʿayn', R189_AARED:'Madd ʿāriḍ at a stop', R190_LEEN:'Madd leen at a stop',
  R200_QALQALAH_SUGHRA:'Minor qalqalah', R201_QALQALAH_KUBRA:'Major qalqalah', R202_QALQALAH_AKBAR:'Strongest qalqalah',
  R210_ISTILA:'Tafkheem strength', R211_REH:'Weight of rāʾ', R211_WAQF_KHILAF:'Rāʾ variants at a stop',
  R212_LAM_JALALA:'Lām in the name of Allah', R214_IKHFA_TAFKHEEM:'Weight of the nasal sound',
  R220_ISHMAM:'Ishmam', R221_IMALA:'Imalah', R222_TASHEEL:'Eased hamza',
}

type Groups = ReturnType<typeof soundGroups>

export function WordPronunciation({ groups, selected, onChange }: {
  groups: Groups; selected?: number; onChange: (step?: number) => void
}) {
  return <ol className="divide-y">
    {groups.map(({name, glyph, topicId, phones, rule, vowel, tip, marks}, i) => {
      const sound = phones[0]
      const color = TOPIC_COLORS[topicId] ?? 'var(--primary)'
      const open = selected === i
      const labels = Object.values(sound.sifat ?? {}).map(k => attributes[k]).filter(Boolean)
      const rules = new Map(phones.flatMap(p => p.rules.map(([en, ar], j) =>
        [ruleNames[p.ruleIds?.[j]] ?? en, ar] as const)))
      return <li key={i}>
        <button aria-expanded={open} onClick={() => onChange(open ? undefined : i)}
          className="flex w-full text-left gap-3.5 sm:gap-5 py-3.5 sm:py-4 items-center group">
          <span dir="rtl" lang="ar" className="font-arabic text-[30px] leading-[1.7] min-w-12 sm:min-w-14 text-center rounded-xl"
            style={{color, backgroundColor: TOPIC_COLORS[topicId] ? color+'0e' : 'var(--secondary)'}}>
            {marks.length === 2 ? <ColoredText text={glyph} marks={marks} offset={marks[0].start}/> : glyph}
          </span>
          <span className="flex-1">
            <span className="flex gap-2.5 items-baseline flex-wrap">
              <span className="text-[15px] font-semibold group-hover:text-primary">{name}</span>
              <span className="text-[13px] font-medium" style={{color}}>{rule}</span>
            </span>
            <span className="block mt-1 text-sm text-muted-foreground leading-relaxed">{tip}</span>
          </span>
          <ChevronDown size={17} className={`text-muted-foreground group-hover:text-primary shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}/>
        </button>
        {open && <div className="rounded-xl bg-muted/70 mb-4 p-3 sm:px-4 space-y-2 text-sm">
          <p className="text-xs text-muted-foreground">Quran Lab · Ḥafṣ via al-Shāṭibiyyah</p>
          <p className="font-medium">
            {[vowel, sound.geminated && 'Doubled', attributes[sound.tafkheem],
              sound.ruleIds.includes('R210_ISTILA') && sound.tafkheem_rank && 'Tafkhīm level '+sound.tafkheem_rank+' of 5',
              sound.qalqalah && 'Qalqalah '+sound.qalqalah,
              sound.ghunna && 'Ghunnah '+sound.ghunna,
            ].filter(Boolean).join(' · ')}
          </p>
          <p className="text-muted-foreground leading-relaxed">{labels.filter(l => l !== attributes[sound.tafkheem]).join(' · ')}</p>
          {Array.from(rules, ([en, ar]) => <div key={en} className="flex gap-x-3 flex-wrap items-baseline border-t pt-2">
            <span>{en}</span>
            <span className="font-arabic text-lg text-primary" lang="ar" dir="rtl">{ar}</span>
          </div>)}
        </div>}
      </li>
    })}
  </ol>
}
