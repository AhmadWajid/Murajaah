import { getSurahNameArabic } from '@/lib/quran'
import styles from './PassageText.module.css'

function Divider() {
  return <span className={styles.rule} aria-hidden="true">
    <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none">
      <path d="M12 1 15.2 4.8H19.2V8.8L23 12 19.2 15.2V19.2H15.2L12 23 8.8 19.2H4.8V15.2L1 12 4.8 8.8V4.8H8.8Z"/>
      <path d="M12 5 14 10 19 12 14 14 12 19 10 14 5 12 10 10Z" fill="currentColor"/>
    </svg>
  </span>
}

export function PassageHeading({surah}: {surah: number}) {
  return <div className={styles.title}>
    <Divider/>
    <span className="font-arabic" lang="ar" dir="rtl">{getSurahNameArabic(surah)}</span>
    <Divider/>
  </div>
}

export function AyahMarker({ayah, marked}: {ayah: number; marked: boolean}) {
  return <span className={styles.marker} data-marked={marked} dir="ltr">
    <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" aria-hidden="true">
      <path strokeWidth="1.1" d="M20 1.7 24.2 4.5 29.2 4.1 31.4 8.6 35.9 10.8 35.5 15.8 38.3 20 35.5 24.2 35.9 29.2 31.4 31.4 29.2 35.9 24.2 35.5 20 38.3 15.8 35.5 10.8 35.9 8.6 31.4 4.1 29.2 4.5 24.2 1.7 20 4.5 15.8 4.1 10.8 8.6 8.6 10.8 4.1 15.8 4.5Z"/>
      <circle cx="20" cy="20" r="13.6" strokeWidth=".8"/>
    </svg>
    <b>{ayah}</b>
  </span>
}
