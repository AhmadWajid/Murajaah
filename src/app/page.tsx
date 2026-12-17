'use client';

import { useState, useEffect, useMemo, useCallback, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getAllMemorizationItems, updateMemorizationItem, removeMemorizationItem, getMistakesList, removeMistake, replaceReviewRange, saveReviewSettings as saveReviewSettingsDb, getBookmarks, removeBookmark, Bookmark as BookmarkType } from '@/lib/storageService';
import { MistakeData } from '@/lib/storageService';
import { generateMemorizationId, getTodayISODate } from '@/lib/utils';
import { MemorizationItem, updateInterval, resetDailyCompletions, getDueItems } from '@/lib/spacedRepetition';
import { ReviewSettings, getReviewSettings, saveReviewSettings, ALGORITHM_INFO, AlgorithmType, DEFAULT_SETTINGS, REVIEW_SETTINGS_EVENT } from '@/lib/reviewAlgorithms';
import { formatAyahRange, getAyahCount, validateAyahRange, getSurahName, getSurahNameArabic } from '@/lib/quran';
import { getRukuRange } from '@/lib/rukuService';
import AyahRangeFields from '@/components/AyahRangeFields';
import { rukuStarts, pageReferences, pageForAyah, surahList } from '@/lib/readerIndex';
import { loadLastPage } from '@/lib/storageService';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronRight, Trash2, CheckCircle, Edit, X, BookOpen, MoreVertical, Zap, Settings, Sparkles, GraduationCap, BookPlus, Bookmark } from 'lucide-react';
import LoadingPlaceholder from '@/components/LoadingPlaceholder';
import AppHeader from '@/components/AppHeader';
import ReviewRatingDialog from '@/components/ReviewRatingDialog';
import EnhancedMemorizationModal from '@/components/EnhancedMemorizationModal';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTrigger,
  DialogTitle,
} from '@/components/ui/dialog';
import React from 'react';
import { SYNC_DATA_EVENT } from '@/lib/syncClient';

