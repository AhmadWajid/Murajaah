'use client'

import { useRef, type ReactNode } from 'react'
import { BookOpen, Layers, X } from 'lucide-react'
import { getSurahName } from '@/lib/quran'
import { Dialog, DialogClose, DialogContent, DialogTitle } from './ui/dialog'
import styles from './StudyDialog.module.css'

export default function StudyDialog({ title, surah, ayah, onClose, children }: {
  title: 'Tafsir' | 'Tajweed'
  surah: number
  ayah: number
  onClose: () => void
  children: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const Icon = title === 'Tafsir' ? BookOpen : Layers
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent showCloseButton={false} className={styles.sheet} aria-describedby={undefined}
      onOpenAutoFocus={event => {
        event.preventDefault()
        trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        heading.current?.focus({preventScroll:true})
      }}
      onCloseAutoFocus={event => {
        event.preventDefault()
        trigger.current?.focus({preventScroll:true})
      }}
      onClick={event => event.stopPropagation()}>
      <div className={styles.heading}>
        <DialogTitle ref={heading} tabIndex={-1} className="outline-none flex items-center gap-2 min-w-0">
          <Icon size={20} className="text-primary shrink-0"/>{title}
          <span className="border-l pl-3 ml-1 text-sm font-medium text-muted-foreground truncate">
            {getSurahName(surah)} {surah}:{ayah}
          </span>
        </DialogTitle>
        <DialogClose aria-label={'Close '+title} className="size-11 grid place-items-center rounded-xl hover:bg-muted shrink-0">
          <X size={20}/>
        </DialogClose>
      </div>
      {children}
    </DialogContent>
  </Dialog>
}
