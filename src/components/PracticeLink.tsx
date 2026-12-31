'use client'

import type { ComponentProps } from 'react'

// The reader and practice share /quran. Open a set immediately like an ayah
// jump. From the dashboard, load the exact selection in the destination URL.
export default function PracticeLink({ href, ...props }: ComponentProps<'a'> & { href: string }) {
  return <a {...props} href={href} onClick={event => {
    props.onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || window.location.pathname !== '/quran') return
    event.preventDefault()
    window.history.pushState(null, '', href)
  }}/>
}
