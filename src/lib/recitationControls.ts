import { getAyahCount } from './quran'

export type Verse = { surah: number; ayah: number }
export type Section = { start: number; end: number }
export const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2]

export function adjacentVerse({surah, ayah}: Verse, step: -1 | 1): Verse | null {
  if (step === -1 && ayah === 1) {
    return surah > 1 ? {surah: surah - 1, ayah: getAyahCount(surah - 1)} : null
  }
  if (step === 1 && ayah === getAyahCount(surah)) {
    return getAyahCount(surah + 1) ? {surah: surah + 1, ayah: 1} : null
  }
  return {surah, ayah: ayah + step}
}

export function timeLabel(seconds: number, precise = false) {
  const ticks = Math.floor(Math.max(0, seconds) * 10)
  const whole = Math.floor(ticks / 10)
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0') + (precise ? '.' + ticks % 10 : '')
}

// Always work in ayah-relative seconds, including for full-surah audio.
// A minimum gap prevents accidentally creating a zero-length repeat.
export function moveBoundary(range: Section, edge: keyof Section, time: number, duration: number) {
  const gap = Math.min(0.3, duration)
  return edge === 'start'
    ? {...range, start: Math.max(0, Math.min(time, range.end - gap))}
    : {...range, end: Math.min(duration, Math.max(time, range.start + gap))}
}
