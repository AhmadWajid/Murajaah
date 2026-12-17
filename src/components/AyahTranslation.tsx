import type { CSSProperties, ReactNode } from 'react'

export default function AyahTranslation({ size, children }: { size: number; children: ReactNode }) {
  return (
    <div className="text-gray-600 dark:text-gray-400 leading-relaxed mt-4 text-left">
      <div className="translation-text text-gray-700 dark:text-gray-300"
        style={{ '--custom-font-size': size + 'px', lineHeight: '1.75', fontWeight: 'normal' } as CSSProperties}>
        {children}
      </div>
    </div>
  )
}

/** Strip tajweed <rule class="...">text</rule> tags from a string, keeping only the inner text. Handles nested tags. */
function stripRuleTags(text: string): string {
  if (!text) return text;
  const innermostRegex = /<rule[^>]*>([^<]*)<\/rule>/g;
  let result = text;
  let safetyCounter = 0;
  while (innermostRegex.test(result) && safetyCounter < 50) {
    safetyCounter++;
    result = result.replace(innermostRegex, '$1');
  }
  return result;
}

export function formatTranslation(text: string | undefined, opening: boolean) {
  if (text === undefined) return ''
  const translation = stripRuleTags(text || 'Translation unavailable')
  return opening ? translation.replace(/In the name of Allah, the Most Gracious, the Most Merciful/gi, '').trim() : translation
}
