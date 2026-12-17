import { Minus, Plus } from 'lucide-react'
import { getAyahCount, validateAyahRange } from '@/lib/quran'

export default function AyahRangeFields({surah, start, end, onChange}: {
  surah: number
  start: string
  end: string
  onChange: (start: string, end: string) => void
}) {
  const max = getAyahCount(surah)
  const valid = validateAyahRange(surah, Number(start), Number(end))
  return <div className="grid grid-cols-2 gap-x-3 gap-y-2">
    {['From ayah', 'To ayah'].map((label, index) => {
      const value = index ? end : start
      const min = index ? Math.max(1, Number(start)) : 1
      function change(next: string) {
        if (index) onChange(start, next)
        else onChange(next, Number(next) > Number(end) && Number(next) <= max ? next : end)
      }
      return <div key={label}>
        <span className="block text-sm font-medium mb-1.5">{label}</span>
        <div className="flex border rounded-xl items-center focus-within:ring-2 focus-within:ring-primary/50">
          {([-1,1] as const).map(step => <button key={step} type="button"
            aria-label={(step === 1 ? 'Increase ' : 'Decrease ')+label.toLowerCase()}
            className={'rounded-xl h-11 w-10 grid place-items-center text-primary disabled:opacity-30 enabled:hover:bg-secondary '+(step === 1 ? 'order-last' : '')}
            disabled={step === 1 ? Number(value) >= max : Number(value) <= min}
            onClick={() => change(String(Math.min(max, Math.max(min, Number(value)+step))))}>
            {step === 1 ? <Plus size={16}/> : <Minus size={16}/>}
          </button>)}
          <input aria-label={label} inputMode="numeric" className="w-0 min-w-8 flex-1 h-11 text-center font-semibold tabular-nums outline-none"
            value={value} onFocus={e => e.target.select()} onChange={e => change(e.target.value.replace(/[٠-٩۰-۹]/g, ch => String(ch.charCodeAt(0) & 15)).replace(/\D/g,'').slice(0,3))}/>
        </div>
      </div>
    })}
    {!valid && <p role="alert" className="col-span-2 text-sm text-destructive">Choose ayahs 1–{max} in reading order.</p>}
  </div>
}
