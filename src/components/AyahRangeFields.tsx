import { ChevronDown } from 'lucide-react'
import { getAyahCount, validateAyahRange } from '@/lib/quran'

export default function AyahRangeFields({surah, start, end, onChange}: {
  surah: number
  start: string
  end: string
  onChange: (start: string, end: string) => void
}) {
  const max = getAyahCount(surah)
  const valid = validateAyahRange(surah, Number(start), Number(end))
  const first = Number(start)
  return <div className="grid grid-cols-2 gap-x-3 gap-y-2">
    {['From ayah', 'To ayah'].map((label, index) => {
      const value = index ? end : start
      const min = index && first > 0 && first <= max ? first : 1
      function change(next: string) {
        if (index) onChange(start, next)
        else onChange(next, Number(next) > Number(end) && Number(next) <= max ? next : end)
      }
      return <div key={label}>
        <label className="block text-sm font-medium mb-1.5" htmlFor={'range-'+index}>{label}</label>
        <div className="flex border border-input rounded-xl items-center focus-within:ring-2 focus-within:ring-primary/50">
          <input id={'range-'+index} inputMode="numeric" className="w-0 min-w-8 flex-1 h-12 pl-4 font-semibold tabular-nums outline-none text-base"
            value={value} onFocus={e => e.target.select()} onChange={e => change(e.target.value.replace(/[٠-٩۰-۹]/g, ch => String(ch.charCodeAt(0) & 15)).replace(/\D/g,'').slice(0,3))}/>
          <div className="relative size-11 grid place-items-center rounded-xl text-primary hover:bg-secondary">
            <ChevronDown size={18}/>
            <select aria-label={'Choose '+label.toLowerCase()} className="absolute inset-0 w-full opacity-0 cursor-pointer"
              value={Number(value) >= min && Number(value) <= max ? Number(value) : ''}
              onChange={e => change(e.target.value)}>
              <option value="" disabled hidden>Choose</option>
              {Array.from({length:max-min+1}, (_,i) => <option value={min+i} key={i}>{min+i}</option>)}
            </select>
          </div>
        </div>
      </div>
    })}
    {!valid && start && end && <p role="alert" className="col-span-2 text-sm text-destructive">
      {Number(start) > Number(end) ? 'The last ayah must come after the first or be the same.' : 'Choose ayahs between 1 and '+max+'.'}
    </p>}
  </div>
}
