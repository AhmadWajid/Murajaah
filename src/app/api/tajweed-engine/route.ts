import { NextRequest, NextResponse } from 'next/server'
import { getAyahBreakdown, getAyahTajweed, getTopics, getCategoriesForTopic, getHukumsForCategory, describeSpan } from '@/lib/tajweed/tajweedEngineService'
import { pageReferences, pageCount } from '@/lib/readerIndex'
import { generateAyahList, validateAyahRange } from '@/lib/quran'
import { getAyahText } from '@/lib/tajweed/edition'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const action = searchParams.get('action')

  try {
    switch (action) {
      case 'passage': {
        const surah = Number(searchParams.get('surah'))
        const start = Number(searchParams.get('start'))
        const end = Number(searchParams.get('end'))
        if (![surah, start, end].every(Number.isInteger) || !validateAyahRange(surah, start, end)) {
          return NextResponse.json({ error: 'Invalid passage' }, { status: 400 })
        }
        const verses = generateAyahList(surah, start, end).map(ayah => ({ ayah, text: getAyahText(surah, ayah) }))
        return NextResponse.json(verses)
      }
      case 'page': {
        const page = Number(searchParams.get('page'))
        if (!Number.isInteger(page) || page < 1 || page > pageCount) {
          return NextResponse.json({ error: 'Invalid page' }, { status: 400 })
        }
        const ayahs = pageReferences(page).map(ref => {
          const { text, words } = getAyahTajweed(ref.surah.number, ref.numberInSurah)
          return { ...ref, text, words, sajdah: ref.sajda }
        })
        return NextResponse.json({ number: page, ayahs })
      }
      case 'breakdown':
      case 'ayah': {
        const surah = parseInt(searchParams.get('surah') || '1')
        const ayah = parseInt(searchParams.get('ayah') || '1')
        const data = action === 'breakdown' ? getAyahBreakdown(surah, ayah) : getAyahTajweed(surah, ayah)
        return NextResponse.json(data)
      }

      case 'text': {
        const surah = parseInt(searchParams.get('surah') || '1')
        const ayah = parseInt(searchParams.get('ayah') || '1')
        const text = getAyahText(surah, ayah)
        return NextResponse.json({ text })
      }

      case 'topics': {
        const topics = getTopics()
        return NextResponse.json({ topics })
      }

      case 'categories': {
        const topicId = searchParams.get('topic') || ''
        const categories = getCategoriesForTopic(topicId)
        return NextResponse.json({ categories })
      }

      case 'hukums': {
        const categoryId = searchParams.get('category') || ''
        const hukums = getHukumsForCategory(categoryId)
        return NextResponse.json({ hukums })
      }

      case 'describe': {
        const hukumId = searchParams.get('hukum') || ''
        const ruleId = searchParams.get('rule') || ''
        const description = describeSpan({ hukumId, ruleId })
        return NextResponse.json({ description })
      }

      default:
        return NextResponse.json(
          { error: 'Unknown action. Use: passage, page, ayah, breakdown, text, topics, categories, hukums, describe' },
          { status: 400 },
        )
    }
  } catch (error) {
    console.error('Tajweed engine API error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      { status: 500 },
    )
  }
}
