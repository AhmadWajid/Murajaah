'use client';

import { useState, useEffect, useMemo, useCallback, useTransition } from 'react';
import Link from 'next/link';
import { getAllMemorizationItems, updateMemorizationItem, removeMemorizationItem, getMistakesList, removeMistake, replaceReviewRange, saveReviewSettings as saveReviewSettingsDb, getBookmarks, removeBookmark, Bookmark as BookmarkType } from '@/lib/storageService';
import { PracticePicker } from '@/components/MistakeGroups';
import { groupMistakesBySurah, wordCountLabel } from '@/lib/mistakes';
import { MistakeData } from '@/lib/storageService';
import { addDaysInUserTimeZone, generateMemorizationId, getTodayISODate } from '@/lib/utils';
import { MemorizationItem, resetDailyCompletions, getDueItems, dailyWorkload } from '@/lib/spacedRepetition';
import { ReviewSettings, getReviewSettings, earlierReview, dailyTarget, REVIEW_PACES, ReviewPace, ALGORITHM_INFO, AlgorithmType, DEFAULT_SETTINGS, REVIEW_SETTINGS_EVENT } from '@/lib/reviewAlgorithms';
import { formatAyahRange, getAyahCount, validateAyahRange, getSurahName, getSurahNameArabic } from '@/lib/quran';
import { getRukuRange } from '@/lib/rukuService';
import AyahRangeFields from '@/components/AyahRangeFields';
import { rukuStarts, pageReferences, pageForAyah, surahList } from '@/lib/readerIndex';
import { loadLastPage } from '@/lib/storageService';
import { Button } from '@/components/ui/button';
import { Play, ChevronDown, ChevronRight, Trash2, CheckCircle, Edit, X, BookOpen, MoreVertical, Zap, Settings, Sparkles, GraduationCap, Plus, Bookmark, CalendarDays, Flag } from 'lucide-react';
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
    <div className="flex items-center bg-card transition-colors hover:bg-secondary/50">
      <Link href={url} aria-label={action+' '+name+', '+range}
        className="group flex items-center flex-1 min-w-0 gap-2 sm:gap-4 pl-3 sm:pl-5 py-4 pr-1 focus-visible:outline-primary focus-visible:-outline-offset-2">
        <span className="size-10 shrink-0 grid place-items-center rounded-full bg-secondary font-semibold text-primary text-sm">
          {item.surah}
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2.5 font-semibold text-sm sm:text-base">
            {name}
            <span lang="ar" dir="rtl" className="hidden sm:inline font-arabic text-lg font-normal text-primary">{getSurahNameArabic(item.surah)}</span>
          </span>
          <span className="block mt-0.5 text-muted-foreground text-xs sm:text-sm">
            {range}{(showDate || days < 0) && <> · <time className="inline-block" dateTime={item.nextReview}>{due}</time></>}
          </span>
        </span>
        <span className="text-xs sm:text-sm font-semibold text-primary flex items-center gap-1 sm:px-3 min-h-10 rounded-xl group-hover:bg-secondary">
          <span className="max-[360px]:hidden">{action}</span>
          <ChevronRight size={18} className="motion-safe:transition-transform group-hover:translate-x-0.5"/>
        </span>
      </Link>
      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogTrigger className="rounded-lg size-11 shrink-0 sm:mr-2 grid place-items-center hover:bg-muted text-muted-foreground"
          aria-label={'More actions for '+name+', '+range}>
          <MoreVertical size={18}/>
        </DialogTrigger>
        <DialogContent className="bg-card gap-1 rounded-2xl p-4 sm:max-w-sm max-h-[90dvh] overflow-y-auto">
          <DialogTitle className="px-3 pt-2 pr-7">{name} · {range}</DialogTitle>
          <DialogDescription className="px-3 pb-3 pt-1">
            {isDone && 'Reviewed today · '}{item.isBeginner && 'Learning · '}{item.reviewCount > 0 && (item.interval+'-day interval · ')}{item.reviewCount} {item.reviewCount === 1 ? 'rating' : 'ratings'}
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
  confident: { age: 90, isBeginner: false, stability: 8.3, difficulty: 3 },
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
  const [manualDate, setManualDate] = useState(false);
  function changeFamiliarity(level: FamiliarityLevel) {
    setFamiliarity(level);
    const changed = level !== deriveFamiliarity(item);
    const days = level === 'new' ? 1 : level === 'familiar' ? 2 : 3;
    setIntervalDays(String(changed ? days : item.interval));
    if (!manualDate) {
      const proposed = addDaysInUserTimeZone(getTodayISODate(), days);
      setNextReview(changed && proposed < item.nextReview ? proposed : item.nextReview);
    }
  }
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
          value={nextReview} onChange={e => {setManualDate(true); setNextReview(e.target.value)}}/>
      </label>
      <div>
        <h3 className="font-medium mb-2">How well do you know it?</h3>
        <div className="grid grid-cols-3 rounded-xl p-1 bg-muted">
          {(Object.keys(FAMILIARITY_META) as FamiliarityLevel[]).map(level =>
            <button type="button" key={level} aria-pressed={familiarity === level}
              className="min-h-11 font-medium rounded-lg capitalize text-muted-foreground hover:text-primary aria-pressed:bg-card aria-pressed:shadow-sm aria-pressed:text-primary"
              onClick={() => changeFamiliarity(level)}>{level}</button>)}
        </div>
      </div>
      <details className="group">
        <summary className="flex items-center justify-between cursor-pointer min-h-10 text-primary font-medium">
          Interval and review history <ChevronDown size={16} className="group-open:rotate-180"/>
        </summary>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <label>Interval in days<input type="number" min={1} required inputMode="numeric" value={interval}
            className="w-full mt-1 rounded-lg p-3 border" onChange={e => setIntervalDays(e.target.value.replace(/\D/g,''))}/></label>
          <label>Ratings recorded<input type="number" min={0} required inputMode="numeric" value={count}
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
  const [, startTransition] = useTransition();
  
  // Loading states
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Data states
  const [items, setItems] = useState<MemorizationItem[]>([]);
  const [mistakes, setMistakes] = useState<MistakeData[]>([]);
  const [section, setSection] = useState('Schedule');
  useEffect(() => {
    // Use a query for cross-page links (the router can duplicate fragments
    // on return), then keep the usual hash for tab switches and reloads.
    const url = new URL(window.location.href);
    if (url.searchParams.get('section') === 'mistakes') {
      url.searchParams.delete('section');
      url.hash = 'mistakes';
      window.history.replaceState(null, '', url);
    }
    const restore = () => setSection(window.location.hash === '#mistakes' ? 'Mistakes'
      : window.location.hash === '#bookmarks' ? 'Bookmarks' : 'Schedule');
    restore();
    window.addEventListener('hashchange', restore);
    return () => window.removeEventListener('hashchange', restore);
  }, []);

  function switchSection(label: string) {
    setSection(label);
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search +
      (label === 'Schedule' ? '' : '#' + label.toLowerCase()));
  }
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

  const loadAllData = useCallback(() => {
    return Promise.all([getAllMemorizationItems(), getMistakesList()])
      .then(([allItems, mistakesList]) => {
        setItems(resetDailyCompletions(allItems));
        setMistakes(mistakesList);
      })
      .catch(error => console.error('Error loading data:', error))
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData, todayISO]);

  useEffect(() => {
    const refresh = () => {
      void loadAllData();
      void getBookmarks().then(setBookmarks);
    };
    window.addEventListener(SYNC_DATA_EVENT, refresh);
    return () => window.removeEventListener(SYNC_DATA_EVENT, refresh);
  }, [loadAllData]);

  // Refresh data every 5 minutes instead of every minute to reduce load
  useEffect(() => {
    const interval = setInterval(() => {
      startTransition(() => {
        loadAllData();
      });
    }, 300000);
    return () => clearInterval(interval);
  }, [loadAllData]);

  const handleDelete = useCallback(async (itemId: string) => {
    try {
      // Optimistic update - remove from UI immediately
      setItems(prevItems => prevItems.filter(item => item.id !== itemId));
      
      setShowDeleteConfirm(null);
      
      // Delete from storage in background
      await removeMemorizationItem(itemId);
    } catch (error) {
      console.error('Error deleting item:', error);
      // Reload data on error to ensure consistency
      await loadAllData();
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
      await loadAllData();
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
      await loadAllData();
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
    await loadAllData();
  }, [editingItem, loadAllData]);

  const handleCancelEdit = useCallback(() => {
    setEditingItem(null);
  }, []);

  const [choosingMistakes, setChoosingMistakes] = useState(false);
  const groupedMistakes = useMemo(() => groupMistakesBySurah(mistakes), [mistakes]);

  const refreshData = useCallback(() => {
    setIsRefreshing(true);
    startTransition(() => {
      loadAllData().finally(() => {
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

  const {todayList, upcoming} = useMemo(() => {
    const todayList = getDueItems(sortedItems).filter(item => item.completedToday !== todayISO);
    const dueIds = new Set(todayList.map(item => item.id));
    if (addedIds.length) todayList.sort((a,b) => Number(addedIds.includes(b.id)) - Number(addedIds.includes(a.id)));
    return {todayList, upcoming: sortedItems.filter(item => !dueIds.has(item.id))};
  }, [sortedItems, todayISO, addedIds]);
  const target = dailyTarget(reviewSettings.dailyAyahs);
  const { completed: reviewedAyahs, remaining: dueAyahs } = dailyWorkload(items, todayISO, todayList);
  const adjustment = useMemo(() => {
    for (const item of upcoming) {
      const suggestion = earlierReview(item, reviewSettings, todayISO);
      if (suggestion) return suggestion;
    }
  }, [upcoming, reviewSettings, todayISO]);

  const sections = [
    {label: 'Schedule', icon: CalendarDays, count: todayList.length},
    {label: 'Mistakes', icon: Flag, count: mistakes.length},
    {label: 'Bookmarks', icon: Bookmark, count: bookmarks.length},
  ];

  function reviewList(list: MemorizationItem[], upcoming: boolean) {
    return <div className="divide-y rounded-2xl border overflow-hidden">
      {list.map(item => <ReviewRow key={item.id} item={item} isDone={item.completedToday === todayISO}
        showDate={upcoming} onQuickRate={() => setReviewingItem(item)}
        onEdit={() => handleEdit(item)} onDelete={() => setShowDeleteConfirm(item.id)}/>)}
    </div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader pageType="home" onRefresh={refreshData} />

      <main className="mx-auto max-w-4xl px-4 py-5 sm:py-7">
        {isRefreshing && <span role="status" className="sr-only">Refreshing reviews</span>}
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-xl min-[360px]:text-2xl sm:text-3xl font-semibold tracking-tight">My reviews</h1>
          <div className="flex items-center gap-2">
            <button className="reader-tool h-11" onClick={() => setShowSettings(true)} aria-label="Review settings" title="Review settings">
              <Settings size={18}/><span className="hidden sm:inline">Settings</span>
            </button>
            <Button size="xl" className="max-[400px]:has-[>svg]:px-3" onClick={() => setShowAddModal(true)}><Plus className="max-[360px]:hidden"/>Add review</Button>
          </div>
        </div>
        <Link href={last ? `/quran?ayah=${last.surah}:${last.ayah}` : '/quran'}
          className="relative overflow-hidden flex items-center justify-between bg-[#104e42] text-white rounded-2xl px-5 py-4 sm:px-7 sm:py-5 group">
          <svg aria-hidden="true" className="absolute right-0 top-0 h-full w-1/2 opacity-30" width="100%" height="100%">
            <defs><pattern id="tile" width="82" height="82" patternUnits="userSpaceOnUse">
              <path d="M41 0 70 12 82 41 70 70 41 82 12 70 0 41 12 12Z M41 0 41 17 58 0 82 24 65 41 82 58 58 82 41 65 24 82 0 58 17 41 0 24 24 0 41 17 58 24 65 41 58 58 41 65 24 58 17 41 24 24 41 17 M12 12 70 12 70 70 12 70Z M0 41 41 0 82 41 41 82Z" fill="none" stroke="#b5d8bf" strokeWidth=".8"/>
            </pattern></defs>
            <rect width="100%" height="100%" fill="url(#tile)" style={{maskImage:'linear-gradient(to right, transparent, black)'}}/>
          </svg>
          <div className="relative">
            <span className="flex items-center gap-2 text-sm font-medium text-emerald-100"><BookOpen size={17}/>Continue reading</span>
            <p className="mt-1 text-2xl sm:text-3xl font-serif">{last ? getSurahName(last.surah) : 'Quran'}</p>
            <p className="mt-1 text-sm text-emerald-50">{last ? `Ayah ${last.surah}:${last.ayah} · Page ${last.page}` : '\u00a0'}</p>
          </div>
          <div className="relative flex items-center gap-5">
            <span className="hidden sm:inline font-arabic text-4xl" lang="ar" dir="rtl">{last && getSurahNameArabic(last.surah)}</span>
            <span className="size-10 bg-white text-[#104e42] rounded-full grid place-items-center group-hover:translate-x-1 transition-transform"><ChevronRight size={20}/></span>
          </div>
        </Link>
        <div role="group" aria-label="Review sections" className="my-5 grid grid-cols-3 rounded-2xl border bg-muted p-1">
          {sections.map(({label,icon: Icon,count}) =>
            <button key={label} aria-pressed={section === label} onClick={() => switchSection(label)}
              className="min-h-11 rounded-xl flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-semibold text-muted-foreground hover:text-primary hover:bg-card/60 aria-pressed:shadow-sm aria-pressed:bg-card aria-pressed:text-primary focus-visible:outline-2 focus-visible:outline-ring">
              <Icon size={16} className="hidden sm:block"/>{label}
              {!isLoading && count > 0 && <span className="hidden min-[400px]:inline-grid place-items-center min-w-5 px-1 h-5 text-xs rounded-md bg-secondary text-primary">{count}</span>}
            </button>
          )}
        </div>

        {isLoading ? <LoadingPlaceholder view="dashboard"/> : section === 'Schedule' && items.length > 0 ? (
          <div className="space-y-5">
            <section aria-label="Daily review progress">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">Today</h2>
                <button onClick={() => setShowSettings(true)} className="text-sm text-primary font-medium py-2">
                  {reviewedAyahs} ayahs · Goal {target}
                </button>
              </div>
              <progress className="block w-full h-1.5 rounded-full overflow-hidden accent-primary" aria-label="Ayahs reviewed today" max={target} value={Math.min(reviewedAyahs, target)}/>
              {dueAyahs > 0 && <p className="mt-2 text-sm text-muted-foreground">
                {dueAyahs} {dueAyahs === 1 ? 'ayah' : 'ayahs'} due
                {reviewedAyahs >= target ? ' · Daily goal met. You can keep going.' :
                  dueAyahs + reviewedAyahs > target ? ' · Try a few passages at a time.' : ''}
              </p>}
            </section>
            {todayList.length ? <section>
              {reviewList(todayList, false)}
            </section> : (
              <p className="flex items-center gap-2 text-primary text-sm font-medium" role="status">
                <CheckCircle size={18}/> All caught up for today
              </p>
            )}
            {upcoming.length > 0 && <section>
              <h2 className="mb-3 text-lg font-semibold">Upcoming</h2>
              {adjustment && <div className="mb-3 rounded-xl bg-secondary p-3 text-sm flex gap-3 items-center justify-between">
                <span>{formatAyahRange(adjustment.surah, adjustment.ayahStart, adjustment.ayahEnd)} is beyond your {adjustment.interval}-day limit.</span>
                <button className="shrink-0 text-primary font-semibold min-h-11" onClick={() => handleEdit(adjustment)}>Bring forward</button>
              </div>}
              {reviewList(upcoming, true)}
            </section>}
          </div>
        ) : section === 'Mistakes' && mistakes.length > 0 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-auto text-base sm:text-lg font-semibold">{mistakes.length} <span className="max-[390px]:hidden">marked </span>{mistakes.length === 1 ? 'ayah' : 'ayahs'}</h2>
              {mistakes.length > 1 && <Dialog open={choosingMistakes} onOpenChange={setChoosingMistakes}>
                <DialogTrigger asChild><Button size="xl" variant="ghost" className="px-2 text-primary">Select</Button></DialogTrigger>
                <DialogContent className="flex flex-col gap-2 p-4 bg-card rounded-2xl sm:max-w-sm max-h-[88dvh] overflow-y-auto">
                  <DialogTitle>Choose mistakes</DialogTitle>
                  <DialogDescription className="sr-only">Choose marked ayahs for this practice session.</DialogDescription>
                  <PracticePicker groups={Object.values(groupedMistakes)} cancel={() => setChoosingMistakes(false)}/>
                </DialogContent>
              </Dialog>}
              <Button asChild size="xl" className="max-[420px]:has-[>svg]:px-3">
                <Link href="/quran?mistakes=all"><Play className="max-[380px]:hidden"/>{mistakes.length === 1 ? 'Practice' : 'Practice all'}</Link>
              </Button>
            </div>
            {Object.entries(groupedMistakes).map(([key, marks]) => {
              const surah = Number(key);
              const name = getSurahName(surah);
              return <section key={key} className="rounded-2xl overflow-hidden border bg-card divide-y">
                <div className="flex items-center pl-4 pr-2 py-2 gap-1 sm:gap-3">
                  <h3 className="mr-auto flex flex-col items-start sm:flex-row sm:items-center sm:gap-3 font-semibold">
                    {name}<span className="font-arabic text-lg text-primary font-normal" lang="ar" dir="rtl">{getSurahNameArabic(surah)}</span>
                  </h3>
                  {marks.length > 1 && Object.keys(groupedMistakes).length > 1 &&
                    <Link className="reader-tool text-primary h-11 shrink-0 max-[420px]:px-1" aria-label={'Practice only '+name}
                      href={'/quran?mistakes=all&surah='+surah}><Play size={14}/><span>Practice<span className="hidden min-[421px]:inline"> surah</span></span></Link>}
                  {marks.length > 1 && <button type="button" className="reader-tool h-11 text-muted-foreground shrink-0 max-[420px]:px-1.5"
                    aria-label={'Clear all mistakes in '+name} onClick={() => setShowMistakeDeleteConfirm({surah, deleteAll:true})}>Clear all</button>}
                </div>
                {marks.map(({ayah, wordPositions}) => <div key={ayah} className="flex items-center pr-2 hover:bg-secondary/40">
                  <Link href={`/quran?mistakes=${surah}:${ayah}`} aria-label={'Practice '+name+', ayah '+ayah+', '+(wordPositions ? wordCountLabel(wordPositions.length) : 'whole ayah')}
                    className="flex flex-1 items-center gap-3 py-4 px-4 text-sm font-medium focus-visible:-outline-offset-2">
                    <Flag className="text-warning shrink-0" size={16}/>
                    <span>Ayah {ayah}<span className="block text-xs text-muted-foreground mt-0.5">
                      {wordPositions ? wordCountLabel(wordPositions.length) : 'Whole ayah'}
                    </span></span>
                    <span className="ml-auto text-primary flex items-center gap-1">Start here<ChevronRight size={16}/></span>
                  </Link>
                  <button className="grid size-11 place-items-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg"
                    onClick={() => setShowMistakeDeleteConfirm({surah, ayah})} aria-label={'Remove mistake at '+name+', ayah '+ayah}>
                    <Trash2 size={16}/>
                  </button>
                </div>)}
              </section>;
            })}
          </div>
        ) : section === 'Bookmarks' && bookmarks.length > 0 ? (
          <div className="rounded-2xl overflow-hidden border bg-card divide-y">
            {[...bookmarks].sort((a,b) => (b.createdAt || '').localeCompare(a.createdAt || '')).map(bm => {
              const isAyah = bm.type === 'ayah' && bm.surah && bm.ayah;
              const ref = isAyah ? 'Ayah '+bm.surah+':'+bm.ayah : 'Page '+(bm.page || 1);
              return <div key={bm.id} className="flex items-center pr-2 hover:bg-secondary/40">
                <Link href={isAyah ? `/quran?ayah=${bm.surah}:${bm.ayah}` : `/quran?page=${bm.page || 1}`}
                  className="flex items-center gap-3 flex-1 min-w-0 p-4 focus-visible:-outline-offset-2">
                  <Bookmark className="shrink-0 text-primary" size={18}/>
                  <span className="flex-1 text-sm font-semibold truncate">{bm.surahName || ref}
                    {bm.surahName && bm.surahName !== ref && <span className="block font-normal text-muted-foreground">{ref}</span>}
                  </span>
                  <ChevronRight size={18} className="text-primary"/>
                </Link>
                <button onClick={async () => {
                  await removeBookmark(bm.id);
                  setBookmarks(prev => prev.filter(b => b.id !== bm.id));
                }} aria-label={'Remove bookmark for '+ref} title="Remove bookmark"
                  className="grid size-11 place-items-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg">
                  <Trash2 size={16}/>
                </button>
              </div>;
            })}
          </div>
        ) : (
          <div className="rounded-2xl border bg-card p-5 sm:p-6 flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[min(100%,15rem)]">
              <h2 className="font-semibold">{section === 'Bookmarks' ? 'No bookmarks yet' :
                section === 'Mistakes' ? 'No mistakes marked' : 'Choose your first passage'}</h2>
              <p className="text-muted-foreground text-sm mt-1">
                {section === 'Bookmarks' ? 'Save a page or ayah while reading to find it here.' :
                 section === 'Mistakes' ? 'Mark words or a whole ayah during review to practice here.' :
                 'Add the ayahs you’re memorizing to start your schedule.'}
              </p>
            </div>
            {section !== 'Schedule' && <Button asChild variant="outline" size="xl"><Link href="/quran">Open Quran</Link></Button>}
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
            item={reviewingItem} items={items}
            onClose={() => setReviewingItem(null)}
            onSubmit={async updated => {
              await updateMemorizationItem(updated);
              await loadAllData();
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
            switchSection('Schedule');
            await loadAllData();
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
              void saveReviewSettingsDb(newSettings);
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
  const [wordByWord, setWordByWord] = useState(() =>
    typeof window !== 'undefined' && localStorage.getItem('showWordByWordTooltip') === 'true');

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
            <h3 className="text-base font-bold font-serif-header text-foreground">Review settings</h3>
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
          <fieldset>
            <legend className="text-sm font-semibold mb-2">Review pace</legend>
            <div className="grid grid-cols-3 rounded-xl bg-muted p-1 gap-1">
              {(Object.keys(REVIEW_PACES) as ReviewPace[]).map(key => (
                <button key={key} aria-pressed={(localSettings.pace ?? DEFAULT_SETTINGS.pace) === key}
                  onClick={() => setLocalSettings({ ...localSettings, pace: key })}
                  className="rounded-lg py-2 text-sm font-medium text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm">
                  {REVIEW_PACES[key].label}
                  <span className="block text-xs font-normal">Up to {REVIEW_PACES[key].maxDays} days</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-2">This is the longest gap after a rating. Choose a shorter gap for more frequent revision.</p>
          </fieldset>
          <div className="border-y py-4">
            <label className="flex justify-between items-center gap-2 text-sm font-semibold">Daily ayah goal
              <input type="number" min={1} max={6236} inputMode="numeric" className="border bg-background rounded-lg px-3 py-2 w-24"
                value={localSettings.dailyAyahs ?? ''} placeholder={String(DEFAULT_SETTINGS.dailyAyahs)}
                onChange={e => setLocalSettings({...localSettings, dailyAyahs: e.target.value ? e.target.valueAsNumber : undefined})}/>
            </label>
            <p className="text-xs text-muted-foreground mt-2">Adaptive and Classic can bring longer gaps forward by up to 3 days to spread out busy days. Each passage counts once a day. All due passages stay visible.</p>
          </div>
          {/* Algorithm selection */}
          <div>
            <p className="text-sm font-medium text-foreground mb-1">How should reviews be scheduled?</p>
            <p className="text-xs text-muted-foreground mb-4">Changes apply when you rate a passage. You can bring older dates forward under Upcoming.</p>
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
          <p className="text-xs text-muted-foreground">Successful early practice keeps your date within the pace limit. If you need help or forget, choose Hard to review tomorrow.</p>
          {/* Per-passage beginner mode info */}
          <div className="pt-4 border-t border-border">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-accent/15 flex items-center justify-center flex-shrink-0">
                <GraduationCap className="w-4 h-4 text-accent" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Learning mode</p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  Choose New when you add or edit a passage to practice it more often. The first five successful due reviews cap the intervals at 1, 1, 2, 3 and 5 days. A Hard rating restarts progress.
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
          <Button className="flex-1" disabled={localSettings.dailyAyahs !== undefined && dailyTarget(localSettings.dailyAyahs) !== localSettings.dailyAyahs} onClick={() => onSave({...localSettings, dailyAyahs: dailyTarget(localSettings.dailyAyahs)})}>Save</Button>
        </div>
      </div>
    </div>
  );
}
