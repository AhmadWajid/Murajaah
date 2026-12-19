import type { TajweedWord } from './tajweedService'
import type { pageReferences } from './readerIndex'

export type ReadingLayout = 'verse' | 'continuous'
type ReaderAyah = ReturnType<typeof pageReferences>[number] & { text: string; words: TajweedWord[]; translation?: string }
export type ReaderPage = { number: number; ayahs: ReaderAyah[] }
type Translation = { number: number; text: string }

// Arabic and translations have independent caches and failure modes.
const pages = new Map<number, Promise<ReaderPage>>()
const translations = new Map<string, Promise<Map<number, string>>>()

function cached<K, T>(cache: Map<K,Promise<T>>, key: K, load: () => Promise<T>) {
  const pending = cache.get(key)
  if (pending) return pending
  if (cache.size >= 8) cache.delete(cache.keys().next().value!)
  const result = load()
  cache.set(key, result)
  result.catch(() => { if (cache.get(key) === result) cache.delete(key) })
  return result
}

export function getReaderPage(page: number) {
  return cached(pages, page, async (): Promise<ReaderPage> => {
    const response = await fetch(`/api/tajweed-engine?action=page&page=${page}`)
    if (!response.ok) throw new Error('Could not load page')
    return response.json()
  })
}

export function getPageTranslation(page: number, edition: string) {
  return cached(translations, page+'/'+edition, async () => {
    const response = await fetch(`https://api.alquran.cloud/v1/page/${page}/${encodeURIComponent(edition)}`, {
      signal: AbortSignal.timeout(4500),
    })
    if (!response.ok) throw new Error('Translation unavailable')
    const data: { data: { ayahs: Translation[] } } = await response.json()
    return new Map(data.data.ayahs.map(a => [a.number, a.text]))
  }).catch(() => new Map<number, string>())
}

export function withTranslation(page: ReaderPage, text: Map<number, string>): ReaderPage {
  return { ...page, ayahs: page.ayahs.map(a => ({...a, translation: text.get(a.number) ?? ''})) }
}

type Line = { ayah: number; text: string; words: TajweedWord[] }
const passages = new Map<string, Promise<Line[]>>()

// Only the public Arabic text is cached. Review history stays in account storage.
export function getReviewPassage(surah: number, ayahStart: number, ayahEnd: number) {
  return cached(passages, surah+':'+ayahStart+'-'+ayahEnd, async () => {
    const response = await fetch(`/api/tajweed-engine?action=passage&surah=${surah}&start=${ayahStart}&end=${ayahEnd}`)
    if (!response.ok) throw new Error('Passage unavailable')
    const verses: Line[] = await response.json()
    if (verses.length !== ayahEnd - ayahStart + 1 || verses.some((v,i) => v.ayah !== ayahStart+i || !v.text)) {
      throw new Error('Incomplete passage')
    }
    return verses
  })
}