function ReviewRow({ item, isDone, onQuickRate, onEdit, onDelete, showDate }: {
  item: MemorizationItem;
  isDone: boolean;
  showDate?: boolean;
  onQuickRate: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const name = getSurahName(item.surah);
  const range = item.ayahStart === item.ayahEnd ? `Ayah ${item.ayahStart}` : `Ayahs ${item.ayahStart}–${item.ayahEnd}`;
  const days = Math.round((Date.parse(item.nextReview) - Date.parse(getTodayISODate())) / 86400000);
  const date = new Date(item.nextReview+'T12:00:00').toLocaleDateString(undefined, {month:'short', day:'numeric'});
  const due = days < 0 ? 'Due '+date : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : date;
  const action = isDone || days > 0 ? 'Practice' : 'Review';
  const url = '/quran?review='+encodeURIComponent(item.id);
  const menuAction = 'flex items-center gap-3 w-full rounded-lg px-3 min-h-12 text-sm font-medium hover:bg-secondary';

  return (
    <div className="flex items-center bg-card transition-colors hover:bg-secondary/40">
      <Link href={url} aria-label={action+' '+name+', '+range}
        className="group flex items-center flex-1 min-w-0 gap-3 sm:gap-4 pl-3 sm:pl-5 py-4 pr-1 focus-visible:outline-primary focus-visible:-outline-offset-2">
        <span className="size-10 shrink-0 grid place-items-center rounded-full bg-secondary font-semibold text-primary text-sm">
          {item.surah}
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2.5 font-semibold">
            {name}
            <span lang="ar" dir="rtl" className="hidden sm:inline font-arabic text-lg font-normal text-primary">{getSurahNameArabic(item.surah)}</span>
          </span>
          <span className="block mt-0.5 text-muted-foreground text-sm">
            {range}{showDate && <> · <time dateTime={item.nextReview}>{due}</time></>}
          </span>
        </span>
        {isDone && <CheckCircle className="size-4 text-primary" aria-label="Done today" />}
        <span className="text-sm font-semibold text-primary flex items-center gap-1">
          <span className="max-[380px]:hidden">{action}</span>
          <ChevronRight size={18} className="motion-safe:transition-transform group-hover:translate-x-0.5"/>
        </span>
      </Link>
      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogTrigger className="rounded-lg size-11 sm:mr-2 grid place-items-center hover:bg-muted text-muted-foreground"
          aria-label={'More actions for '+name+', '+range}>
          <MoreVertical size={18}/>
        </DialogTrigger>
        <DialogContent className="bg-card gap-1 rounded-2xl p-4 sm:max-w-sm max-h-[90dvh] overflow-y-auto">
          <DialogTitle className="px-3 pt-2 pr-7">{name} · {range}</DialogTitle>
          <DialogDescription className="px-3 pb-3 pt-1">
            {item.isBeginner && 'Learning · '}{item.interval === 1 ? 'Daily' : 'Every '+item.interval+' days'} · {item.reviewCount} {item.reviewCount === 1 ? 'review' : 'reviews'}
            <span className="block mt-1">{days < 0 ? 'Overdue since '+date : 'Next review · '+due}</span>
            {item.description && <span className="block mt-2 break-words">{item.description}</span>}
          </DialogDescription>
          {!isDone && <button className={menuAction} onClick={() => {setMenuOpen(false); onQuickRate()}}><Zap size={18}/>Quick rate</button>}
          <Link className={menuAction} href={url+'&reader=1'}><BookOpen size={18}/>Open in Quran</Link>
          <button className={menuAction} onClick={() => {setMenuOpen(false); onEdit()}}><Edit size={18}/>Edit review</button>
          <button className={menuAction+' text-destructive hover:bg-destructive/10'} onClick={() => {setMenuOpen(false); onDelete()}}><Trash2 size={18}/>Delete review</button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface EditItemFormProps {
  item: MemorizationItem;
  onSave: (item: MemorizationItem) => Promise<void>;
  onCancel: () => void;
}

type FamiliarityLevel = 'new' | 'familiar' | 'confident';

const FAMILIARITY_META: Record<FamiliarityLevel, { age: number; isBeginner: boolean; stability: number; difficulty: number }> = {
  new:       { age: 0,  isBeginner: true,  stability: 1,   difficulty: 5 },
  familiar:  { age: 14, isBeginner: false, stability: 2.3, difficulty: 5 },
  confident: {    age: 90, isBeginner: false, stability: 8.3, difficulty: 3 },
};

function deriveFamiliarity(item: MemorizationItem): FamiliarityLevel {
  if (item.isBeginner) return 'new';
  if ((item.memorizationAge ?? 0) >= 60 || (item.stability ?? 0) >= 7) return 'confident';
  return 'familiar';
}

function EditItemForm({ item, onSave, onCancel }: EditItemFormProps) {
  const [surah, setSurah] = useState(item.surah);
  const [start, setStart] = useState(String(item.ayahStart));
  const [end, setEnd] = useState(String(item.ayahEnd));
  const [familiarity, setFamiliarity] = useState<FamiliarityLevel>(deriveFamiliarity(item));
  const [nextReview, setNextReview] = useState(item.nextReview);
  const [interval, setIntervalDays] = useState(String(item.interval));
  const [count, setCount] = useState(String(item.reviewCount));
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const valid = validateAyahRange(surah, Number(start), Number(end)) && !!nextReview &&
    Number(interval) >= 1 && !!count && Number(count) >= 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || saving) return;
    const ayahStart = Number(start), ayahEnd = Number(end);
    const id = generateMemorizationId(surah, ayahStart, ayahEnd);
    const fam = FAMILIARITY_META[familiarity];
    const changed = familiarity !== deriveFamiliarity(item);
    const reviewCount = Number(count);
    const ruku = getRukuRange(surah, ayahStart, ayahEnd, rukuStarts);
    setSaving(true);
    setFailed(false);
    try {
      await onSave({
        ...item, id, surah, ayahStart, ayahEnd, interval: Number(interval), nextReview, reviewCount,
        rukuStart: ruku.startRuku, rukuEnd: ruku.endRuku, rukuCount: ruku.rukuCount,
        completedToday: nextReview <= getTodayISODate() ? undefined : item.completedToday,
        ...(changed && {
          isBeginner: fam.isBeginner, memorizationAge: fam.age,
          beginnerStartedAtReview: fam.isBeginner ? reviewCount : undefined,
          stability: fam.stability, difficulty: fam.difficulty,
        }),
      });
    } catch {
      setSaving(false);
      setFailed(true);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-sm">
      <label className="block font-medium">Surah
        <select value={surah} className="w-full mt-1.5 rounded-xl p-3 border bg-card" onChange={e => {
          const next = Number(e.target.value);
          setSurah(next);
          setStart('1');
          setEnd(String(getAyahCount(next)));
        }}>
          {surahList.map(s => <option key={s.number} value={s.number}>{s.number}. {s.englishName} · {s.numberOfAyahs} ayahs</option>)}
        </select>
      </label>
      <AyahRangeFields surah={surah} start={start} end={end} onChange={(a,b) => {setStart(a); setEnd(b)}}/>
      <label className="block font-medium">Next review
        <input className="block w-full mt-1.5 rounded-xl p-3 border bg-card" type="date" required
          value={nextReview} onChange={e => setNextReview(e.target.value)}/>
      </label>
      <div>
        <h3 className="font-medium mb-2">How well do you know it?</h3>
        <div className="grid grid-cols-3 rounded-xl p-1 bg-muted">
          {(Object.keys(FAMILIARITY_META) as FamiliarityLevel[]).map(level =>
            <button type="button" key={level} aria-pressed={familiarity === level}
              className="min-h-11 font-medium rounded-lg capitalize text-muted-foreground hover:text-primary aria-pressed:bg-card aria-pressed:shadow-sm aria-pressed:text-primary"
              onClick={() => setFamiliarity(level)}>{level}</button>)}
        </div>
      </div>
      <details className="group">
        <summary className="flex items-center justify-between cursor-pointer min-h-10 text-primary font-medium">
          Interval and review history <ChevronDown size={16} className="group-open:rotate-180"/>
        </summary>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <label>Interval in days<input type="number" min={1} required inputMode="numeric" value={interval}
            className="w-full mt-1 rounded-lg p-3 border" onChange={e => setIntervalDays(e.target.value.replace(/\D/g,''))}/></label>
          <label>Reviews completed<input type="number" min={0} required inputMode="numeric" value={count}
            className="w-full mt-1 rounded-lg p-3 border" onChange={e => setCount(e.target.value.replace(/\D/g,''))}/></label>
        </div>
      </details>
      {failed && <p role="alert" className="text-destructive">Couldn’t save. Check whether this passage is already scheduled.</p>}
      <div className="flex gap-3">
        <Button type="button" variant="ghost" size="xl" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" className="flex-1" size="xl" disabled={!valid || saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
      </div>
    </form>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  
  // Loading states
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Data states
  const [items, setItems] = useState<MemorizationItem[]>([]);
  const [dueItems, setDueItems] = useState<MemorizationItem[]>([]);
  const [mistakes, setMistakes] = useState<MistakeData[]>([]);
  const [section, setSection] = useState('Today');
  const [last, setLast] = useState<{page:number; surah:number; ayah:number}>();
  useEffect(() => {
    loadLastPage().then(page => {
      const first = pageReferences(page)[0];
      if (!first) return;
      const [s,a] = (localStorage.getItem('reader-position') || '').split(':').map(Number);
      setLast(pageForAyah(s,a) === page ? {page,surah:s,ayah:a} :
        {page, surah:first.surah.number, ayah:first.numberInSurah});
    }).catch(() => {});
  }, []);
  
  // UI states
  const [expandedSurahs, setExpandedSurahs] = useState<Set<number>>(new Set());
  const [editingItem, setEditingItem] = useState<MemorizationItem | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [showMistakeDeleteConfirm, setShowMistakeDeleteConfirm] = useState<{ surah: number; ayah?: number; deleteAll?: boolean } | null>(null);
  const [reviewingItem, setReviewingItem] = useState<MemorizationItem | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [reviewSettings, setReviewSettings] = useState<ReviewSettings>(DEFAULT_SETTINGS);
  const [bookmarks, setBookmarks] = useState<BookmarkType[]>([]);

  const [todayISO, setTodayISO] = useState(() => getTodayISODate());

  // Reconcile asynchronously synced preferences and calendar rollover.
  useEffect(() => {
    const refresh = () => { setReviewSettings(getReviewSettings()); setTodayISO(getTodayISODate()); };
    refresh();
    window.addEventListener(REVIEW_SETTINGS_EVENT, refresh);
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(() => setTodayISO(getTodayISODate()), 60_000);
    return () => {
      window.removeEventListener(REVIEW_SETTINGS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
      window.clearInterval(timer);
    };
  }, []);

  // Load bookmarks on mount
  useEffect(() => {
    getBookmarks().then(setBookmarks).catch(() => {});
  }, []);

  // Optimized data loading with caching
  const loadAllData = useCallback(async (showLoading = true) => {
    try {
      // Load data in parallel
      const [allItems, mistakesList] = await Promise.all([
        getAllMemorizationItems(),
        getMistakesList()
      ]);
      
      // Reset daily completions for items completed on previous days
      const resetItems = resetDailyCompletions(allItems);
      
      // Update allItems with the reset items
      const finalItems = resetItems;
      
      const due = getDueItems(finalItems).filter(item => item.completedToday !== todayISO);

      setItems(finalItems);
      setDueItems(due);
      setMistakes(mistakesList);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      if (showLoading) {
        setIsLoading(false);
      }
    }
  }, [todayISO]);

  // Load data on mount
  useEffect(() => {
    loadAllData();

  }, [loadAllData]);

  useEffect(() => {
    const refresh = () => {
      void loadAllData(false);
      void getBookmarks().then(setBookmarks);
    };
    window.addEventListener(SYNC_DATA_EVENT, refresh);
    return () => window.removeEventListener(SYNC_DATA_EVENT, refresh);
  }, [loadAllData]);

  // Refresh data every 5 minutes instead of every minute to reduce load
  useEffect(() => {
    const interval = setInterval(() => {
      startTransition(() => {
        loadAllData(false);
      });
    }, 300000);
    return () => clearInterval(interval);
  }, [loadAllData]);

  // Helper function to parse ISO date string as local date
  const parseLocalDate = useCallback((isoDateString: string) => {
    const [year, month, day] = isoDateString.split('-').map(Number);
    return new Date(year, month - 1, day); // month - 1 because months are 0-indexed
  }, []);

  const handleDelete = useCallback(async (itemId: string) => {
    try {
      // Optimistic update - remove from UI immediately
      setItems(prevItems => prevItems.filter(item => item.id !== itemId));
      setDueItems(prevDue => prevDue.filter(item => item.id !== itemId));
      
      setShowDeleteConfirm(null);
      
      // Delete from storage in background
      await removeMemorizationItem(itemId);
    } catch (error) {
      console.error('Error deleting item:', error);
      // Reload data on error to ensure consistency
      await loadAllData(false);
    }
  }, [loadAllData]);

  const handleDeleteMistake = useCallback(async (surahNumber: number, ayahNumber: number) => {
    try {
      // Optimistic update - remove from UI immediately
      setMistakes(prevMistakes =>
        prevMistakes.filter(mistake =>
          !(mistake.surah === surahNumber && mistake.ayah === ayahNumber)
        )
      );

      setShowMistakeDeleteConfirm(null);

      // Delete from storage in background
      await removeMistake(surahNumber, ayahNumber);
    } catch (error) {
      console.error('Error deleting mistake:', error);
      // Reload data on error to ensure consistency
      await loadAllData(false);
    }
  }, [loadAllData]);

  const handleDeleteAllMistakesInSurah = useCallback(async (surahNumber: number) => {
    try {
      // Get the mistakes for this surah from current state BEFORE optimistic update
      const surahMistakes = mistakes.filter(m => m.surah === surahNumber);

      // Optimistic update - remove all mistakes for this surah from UI immediately
      setMistakes(prevMistakes =>
        prevMistakes.filter(mistake => mistake.surah !== surahNumber)
      );

      setShowMistakeDeleteConfirm(null);

      // Delete each mistake from storage
      for (const mistake of surahMistakes) {
        await removeMistake(surahNumber, mistake.ayah);
      }
    } catch (error) {
      console.error('Error deleting mistakes:', error);
      // Reload data on error to ensure consistency
      await loadAllData(false);
    }
  }, [mistakes, loadAllData]);

  const handleEdit = useCallback((item: MemorizationItem) => {
    setEditingItem(item);
  }, []);

  const handleSaveEdit = useCallback(async (updatedItem: MemorizationItem) => {
    if (!editingItem) return;
    if (updatedItem.id !== editingItem.id) {
      await replaceReviewRange(editingItem.id, updatedItem);
    } else {
      await updateMemorizationItem(updatedItem);
    }
    setEditingItem(null);
    await loadAllData(false);
  }, [editingItem, loadAllData]);

  const handleCancelEdit = useCallback(() => {
    setEditingItem(null);
  }, []);

  // Group mistakes by surah - memoized
  const groupedMistakes = useMemo(() => {
    const grouped: { [surah: number]: MistakeData[] } = {};
    mistakes.forEach(mistake => {
      if (!grouped[mistake.surah]) {
        grouped[mistake.surah] = [];
      }
      grouped[mistake.surah].push(mistake);
    });
    
    // Sort ayahs within each surah
    Object.keys(grouped).forEach(surah => {
      grouped[parseInt(surah)].sort((a, b) => a.ayah - b.ayah);
    });
    
    return grouped;
  }, [mistakes]);

  const toggleSurahExpansion = useCallback((surahNumber: number) => {
    setExpandedSurahs(prev => {
      const newSet = new Set(prev);
      if (newSet.has(surahNumber)) {
        newSet.delete(surahNumber);
      } else {
        newSet.add(surahNumber);
      }
      return newSet;
    });
  }, []);

  const refreshData = useCallback(() => {
    setIsRefreshing(true);
    startTransition(() => {
      loadAllData(false).finally(() => {
        setIsRefreshing(false);
      });
    });
  }, [loadAllData]);

  // Helper to sort items by nextReview ascending, then by surah number ascending for same-day items
  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const dateA = new Date(a.nextReview).getTime();
      const dateB = new Date(b.nextReview).getTime();
      if (dateA !== dateB) return dateA - dateB;
      // If same date, sort by surah number ascending
      if (a.surah !== b.surah) return a.surah - b.surah;
      // If same surah, sort by ayahStart ascending
      return a.ayahStart - b.ayahStart;
    });
  }, [items]);

  const todayList = addedIds.length
    ? [...dueItems].sort((a,b) => Number(addedIds.includes(b.id)) - Number(addedIds.includes(a.id)))
    : dueItems;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader pageType="home" onRefresh={refreshData} />

      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
        {isRefreshing && <span role="status" className="sr-only">Refreshing reviews</span>}
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-xl min-[360px]:text-2xl sm:text-3xl font-semibold tracking-tight">My reviews</h1>
          <div className="flex items-center gap-2">
            <button className="reader-tool h-11" onClick={() => setShowSettings(true)} aria-label="Review settings" title="Review settings">
              <Settings size={18}/><span className="hidden sm:inline">Settings</span>
            </button>
            <Button size="lg" className="max-[360px]:px-2" onClick={() => setShowAddModal(true)}><BookPlus className="max-[360px]:hidden"/>Add review</Button>
          </div>
        </div>
        <Link href={last ? `/quran?ayah=${last.surah}:${last.ayah}` : '/quran'}
          className="relative overflow-hidden flex items-center justify-between bg-[#104e42] text-white rounded-2xl px-6 py-7 sm:px-9 sm:py-8 group">
          <svg aria-hidden="true" className="absolute right-0 top-0 h-full w-1/2 opacity-30" width="100%" height="100%">
            <defs><pattern id="tile" width="82" height="82" patternUnits="userSpaceOnUse">
              <path d="M41 0 70 12 82 41 70 70 41 82 12 70 0 41 12 12Z M41 0 41 17 58 0 82 24 65 41 82 58 58 82 41 65 24 82 0 58 17 41 0 24 24 0 41 17 58 24 65 41 58 58 41 65 24 58 17 41 24 24 41 17 M12 12 70 12 70 70 12 70Z M0 41 41 0 82 41 41 82Z" fill="none" stroke="#b5d8bf" strokeWidth=".8"/>
            </pattern></defs>
            <rect width="100%" height="100%" fill="url(#tile)" style={{maskImage:'linear-gradient(to right, transparent, black)'}}/>
          </svg>
          <div className="relative">
            <span className="flex items-center gap-2 text-sm font-medium text-emerald-100"><BookOpen size={17}/>Continue reading</span>
            <p className="mt-3 text-3xl sm:text-4xl font-serif">{last ? getSurahName(last.surah) : 'Quran'}</p>
            <p className="mt-2 text-sm text-emerald-50">{last ? `Ayah ${last.surah}:${last.ayah} · Page ${last.page}` : '\u00a0'}</p>
          </div>
          <div className="relative flex items-center gap-5">
            <span className="hidden sm:inline font-arabic text-4xl" lang="ar" dir="rtl">{last && getSurahNameArabic(last.surah)}</span>
            <span className="size-10 bg-white text-[#104e42] rounded-full grid place-items-center group-hover:translate-x-1 transition-transform"><ChevronRight size={20}/></span>
          </div>
        </Link>
        <div className="grid grid-cols-4 sm:flex sm:gap-7 border-b my-6">
          {['Today','Passages','Mistakes','Bookmarks'].map((label,i) =>
            <button key={label} aria-pressed={section === label} onClick={() => setSection(label)}
              className="border-b-2 border-transparent aria-pressed:border-primary aria-pressed:text-primary text-xs sm:text-sm font-semibold text-muted-foreground py-3">
              {label}<span className="hidden sm:inline ml-2 text-xs font-medium">{!isLoading && [dueItems.length, items.length, mistakes.length, bookmarks.length][i]}</span>
            </button>
          )}
        </div>

        {isLoading && <LoadingPlaceholder view="dashboard"/>}
        {((section === 'Today' && dueItems.length > 0) || (section === 'Passages' && items.length > 0)) && (
          <section className="mb-8">
            <h2 className="mb-3 text-lg font-semibold">{section === 'Today' ? 'Ready to review' : 'All passages'}</h2>
            <div className="divide-y rounded-2xl border overflow-hidden">
              {(section === 'Today' ? todayList : sortedItems).map(item =>
                <ReviewRow key={item.id} item={item} isDone={item.completedToday === todayISO}
                  showDate={section === 'Passages'}
                  onQuickRate={() => setReviewingItem(item)}
                  onEdit={() => handleEdit(item)}
                  onDelete={() => setShowDeleteConfirm(item.id)}
                />
              )}
            </div>
          </section>
        )}

        {/* ─── Mistakes ─── */}
        {section === 'Mistakes' && mistakes.length > 0 && (
          <section className="mb-8">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
              Mistakes ({mistakes.length})
            </h2>
            <div className="space-y-2">
              {Object.entries(groupedMistakes).map(([surah, surahMistakes]) => {
                const surahNumber = parseInt(surah);
                const englishName = surahList.find((s) => s.number === surahNumber)?.englishName || getSurahName(surahNumber);
                const arabicName = getSurahNameArabic(surahNumber);
                const isExpanded = expandedSurahs.has(surahNumber);

                let ayahRanges: { start: number; end: number; mistakes: MistakeData[] }[] = [];
                let currentRange: { start: number; end: number; mistakes: MistakeData[] } | null = null;
                const sortedMistakes = [...surahMistakes].sort((a, b) => a.ayah - b.ayah);
                sortedMistakes.forEach((mistake) => {
                  if (!currentRange) {
                    currentRange = { start: mistake.ayah, end: mistake.ayah, mistakes: [mistake] };
                  } else if (mistake.ayah === currentRange.end + 1) {
                    currentRange.end = mistake.ayah;
                    currentRange.mistakes.push(mistake);
                  } else {
                    ayahRanges.push(currentRange);
                    currentRange = { start: mistake.ayah, end: mistake.ayah, mistakes: [mistake] };
                  }
                });
                if (currentRange) ayahRanges.push(currentRange);
                ayahRanges = ayahRanges.sort((a, b) => a.start - b.start);

                return (
                  <div
                    key={surah}
                    className={`rounded-[var(--radius-lg)] border overflow-hidden transition-colors ${
                      isExpanded ? 'border-warning/30' : 'border-warning/20'
                    } bg-warning/[0.03]`}
                  >
                    <div className="flex items-center justify-between px-4 py-3">
                      <button
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        onClick={() => toggleSurahExpansion(surahNumber)}
                      >
                        <div className="w-8 h-8 rounded-full bg-warning/15 text-warning text-xs font-bold flex items-center justify-center flex-shrink-0">
                          {surahNumber}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-foreground truncate">{englishName}</span>
                            <span className="font-arabic text-accent text-base" dir="rtl">{arabicName}</span>
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {surahMistakes.length} {surahMistakes.length === 1 ? 'mistake' : 'mistakes'}
                            {ayahRanges.length > 1 ? ` in ${ayahRanges.length} ranges` : ''}
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        )}
                      </button>
                      <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                        <Button asChild size="sm" className="h-8 px-3 text-xs bg-warning text-warning-foreground hover:bg-warning/90">
                          <Link href={`/quran?surah=${surahNumber}&ayah=${ayahRanges[0].start}`}>
                            Review
                          </Link>
                        </Button>
                        <button
                          className="w-8 h-8 flex items-center justify-center rounded-[var(--radius-sm)] hover:bg-destructive/10 transition-colors"
                          onClick={() => setShowMistakeDeleteConfirm({ surah: surahNumber, deleteAll: true })}
                          aria-label="Remove all mistakes in this surah"
                          type="button"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-warning/15 bg-warning/[0.02]">
                        {ayahRanges.map((range, rangeIndex) => {
                          const ayahText = range.start === range.end ? `${range.start}` : `${range.start}-${range.end}`;
                          return (
                            <div
                              key={rangeIndex}
                              className="flex items-center justify-between px-4 py-2.5 border-b last:border-b-0 border-warning/10 hover:bg-warning/[0.04] transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-1.5 h-1.5 rounded-full bg-warning flex-shrink-0" />
                                <div className="min-w-0">
                                  <div className="font-medium text-sm text-foreground">Ayah {ayahText}</div>
                                  <div className="text-xs text-muted-foreground">{range.mistakes.length} {range.mistakes.length === 1 ? 'mark' : 'marks'}</div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 flex-shrink-0">
                                <Button asChild size="sm" variant="ghost" className="h-7 px-2.5 text-xs">
                                  <Link href={`/quran?surah=${surahNumber}&ayah=${range.start}`}>
                                    Review
                                  </Link>
                                </Button>
                                <button
                                  className="w-7 h-7 flex items-center justify-center rounded-[var(--radius-sm)] hover:bg-destructive/10 transition-colors"
                                  onClick={() => setShowMistakeDeleteConfirm({ surah: surahNumber, ayah: range.start, deleteAll: false })}
                                  aria-label="Remove this mistake"
                                  type="button"
                                >
                                  <Trash2 className="h-3 w-3 text-destructive" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ─── Bookmarks ─── */}
        {section === 'Bookmarks' && bookmarks.length > 0 && (
          <section className="mb-8">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2">
              <Bookmark className="w-3.5 h-3.5 text-accent" />
              Bookmarks ({bookmarks.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {[...bookmarks]
                .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
                .map((bm) => (
                  <div
                    key={bm.id}
                    className="group relative flex items-center gap-3 rounded-[var(--radius-lg)] border border-border bg-card p-3 hover:border-accent/30 hover:bg-accent/[0.03] transition-all cursor-pointer"
                    onClick={() => {
                      if (bm.type === 'ayah' && bm.surah && bm.ayah) {
                        router.push(`/quran?ayah=${bm.surah}:${bm.ayah}`);
                      } else {
                        router.push(`/quran?page=${bm.page || 1}`);
                      }
                    }}
                  >
                    <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-accent/10 flex items-center justify-center flex-shrink-0">
                      <Bookmark className="w-4 h-4 text-accent fill-accent" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {bm.surahName || `Page ${bm.page}`}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {bm.type === 'page' ? `Page ${bm.page}` : `${bm.surah}:${bm.ayah}`}
                      </p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeBookmark(bm.id).then(() => {
                          setBookmarks(prev => prev.filter(b => b.id !== bm.id));
                        });
                      }}
                      className="size-7 flex items-center justify-center rounded-[var(--radius-sm)] text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all flex-shrink-0"
                      title="Remove bookmark"
                      aria-label="Remove bookmark"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
            </div>
          </section>
        )}

        {!isLoading && ((section === 'Today' && !dueItems.length) || (section === 'Passages' && !items.length) ||
          (section === 'Mistakes' && !mistakes.length) || (section === 'Bookmarks' && !bookmarks.length)) && (
          <div className="rounded-2xl border border-border bg-card px-6 py-10 text-center">
            {section === 'Bookmarks' ? <Bookmark className="mx-auto text-primary mb-3"/> : <CheckCircle className="mx-auto text-primary mb-3"/>}
            <h2 className="text-xl font-semibold tracking-tight">
              {section === 'Bookmarks' ? 'No bookmarks yet' : section === 'Mistakes' ? 'No mistakes marked' :
                items.length ? 'All caught up' : 'Choose your first passage'}
            </h2>
            <p className="text-muted-foreground text-sm mt-2 mb-5">
              {section === 'Bookmarks' ? 'Use the bookmark beside any ayah or page to save it here.' :
               section === 'Mistakes' ? 'Open the menu beside an ayah to mark it for extra practice.' :
               items.length ? 'Your next review is scheduled for '+parseLocalDate(sortedItems[0].nextReview).toLocaleDateString(undefined,{month:'long',day:'numeric'})+'.' :
               'Pick the ayahs you’re memorizing. Your daily reviews will appear here.'}
            </p>
            {section === 'Bookmarks' || section === 'Mistakes'
              ? <Button asChild variant="outline"><Link href="/quran">Open Quran</Link></Button>
              : items.length ? <Button variant="outline" onClick={() => setSection('Passages')}>View passages</Button>
              : <Button variant="outline" onClick={() => setShowAddModal(true)}>Choose passage</Button>}
          </div>
        )}

        {/* ─── Edit Modal ─── */}
        {editingItem && (
          <Dialog open onOpenChange={() => setEditingItem(null)}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card rounded-2xl">
              <DialogHeader>
                <DialogTitle>Edit review</DialogTitle>
                <DialogDescription>
                  {formatAyahRange(editingItem.surah, editingItem.ayahStart, editingItem.ayahEnd)}
                </DialogDescription>
              </DialogHeader>
              <EditItemForm item={editingItem} onSave={handleSaveEdit} onCancel={handleCancelEdit} />
            </DialogContent>
          </Dialog>
        )}

        {/* ─── Quick Review Modal ─── */}
        {reviewingItem && (
          <ReviewRatingDialog quick
            item={reviewingItem}
            onClose={() => setReviewingItem(null)}
            onSubmit={async (rating) => {
              const updated = updateInterval(reviewingItem, rating);
              await updateMemorizationItem(updated);
              await loadAllData(false);
            }}
          />
        )}

        {/* ─── Add Review Modal (from home) ─── */}
        <EnhancedMemorizationModal
          isOpen={showAddModal}
          currentPage={0}
          currentSurah={0}
          pageData={null}
          items={items}
          onAdded={async reviews => {
            setAddedIds(reviews.map(review => review.id));
            setSection('Today');
            await loadAllData(false);
          }}
          onClose={() => setShowAddModal(false)}
        />

        {/* ─── Delete Confirmation ─── */}
        <AlertDialog open={!!showDeleteConfirm} onOpenChange={() => setShowDeleteConfirm(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this review item?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently remove this passage from your review schedule. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => showDeleteConfirm && handleDelete(showDeleteConfirm)}
                className="bg-destructive text-white hover:bg-destructive/90"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* ─── Mistake Delete Confirmation ─── */}
        <AlertDialog open={!!showMistakeDeleteConfirm} onOpenChange={() => setShowMistakeDeleteConfirm(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {showMistakeDeleteConfirm?.deleteAll ? 'Remove all mistakes for this surah?' : 'Remove this mistake mark?'}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {showMistakeDeleteConfirm?.deleteAll ? (
                  <>
                    This will remove all {groupedMistakes[showMistakeDeleteConfirm.surah]?.length || 0} mistake marks for{' '}
                    {showMistakeDeleteConfirm && getSurahName(showMistakeDeleteConfirm.surah)}. You can always mark them again while reading.
                  </>
                ) : (
                  <>
                    This will remove the mistake mark for {showMistakeDeleteConfirm && getSurahName(showMistakeDeleteConfirm.surah)}{' '}
                    Ayah {showMistakeDeleteConfirm?.ayah}. You can always mark it again while reading.
                  </>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (showMistakeDeleteConfirm) {
                    if (showMistakeDeleteConfirm.deleteAll) {
                      handleDeleteAllMistakesInSurah(showMistakeDeleteConfirm.surah);
                    } else if (showMistakeDeleteConfirm.ayah) {
                      handleDeleteMistake(showMistakeDeleteConfirm.surah, showMistakeDeleteConfirm.ayah);
                    }
                  }
                }}
                className="bg-destructive text-white hover:bg-destructive/90"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                {showMistakeDeleteConfirm?.deleteAll ? 'Remove All' : 'Remove'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* ─── Review Settings Modal ─── */}
        {showSettings && (
          <ReviewSettingsModal
            settings={reviewSettings}
            onClose={() => setShowSettings(false)}
            onSave={(newSettings) => {
              setReviewSettings(newSettings);
              saveReviewSettings(newSettings);
              saveReviewSettingsDb(newSettings);
              setShowSettings(false);
            }}
          />
        )}
      </main>
    </div>
  );
}

/* ─── Review Settings Modal ─── */
function ReviewSettingsModal({
  settings,
  onClose,
  onSave,
}: {
  settings: ReviewSettings;
  onClose: () => void;
  onSave: (settings: ReviewSettings) => void;
}) {
  const [localSettings, setLocalSettings] = useState<ReviewSettings>(settings);
  const [wordByWord, setWordByWord] = useState(false);

  // Load word-by-word setting on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setWordByWord(localStorage.getItem('showWordByWordTooltip') === 'true');
    }
  }, []);

  const toggleWordByWord = (value: boolean) => {
    setWordByWord(value);
    if (typeof window !== 'undefined') {
      localStorage.setItem('showWordByWordTooltip', value ? 'true' : 'false');
    }
    // Also sync to DB
    import('@/lib/storageService').then(({ saveUISettings }) => {
      saveUISettings({ showWordByWordTooltip: value });
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-overlay"
      style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }}
    >
      <div className="bg-card text-card-foreground rounded-[var(--radius-2xl)] w-full max-w-md max-h-[90vh] shadow-2xl border border-border flex flex-col animate-fade-in-up overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[var(--radius)] bg-accent/15 flex items-center justify-center flex-shrink-0">
              <Settings className="w-4 h-4 text-accent" />
            </div>
            <h3 className="text-base font-bold font-serif-header text-foreground">Review Method</h3>
          </div>
          <button
            className="w-8 h-8 flex items-center justify-center rounded-[var(--radius-sm)] hover:bg-muted transition-colors flex-shrink-0"
            onClick={onClose}
            aria-label="Close"
            type="button"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Algorithm selection */}
          <div>
            <p className="text-sm font-medium text-foreground mb-1">How should reviews be scheduled?</p>
            <p className="text-xs text-muted-foreground mb-4">This controls when passages come back for review after you rate them. You can change this anytime — existing passages will use the new method on their next review.</p>
            <div className="space-y-2.5">
              {(Object.keys(ALGORITHM_INFO) as AlgorithmType[]).map((algo) => {
                const info = ALGORITHM_INFO[algo];
                const isSelected = localSettings.algorithm === algo;
                return (
                  <button
                    key={algo}
                    onClick={() => setLocalSettings({ ...localSettings, algorithm: algo })}
                    className={`w-full text-left p-4 rounded-[var(--radius-lg)] border transition-colors ${
                      isSelected
                        ? 'border-accent/40 bg-accent/[0.06]'
                        : 'border-border hover:border-accent/20 hover:bg-muted/30'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      {isSelected ? (
                        <CheckCircle className="w-4 h-4 text-accent flex-shrink-0" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border-2 border-muted-foreground/30 flex-shrink-0" />
                      )}
                      <span className="font-semibold text-sm text-foreground">{info.name}</span>
                      {info.recommended && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-accent bg-accent/10 px-1.5 py-0.5 rounded-[var(--radius-xs)]">
                          <Sparkles className="w-2.5 h-2.5" />
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mb-1.5">{info.shortDesc}</p>
                    {isSelected && (
                      <p className="text-xs text-muted-foreground leading-relaxed mt-2 pt-2 border-t border-border/50">
                        {info.details}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <a href="/review-simulator" className="block text-sm text-accent underline">Open revision simulator</a>
          <p className="text-xs text-muted-foreground">Easy: fluent unaided recall. Medium: recalled unaided with effort. Hard: needed help or forgot.</p>
          {/* Per-passage beginner mode info */}
          <div className="pt-4 border-t border-border">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-accent/15 flex items-center justify-center flex-shrink-0">
                <GraduationCap className="w-4 h-4 text-accent" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Learning mode</p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  Choose New when you add or edit a passage to practice it more often. The first five successful reviews on separate days cap the intervals at 1, 1, 2, 3 and 5 days. A Hard rating restarts progress.
                </p>
              </div>
            </div>
          </div>

          {/* Word-by-word tooltip toggle */}
          <div className="pt-4 border-t border-border">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 flex-1">
                <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-accent/15 flex items-center justify-center flex-shrink-0">
                  <BookOpen className="w-4 h-4 text-accent" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Word-by-word translation</p>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Tap any Arabic word in the Quran to see its translation. Useful for learning word meanings while reading.
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={wordByWord}
                onClick={() => toggleWordByWord(!wordByWord)}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${
                  wordByWord ? 'bg-accent' : 'bg-muted'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    wordByWord ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-border flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button className="flex-1" onClick={() => onSave(localSettings)}>Save</Button>
        </div>
      </div>
    </div>
  );
}
