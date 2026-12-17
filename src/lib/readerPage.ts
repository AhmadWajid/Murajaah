import type { TajweedWord } from './tajweedService'
import type { pageReferences } from './readerIndex'

type ReaderAyah = ReturnType<typeof pageReferences>[number] & { text: string; words: TajweedWord[] }
type Translation = { number: number; text: string }

async function fetchPage(page: number, translation: string) {
  const [response, translated] = await Promise.all([
    fetch(`/api/tajweed-engine?action=page&page=${page}`),
    fetch(`https://api.alquran.cloud/v1/page/${page}/${encodeURIComponent(translation)}`, {
      signal: AbortSignal.timeout(4500),
    }).then(r => r.ok ? r.json() : null).catch(() => null),
  ])
  if (!response.ok) throw new Error('Could not load page')
  const data: { number: number; ayahs: ReaderAyah[] } = await response.json()
  const translations = new Map<number, string>((translated?.data?.ayahs ?? []).map((a: Translation) => [a.number, a.text]))
  const ayahs = data.ayahs.map(a => ({ ...a, translation: translations.get(a.number) ?? '' }))
  return { number: page, ayahs }
}

// Share pending loads, including Strict Mode mounts, with a small page cache.
const pages = new Map<string, ReturnType<typeof fetchPage>>()
export function getReaderPage(page: number, translation: string) {
  const key = page + '/' + translation
  const cached = pages.get(key)
  if (cached) return cached
  if (pages.size >= 8) pages.delete(pages.keys().next().value!)
  const pending = fetchPage(page, translation)
  pages.set(key, pending)
  const clear = () => { if (pages.get(key) === pending) pages.delete(key) }
  pending.then(result => { if (result.ayahs.some(a => !a.translation)) clear() }, clear)
  return pending
}
