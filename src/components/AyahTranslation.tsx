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
