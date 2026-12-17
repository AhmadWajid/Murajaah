'use client'

import { useEffect, useState } from 'react'
import { getSyncStatus, SYNC_EVENT } from '@/lib/syncClient'
import Link from 'next/link'
import { BookOpen, ChartColumn, Cloud, LayoutGrid, LogOut, RefreshCw, User } from 'lucide-react'
import { useAuth } from './AuthProvider'
import { SyncModal } from './SyncModal'

const links = [
  { id: 'home', href: '/', label: 'Reviews', icon: LayoutGrid },
  { id: 'quran', href: '/quran', label: 'Quran', icon: BookOpen },
  { id: 'statistics', href: '/statistics', label: 'Progress', icon: ChartColumn },
]

export default function AppHeader({ pageType, onRefresh, quranHeaderComponent }: {
  pageType: 'home' | 'quran' | 'statistics'
  onRefresh?: () => void
  quranHeaderComponent?: React.ReactNode
}) {
  const { user, signOut } = useAuth()
  const [syncOpen, setSyncOpen] = useState(false)
  const [syncState, setSyncState] = useState<ReturnType<typeof getSyncStatus>>({ status: 'idle', pending: 0 });
  useEffect(() => {
    const update = () => setSyncState(getSyncStatus());
    update();
    window.addEventListener(SYNC_EVENT, update);
    return () => window.removeEventListener(SYNC_EVENT, update);
  }, [user]);
  const syncLabel = syncState.status === 'syncing' ? 'Syncing…' : syncState.pending || syncState.status === 'offline' ? 'Sync pending' : syncState.lastSyncedAt ? 'Synced' : 'Sync';

  return (
    <header className="sticky top-0 z-40 border-b bg-card">
      <div className="mx-auto max-w-[1480px] px-3 sm:px-6 flex h-14 sm:h-16 items-center gap-2 sm:gap-8">
        <Link href="/" aria-label="Murajaah home" className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
          <svg width="34" height="36" viewBox="0 0 34 36" aria-hidden="true">
            <path d="M1 14Q1 7 17 1Q33 7 33 14V30Q33 35 28 35H6Q1 35 1 30Z" fill="var(--primary)"/>
            <path d="M7 15Q12 15 17 19Q22 15 27 15V25Q22 25 17 29Q12 25 7 25ZM17 19V29" stroke="var(--primary-foreground)" strokeWidth="1.6" fill="none" strokeLinejoin="round"/>
            <path d="m17 7 1.1 3 3 1-3 1-1.1 3-1.1-3-3-1 3-1Z" fill="#e6bc74"/>
          </svg>
          <span className="hidden sm:inline">Murajaah</span>
        </Link>
        <nav aria-label="Main" className="flex flex-1 justify-center sm:justify-start gap-0.5 sm:gap-2">
          {links.map(({ id, href, label, icon: Icon }) => (
            <Link key={id} href={href} aria-current={id === pageType ? 'page' : undefined}
              className="flex items-center gap-2 px-2 sm:px-3 py-2 rounded-lg font-medium text-xs sm:text-sm text-muted-foreground hover:bg-muted aria-[current=page]:bg-secondary aria-[current=page]:text-primary aria-[current=page]:font-semibold">
              <Icon size={16} className="hidden md:block" />{label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center">
          {onRefresh && <button className="reader-tool hidden sm:flex" onClick={onRefresh} aria-label="Refresh"><RefreshCw size={16}/></button>}
          {user ? <>
            <button className="reader-tool" onClick={() => setSyncOpen(true)} aria-label={syncLabel}
              title={syncState.lastSyncedAt ? `${syncLabel} · Last synced ${new Date(syncState.lastSyncedAt).toLocaleString()}` : syncLabel}>
              <Cloud size={18} className={syncState.pending || syncState.status === 'offline' ? 'text-warning' : ''}/>
              <span className="hidden sm:inline">{syncLabel}</span>
            </button>
            <button className="reader-tool" onClick={() => signOut()} aria-label="Sign out"><LogOut size={17}/></button>
          </> : <Link className="reader-tool" href="/auth" aria-label="Sign in"><User size={17}/><span className="hidden sm:inline">Sign in</span></Link>}
        </div>
      </div>
      <SyncModal open={syncOpen} onOpenChange={setSyncOpen} onSyncComplete={onRefresh} />
      {quranHeaderComponent && <div className="border-t">{quranHeaderComponent}</div>}
    </header>
  )
}
