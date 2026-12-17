'use client';

import { useState, useEffect, useMemo, useCallback, useTransition, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getAllMemorizationItems, updateMemorizationItem, removeMemorizationItem, cleanupDuplicateItems, getMistakesList, removeMistake, addMemorizationItem, batchUpdateMemorizationItems, saveReviewSettings as saveReviewSettingsDb, getBookmarks, removeBookmark, Bookmark as BookmarkType } from '@/lib/storageService';
import { MistakeData } from '@/lib/storageService';
import { generateMemorizationId, getTodayISODate } from '@/lib/utils';
import { MemorizationItem, updateInterval, updateIntervalWithSettings, resetDailyCompletions, getDueItems, getUpcomingReviews, createMemorizationItem } from '@/lib/spacedRepetition';
import { ReviewSettings, getReviewSettings, saveReviewSettings, previewIntervals, ALGORITHM_INFO, AlgorithmType, DEFAULT_SETTINGS, REVIEW_SETTINGS_EVENT } from '@/lib/reviewAlgorithms';
import { formatAyahRange, formatAyahRangeArabic, getSurahName, getSurahNameArabic } from '@/lib/quran';
import { pageReferences, pageForAyah, surahList } from '@/lib/readerIndex';
import { loadLastPage } from '@/lib/storageService';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ChevronDown, ChevronRight, Trash2, CheckCircle, Edit, Loader2, X, AlertTriangle, Calendar, Clock, BookOpen, Target, MoreVertical, Zap, Settings, Sparkles, GraduationCap, BookPlus, Bookmark } from 'lucide-react';
import { cn } from '@/lib/utils';
import AppHeader from '@/components/AppHeader';
import ReviewCard from '@/components/ReviewCard';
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
  DialogTitle,
} from '@/components/ui/dialog';
import React from 'react';
import { SYNC_DATA_EVENT } from '@/lib/syncClient';

interface GroupedItems {
  [date: string]: MemorizationItem[];
}

/* ─── ReviewRow — one passage with a primary "Review" button + overflow menu ─── */
function ReviewRow({
  item,
  isDone,
  isOverdue,
  compact = false,
  onReview,
  onQuickRate,
  onEdit,
  onDelete,
}: {
  item: MemorizationItem;
  isDone: boolean;
  isOverdue: boolean;
  compact?: boolean;
  onReview: () => void;
  onQuickRate: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const englishName = getSurahName(item.surah);
  const arabicName = getSurahNameArabic(item.surah);
  const ayahLabel = item.ayahStart === item.ayahEnd ? `Ayah ${item.ayahStart}` : `Ayahs ${item.ayahStart}-${item.ayahEnd}`;
  const todayISO = getTodayISODate();
  const isUpcoming = !isDone && item.nextReview > todayISO;
  // Compare calendar dates in UTC so daylight-saving changes do not shift the day count.
  const daysUntilReview = Math.round((Date.parse(item.nextReview) - Date.parse(todayISO)) / 86400000);
  const upcomingLabel = daysUntilReview === 1 ? 'Tomorrow' : daysUntilReview === 0 ? 'Today' : daysUntilReview > 1 ? `In ${daysUntilReview} days` : 'Overdue';
  const nextReviewDate = new Date(`${item.nextReview}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div
      className={`flex items-center gap-3 ${compact ? 'px-4 py-2.5' : 'p-4'} bg-card transition-colors ${
        isDone ? 'border-l-4 border-l-success' : isOverdue ? 'border-l-4 border-l-destructive' : ''
      } hover:bg-muted/30`}
    >
      {/* Surah number badge */}
      <div
        className={`w-9 h-9 rounded-[var(--radius)] flex items-center justify-center flex-shrink-0 font-bold text-sm ${
          isDone ? 'bg-success/15 text-success' : isUpcoming ? 'bg-muted text-muted-foreground' : isOverdue ? 'bg-destructive/15 text-destructive' : 'bg-accent/15 text-accent'
        }`}
      >
        {item.surah}
      </div>

      {/* Passage info — clickable to open in Quran */}
      <button
        onClick={onReview}
        className="flex-1 min-w-0 text-left hover:opacity-80 transition-opacity"
        title="Open in Quran"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-semibold text-sm text-foreground">{englishName}</span>
          <span className={`font-arabic ${isUpcoming ? 'text-muted-foreground' : 'text-accent'} text-base flex-shrink-0`} dir="rtl">{arabicName}</span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          {ayahLabel} · Every {item.interval} {item.interval === 1 ? 'day' : 'days'} · {item.reviewCount} {item.reviewCount === 1 ? 'review' : 'reviews'}
          {item.isBeginner && (isUpcoming || isDone) && ' · Learning'}
        </p>
        {(isUpcoming || isDone) && (
          <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground mt-1.5">
            <Calendar className="w-3 h-3" aria-hidden="true" />
            <span>Next review: {upcomingLabel} · <time dateTime={item.nextReview}>{nextReviewDate}</time></span>
          </span>
        )}
        {/* Status badge */}
        {isDone ? (
          <span className="inline-flex items-center gap-1 mt-1.5 text-xs font-semibold text-success bg-success/15 px-2 py-1 rounded-[var(--radius-sm)] flex-shrink-0">
            <CheckCircle className="w-3 h-3" />
            Done
          </span>
        ) : !isUpcoming ? (
          <span className="flex flex-wrap items-center gap-1.5 mt-1.5">
            {item.isBeginner && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent bg-accent/15 px-2 py-1 rounded-[var(--radius-sm)]">
                <GraduationCap className="w-3 h-3" />
                Learning
              </span>
            )}
            <span className={`text-xs font-semibold px-2 py-1 rounded-[var(--radius-sm)] ${
              isOverdue ? 'text-destructive bg-destructive/15' : 'text-accent bg-accent/15'
            }`}>
              {isOverdue ? 'Overdue' : 'Due now'}
            </span>
          </span>
        ) : null}

      </button>

      {/* Primary action: Review */}
      {!isDone && (
        <Button size="sm" variant={isUpcoming ? 'outline' : 'default'} onClick={onReview} className="h-8 px-3 text-xs flex-shrink-0">
          {isUpcoming ? 'Practice' : 'Review'}
        </Button>
      )}

      {/* Overflow menu for secondary actions */}
      <div className="relative flex-shrink-0">
        <button
          ref={menuBtnRef}
          className="w-8 h-8 flex items-center justify-center rounded-[var(--radius-sm)] hover:bg-muted transition-colors"
          onClick={() => {
            if (!menuOpen && menuBtnRef.current) {
              const rect = menuBtnRef.current.getBoundingClientRect();
              const menuWidth = 176; // w-44 = 11rem = 176px
              const left = Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8);
              setMenuPos({ top: rect.bottom + 4, left: Math.max(8, left) });
            }
            setMenuOpen(!menuOpen);
          }}
          aria-label="More actions"
          type="button"
        >
          <MoreVertical className="w-4 h-4 text-muted-foreground" />
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
            <div
              className="fixed z-50 w-44 panel-surface rounded-[var(--radius-md)] p-1 animate-popover shadow-lg"
              style={{
                top: menuPos.top,
                left: menuPos.left,
              }}
            >
              {!isDone && (
                <button
                  className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-sm hover:bg-secondary transition-colors"
                  onClick={() => { setMenuOpen(false); onQuickRate(); }}
                >
                  <Zap className="w-4 h-4 text-accent" />
                  Quick Rate
                </button>
              )}
              <button
                className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-sm hover:bg-secondary transition-colors"
                onClick={() => { setMenuOpen(false); onEdit(); }}
              >
                <Edit className="w-4 h-4 text-muted-foreground" />
                Edit
              </button>
              <button
                className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
                onClick={() => { setMenuOpen(false); onDelete(); }}
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ─── QuickReviewModal — rate recall without opening the Quran ─── */
function QuickReviewModal({
  item,
  onClose,
  onSubmit,
}: {
  item: MemorizationItem;
  onClose: () => void;
  onSubmit: (rating: 'easy' | 'medium' | 'hard') => void;
}) {
  const englishName = getSurahName(item.surah);
  const arabicName = getSurahNameArabic(item.surah);
  const ayahLabel = item.ayahStart === item.ayahEnd ? `Ayah ${item.ayahStart}` : `Ayahs ${item.ayahStart}-${item.ayahEnd}`;

  // Get intervals from the selected algorithm
  const settings = getReviewSettings();
  const intervals = previewIntervals(item, settings);
  const beginnerActive = item.isBeginner === true;

  const ratingOptions: { rating: 'easy' | 'medium' | 'hard'; label: string; desc: string; color: string; bg: string; border: string }[] = [
    { rating: 'easy', label: 'Easy', desc: 'Remembered it perfectly', color: 'text-success', bg: 'bg-success/15', border: 'hover:border-success/30 hover:bg-success/[0.04]' },
    { rating: 'medium', label: 'Medium', desc: 'Recalled unaided with effort', color: 'text-accent', bg: 'bg-accent/15', border: 'hover:border-accent/30 hover:bg-accent/[0.04]' },
    { rating: 'hard', label: 'Hard', desc: 'Needed help or forgot', color: 'text-warning', bg: 'bg-warning/15', border: 'hover:border-warning/30 hover:bg-warning/[0.04]' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-overlay"
      style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }}
    >
      <div className="bg-card text-card-foreground rounded-[var(--radius-2xl)] w-full max-w-md shadow-2xl border border-border flex flex-col animate-fade-in-up overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[var(--radius)] bg-accent/15 flex items-center justify-center flex-shrink-0">
              <Zap className="w-4 h-4 text-accent" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold font-serif-header text-foreground leading-tight">Quick Rate</h3>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-sm text-foreground font-medium truncate">{englishName}</span>
                <span className="font-arabic text-accent text-sm" dir="rtl">{arabicName}</span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{ayahLabel} · Every {item.interval} {item.interval === 1 ? 'day' : 'days'} · {item.reviewCount} {item.reviewCount === 1 ? 'review' : 'reviews'}</p>
              {beginnerActive && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-accent bg-accent/10 px-1.5 py-0.5 rounded-[var(--radius-xs)] mt-1">
                  <GraduationCap className="w-2.5 h-2.5" />
                  Beginner mode
                </span>
              )}
            </div>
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
        <div className="p-5 space-y-3">
          <div>
            <p className="text-sm font-medium text-foreground mb-1">How well did you recall this?</p>
            <p className="text-xs text-muted-foreground">This schedules your next review automatically.</p>
          </div>

          {ratingOptions.map((opt) => (
            <button
              key={opt.rating}
              onClick={() => onSubmit(opt.rating)}
              className={`w-full flex items-center justify-between p-3.5 rounded-[var(--radius-lg)] border border-border ${opt.border} transition-colors text-left`}
            >
              <div>
                <div className="font-semibold text-sm text-foreground">{opt.label}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{opt.desc}</div>
              </div>
              <span className={`text-xs font-semibold ${opt.color} ${opt.bg} px-2.5 py-1 rounded-[var(--radius-sm)] flex-shrink-0`}>
                +{intervals[opt.rating]} {intervals[opt.rating] === 1 ? 'day' : 'days'}
              </span>
            </button>
          ))}

          <div className="pt-3 border-t border-border">
            <p className="text-xs text-muted-foreground text-center">
              Want to read first?{' '}
              <Link href={`/quran?review=${encodeURIComponent(item.id)}`} className="text-accent font-medium hover:underline">
                Open in Quran →
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

interface EditItemFormProps {
  item: MemorizationItem;
  onSave: (item: MemorizationItem) => void;
  onCancel: () => void;
}

type FamiliarityLevel = 'new' | 'familiar' | 'confident';

const FAMILIARITY_META: Record<FamiliarityLevel, { label: string; age: number; isBeginner: boolean; stability: number; difficulty: number }> = {
  new:       { label: 'Newly memorized',   age: 0,  isBeginner: true,  stability: 1,   difficulty: 5 },
  familiar:  { label: 'Somewhat familiar', age: 14, isBeginner: false, stability: 2.3, difficulty: 5 },
  confident: { label: 'Well memorized',    age: 90, isBeginner: false, stability: 8.3, difficulty: 3 },
};

function deriveFamiliarity(item: MemorizationItem): FamiliarityLevel {
  if (item.isBeginner) return 'new';
  if ((item.memorizationAge ?? 0) >= 60 || (item.stability ?? 0) >= 7) return 'confident';
  return 'familiar';
}

function EditItemForm({ item, onSave, onCancel }: EditItemFormProps) {
  const [formData, setFormData] = useState({
    surah: item.surah,
    ayahStart: item.ayahStart,
    ayahEnd: item.ayahEnd,
    interval: item.interval,
    nextReview: item.nextReview,
    easeFactor: item.easeFactor,
    isBeginner: item.isBeginner || false,
    reviewCount: item.reviewCount,
  });
  const [familiarity, setFamiliarity] = useState<FamiliarityLevel>(deriveFamiliarity(item));
  const [formError, setFormError] = useState<string | null>(null);
  const wasBeginner = item.isBeginner || false;
  // String state for number inputs so they can be freely edited
  const [surahStr, setSurahStr] = useState(String(item.surah));
  const [ayahStartStr, setAyahStartStr] = useState(String(item.ayahStart));
  const [ayahEndStr, setAyahEndStr] = useState(String(item.ayahEnd));
  const [intervalStr, setIntervalStr] = useState(String(item.interval));
  const [reviewCountStr, setReviewCountStr] = useState(String(item.reviewCount));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (formData.ayahEnd < formData.ayahStart) {
      setFormError('The "To Ayah" can\'t be before the "From Ayah".');
      return;
    }
    if (formData.surah < 1 || formData.surah > 114) {
      setFormError('Surah number must be between 1 and 114.');
      return;
    }
    if (formData.ayahStart < 1 || formData.ayahEnd < 1) {
      setFormError('Ayah numbers must be at least 1.');
      return;
    }
    setFormError(null);

    // Generate new ID if the range has changed
    const newId = generateMemorizationId(formData.surah, formData.ayahStart, formData.ayahEnd);

    // If the next review date is today or earlier, clear completedToday
    // so the item shows as due again instead of "Done"
    const todayISO = getTodayISODate();
    const isDue = formData.nextReview <= todayISO;
    const completedToday = isDue ? undefined : item.completedToday;

    // Apply familiarity selection to the item's memory state
    const fam = FAMILIARITY_META[familiarity];
    const beginnerJustEnabled = fam.isBeginner && !wasBeginner;
    const beginnerStartedAtReview = beginnerJustEnabled
      ? formData.reviewCount
      : fam.isBeginner || familiarity === deriveFamiliarity(item)
        ? item.beginnerStartedAtReview
        : undefined;

    onSave({
      ...item,
      ...formData,
      id: newId,
      completedToday,
      beginnerStartedAtReview,
      isBeginner: fam.isBeginner,
      memorizationAge: fam.age,
      // Only update stability/difficulty if the user changed familiarity
      // from what the item already had — don't overwrite values the algorithm
      // has been building if the user keeps the same level
      stability: familiarity === deriveFamiliarity(item) ? item.stability : fam.stability,
      difficulty: familiarity === deriveFamiliarity(item) ? item.difficulty : fam.difficulty,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="p-3 rounded-[var(--radius-md)] bg-destructive/10 border border-destructive/20 text-sm text-destructive">
            {formError}
          </div>
        )}
        {/* Ayah Range Section */}
        <div className="space-y-3">
          <label className="block text-sm font-medium mb-2">Passage</label>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Surah #</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={surahStr}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, '');
                  setSurahStr(raw);
                  const v = parseInt(raw);
                  if (!isNaN(v)) setFormData({ ...formData, surah: v });
                }}
                onBlur={() => {
                  const v = parseInt(surahStr);
                  if (isNaN(v) || v < 1) { setSurahStr('1'); setFormData({ ...formData, surah: 1 }); }
                  else if (v > 114) { setSurahStr('114'); setFormData({ ...formData, surah: 114 }); }
                  else setSurahStr(String(v));
                }}
                onFocus={(e) => e.target.select()}
                className="w-full p-2 border rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">From Ayah</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={ayahStartStr}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, '');
                  setAyahStartStr(raw);
                  const v = parseInt(raw);
                  if (!isNaN(v)) setFormData({ ...formData, ayahStart: v });
                }}
                onBlur={() => {
                  const v = parseInt(ayahStartStr);
                  if (isNaN(v) || v < 1) { setAyahStartStr('1'); setFormData({ ...formData, ayahStart: 1 }); }
                  else setAyahStartStr(String(v));
                }}
                onFocus={(e) => e.target.select()}
                className="w-full p-2 border rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">To Ayah</label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={ayahEndStr}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, '');
                  setAyahEndStr(raw);
                  const v = parseInt(raw);
                  if (!isNaN(v)) setFormData({ ...formData, ayahEnd: v });
                }}
                onBlur={() => {
                  const v = parseInt(ayahEndStr);
                  const min = formData.ayahStart || 1;
                  if (isNaN(v) || v < min) { setAyahEndStr(String(min)); setFormData({ ...formData, ayahEnd: min }); }
                  else setAyahEndStr(String(v));
                }}
                onFocus={(e) => e.target.select()}
                className="w-full p-2 border rounded-md text-sm"
              />
            </div>
          </div>
        </div>

        <div>
        <label className="block text-sm font-medium mb-2">Days until next review</label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={intervalStr}
            onChange={(e) => {
              const raw = e.target.value.replace(/[^0-9]/g, '');
              setIntervalStr(raw);
              const v = parseInt(raw);
              if (!isNaN(v)) setFormData({ ...formData, interval: v });
            }}
            onBlur={() => {
              const v = parseInt(intervalStr);
              if (isNaN(v) || v < 1) { setIntervalStr('1'); setFormData({ ...formData, interval: 1 }); }
              else setIntervalStr(String(v));
            }}
            onFocus={(e) => e.target.select()}
            className="w-full p-2 border rounded-md"
          />
        </div>
        <div>
        <label className="block text-sm font-medium mb-2">Next Review Date</label>
          <input
          type="date"
          value={formData.nextReview}
          onChange={(e) => setFormData({ ...formData, nextReview: e.target.value })}
          className="w-full p-2 border rounded-md"
          />
        </div>
        <div>
        <label className="block text-sm font-medium mb-2">Total reviews completed</label>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={reviewCountStr}
            onChange={(e) => {
              const raw = e.target.value.replace(/[^0-9]/g, '');
              setReviewCountStr(raw);
              const v = parseInt(raw);
              if (!isNaN(v)) setFormData({ ...formData, reviewCount: Math.max(0, v) });
            }}
            onBlur={() => {
              const v = parseInt(reviewCountStr);
              if (isNaN(v) || v < 0) { setReviewCountStr('0'); setFormData({ ...formData, reviewCount: 0 }); }
              else setReviewCountStr(String(v));
            }}
            onFocus={(e) => e.target.select()}
            className="w-full p-2 border rounded-md"
          />
          <p className="text-xs text-muted-foreground mt-1">Update this if you reviewed outside the app</p>
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-accent" />
            How well do you know this?
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(FAMILIARITY_META) as FamiliarityLevel[]).map((level) => {
              const meta = FAMILIARITY_META[level];
              const Icon = level === 'new' ? GraduationCap : level === 'familiar' ? BookOpen : CheckCircle;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => {
                    setFamiliarity(level);
                    setFormData({ ...formData, isBeginner: meta.isBeginner });
                  }}
                  className={cn(
                    'flex flex-col items-center gap-1 p-2.5 rounded-[var(--radius-md)] border text-center transition-all',
                    familiarity === level
                      ? 'border-accent bg-accent/10 shadow-sm'
                      : 'border-border bg-muted/20 hover:bg-muted/40',
                  )}
                >
                  <Icon className={cn('w-4 h-4', familiarity === level ? 'text-accent' : 'text-muted-foreground')} />
                  <span className={cn('text-xs font-semibold leading-tight', familiarity === level ? 'text-foreground' : 'text-foreground/80')}>
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {familiarity === 'new'
              ? 'Learning mode on — frequent reviews until it sticks.'
              : familiarity === 'familiar'
                ? 'Moderate intervals that adapt to your memory.'
                : 'Longer intervals since you know it well.'}
          </p>
        </div>
      <div className="flex gap-2 pt-4">
        <Button type="submit" className="flex-1">Save</Button>
        <Button type="button" variant="outline" onClick={onCancel} className="flex-1">Cancel</Button>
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
  const [upcomingItems, setUpcomingItems] = useState<MemorizationItem[]>([]);
  const [mistakes, setMistakes] = useState<MistakeData[]>([]);
  const [section, setSection] = useState('Today');
  const [last, setLast] = useState({ page: 1, surah: 1, ayah: 1 });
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
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});
  const [collapseAll, setCollapseAll] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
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
      if (showLoading) {
        setIsLoading(true);
      }
      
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
      const upcoming = getUpcomingReviews(finalItems, 7); // Next 7 days

      setItems(finalItems);
      setDueItems(due);
      setUpcomingItems(upcoming);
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

  const getPriorityText = useCallback((item: MemorizationItem) => {
    const today = getTodayISODate();
    
    if (item.nextReview < today) return 'Overdue';
    if (item.nextReview === today) return 'Due Today';
    
    // Calculate days until review for future dates
    const daysUntilReview = Math.ceil((new Date(item.nextReview).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    if (daysUntilReview <= 3) return 'Due Soon';
    return 'Upcoming';
  }, []);

  // Memoized computed values
  const getCompletedTodayItems = useMemo(() => {
    const today = getTodayISODate();
    return items.filter(item => item.completedToday === today);
  }, [items]);

  const getUpcomingItemsExcludingCompleted = useMemo(() => {
    const today = getTodayISODate();
    return upcomingItems.filter(item => item.completedToday !== today);
  }, [upcomingItems]);

  const groupItemsByDate = useCallback((items: MemorizationItem[]): GroupedItems => {
    const grouped: GroupedItems = {};
    
    items.forEach(item => {
      const date = parseLocalDate(item.nextReview).toLocaleDateString();
      if (!grouped[date]) {
        grouped[date] = [];
      }
      grouped[date].push(item);
    });
    
    // Sort dates
    return Object.fromEntries(
      Object.entries(grouped).sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime())
    );
  }, []);

  // Helper function to parse ISO date string as local date
  const parseLocalDate = useCallback((isoDateString: string) => {
    const [year, month, day] = isoDateString.split('-').map(Number);
    return new Date(year, month - 1, day); // month - 1 because months are 0-indexed
  }, []);

  const getDateLabel = useCallback((date: string) => {
    const today = new Date().toLocaleDateString();
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleDateString();
    
    if (date === today) return 'Today';
    if (date === tomorrow) return 'Tomorrow';
    return date;
  }, []);

  const handleQuickReview = useCallback(async (item: MemorizationItem, rating: 'easy' | 'medium' | 'hard') => {
    try {
      // Optimistic update - update UI immediately
      const updatedItem = updateInterval(item, rating);
      
      // Update local state immediately for better UX
      setItems(prevItems => 
        prevItems.map(prevItem => 
          prevItem.id === item.id ? updatedItem : prevItem
        )
      );
      
      // Remove from due items (it's completed now)
      setDueItems(prevDue => prevDue.filter(prevItem => prevItem.id !== item.id));
      
      setUpcomingItems(prevUpcoming => 
        prevUpcoming.map(prevItem => 
          prevItem.id === item.id ? updatedItem : prevItem
        )
      );

      // Save to storage in background
      await updateMemorizationItem(updatedItem);
    } catch (error) {
      console.error('Error updating item:', error);
      // Reload data on error to ensure consistency
      await loadAllData(false);
    }
  }, [loadAllData]);

  const handleDelete = useCallback(async (itemId: string) => {
    try {
      // Optimistic update - remove from UI immediately
      setItems(prevItems => prevItems.filter(item => item.id !== itemId));
      setDueItems(prevDue => prevDue.filter(item => item.id !== itemId));
      setUpcomingItems(prevUpcoming => prevUpcoming.filter(item => item.id !== itemId));
      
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

  const handleAddFromHome = useCallback(async (selections: any[], name: string, description?: string, _level?: string, memorizationAge?: number, isBeginner?: boolean) => {
    try {
      for (const sel of selections) {
        const memorizationItem = await createMemorizationItem(
          sel.surah,
          sel.ayahStart,
          sel.ayahEnd,
          undefined,
          undefined,
          memorizationAge,
        );
        memorizationItem.name = name;
        memorizationItem.description = description || '';
        memorizationItem.tags = [];
        memorizationItem.isBeginner = isBeginner || false;
        if (isBeginner) memorizationItem.beginnerStartedAtReview = 0;
        await addMemorizationItem(memorizationItem);
      }
      await loadAllData(false);
    } catch (e) {
      console.error('Failed to add from home:', e);
      throw e;
    }
  }, [loadAllData]);

  const handleSaveEdit = useCallback(async (updatedItem: MemorizationItem) => {
    try {
      setEditingItem(null);

      // Save to storage
      if (editingItem && updatedItem.id !== editingItem.id) {
        await addMemorizationItem(updatedItem);
        await removeMemorizationItem(editingItem.id);
      } else {
        await updateMemorizationItem(updatedItem);
      }

      // Reload all data to ensure due items and sorting are correct
      await loadAllData(false);
    } catch (error) {
      console.error('Error saving edit:', error);
      await loadAllData(false);
    }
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

  // Helper to determine if a date is today
  const isDateToday = useCallback((date: string) => date === todayISO, [todayISO]);

  // Helper to determine if a date is overdue
  const isDateOverdue = useCallback((date: string) => date < todayISO, [todayISO]);

  // Effect to collapse/expand all groups when collapseAll changes
  useEffect(() => {
    const newState: Record<string, boolean> = {};
    Object.keys(groupedByDate).forEach(date => {
      newState[date] = !collapseAll; // ON = expanded, OFF = collapsed
    });
    setExpandedDates(newState);
  }, [collapseAll, items, groupItemsByDate]);

  // Group sortedItems by nextReview date
  const groupedByDate = useMemo(() => {
    const grouped: Record<string, typeof sortedItems> = {};
    sortedItems.forEach(item => {
      if (!grouped[item.nextReview]) grouped[item.nextReview] = [];
      grouped[item.nextReview].push(item);
    });
    return grouped;
  }, [sortedItems]);

  // Helper to toggle expand/collapse
  const toggleDateExpand = useCallback((date: string) => {
    setExpandedDates(prev => ({ ...prev, [date]: !prev[date] }));
  }, []);

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <AppHeader pageType="home" />
        <main className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="text-center">
              <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
              <p className="text-muted-foreground">Loading your memorization data...</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader pageType="home" onRefresh={refreshData} />

      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
        {isRefreshing && (
          <div className="fixed top-20 right-4 z-50 bg-card border border-border rounded-[var(--radius)] shadow-lg px-3 py-2 flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-accent" />
            <span className="text-sm">Refreshing…</span>
          </div>
        )}

        <div className="flex items-center justify-between mb-5">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">My reviews</h1>
          <div className="flex items-center gap-2">
            <button className="reader-tool" onClick={() => setShowSettings(true)} aria-label="Review settings" title="Review settings">
              <Settings size={18}/><span className="hidden sm:inline">Settings</span>
            </button>
            <Button onClick={() => setShowAddModal(true)}><BookPlus/>Add review</Button>
          </div>
        </div>
        <Link href={`/quran?ayah=${last.surah}:${last.ayah}`}
          className="relative overflow-hidden flex items-center justify-between bg-[#104e42] text-white rounded-2xl px-6 py-7 sm:px-9 sm:py-8 group">
          <svg aria-hidden="true" className="absolute right-0 top-0 h-full w-1/2 opacity-30" width="100%" height="100%">
            <defs><pattern id="tile" width="82" height="82" patternUnits="userSpaceOnUse">
              <path d="M41 0 70 12 82 41 70 70 41 82 12 70 0 41 12 12Z M41 0 41 17 58 0 82 24 65 41 82 58 58 82 41 65 24 82 0 58 17 41 0 24 24 0 41 17 58 24 65 41 58 58 41 65 24 58 17 41 24 24 41 17 M12 12 70 12 70 70 12 70Z M0 41 41 0 82 41 41 82Z" fill="none" stroke="#b5d8bf" strokeWidth=".8"/>
            </pattern></defs>
            <rect width="100%" height="100%" fill="url(#tile)" style={{maskImage:'linear-gradient(to right, transparent, black)'}}/>
          </svg>
          <div className="relative">
            <span className="flex items-center gap-2 text-sm font-medium text-emerald-100"><BookOpen size={17}/>Continue reading</span>
            <p className="mt-3 text-3xl sm:text-4xl font-serif">{getSurahName(last.surah)}</p>
            <p className="mt-2 text-sm text-emerald-50">Ayah {last.surah}:{last.ayah} · Page {last.page}</p>
          </div>
          <div className="relative flex items-center gap-5">
            <span className="hidden sm:inline font-arabic text-4xl" lang="ar" dir="rtl">{getSurahNameArabic(last.surah)}</span>
            <span className="size-10 bg-white text-[#104e42] rounded-full grid place-items-center group-hover:translate-x-1 transition-transform"><ChevronRight size={20}/></span>
          </div>
        </Link>
        <div className="grid grid-cols-4 sm:flex sm:gap-7 border-b my-6">
          {['Today','Passages','Mistakes','Bookmarks'].map((label,i) =>
            <button key={label} aria-pressed={section === label} onClick={() => setSection(label)}
              className="border-b-2 border-transparent aria-pressed:border-primary aria-pressed:text-primary text-xs sm:text-sm font-semibold text-muted-foreground py-3">
              {label}<span className="hidden sm:inline ml-2 text-xs font-medium">{[dueItems.length, items.length, mistakes.length, bookmarks.length][i]}</span>
            </button>
          )}
        </div>

        {/* ─── Due Now (primary section) ─── */}
        {section === 'Today' && dueItems.length > 0 && (
          <section className="mb-8">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Due Now</h2>
            <div className="space-y-2.5">
              {dueItems.map((item) => {
                const isDone = item.completedToday === todayISO;
                const isOverdue = item.nextReview < todayISO;
                return (
                  <ReviewRow
                    key={item.id}
                    item={item}
                    isDone={isDone}
                    isOverdue={isOverdue}
                    onReview={() => router.push(`/quran?review=${encodeURIComponent(item.id)}`)}
                    onQuickRate={() => setReviewingItem(item)}
                    onEdit={() => handleEdit(item)}
                    onDelete={() => setShowDeleteConfirm(item.id)}
                  />
                );
              })}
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

        {/* ─── All Passages (sorted by next review date) ─── */}
        {section === 'Passages' && items.length > 0 && (
          <section className="mb-8">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
              All Passages ({items.length})
            </h2>
            <div className="space-y-2">
              {[...items]
                .sort((a, b) => a.nextReview.localeCompare(b.nextReview))
                .map((item) => {
                  const isDone = item.completedToday === todayISO;
                  const isOverdue = item.nextReview < todayISO;
                  return (
                    <ReviewRow
                      key={item.id}
                      item={item}
                      isDone={isDone}
                      isOverdue={isOverdue}
                      onReview={() => router.push(`/quran?review=${encodeURIComponent(item.id)}`)}
                      onQuickRate={() => setReviewingItem(item)}
                      onEdit={() => handleEdit(item)}
                      onDelete={() => setShowDeleteConfirm(item.id)}
                    />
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

        {((section === 'Today' && !dueItems.length) || (section === 'Passages' && !items.length) ||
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
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Edit Review Item</DialogTitle>
                <DialogDescription>
                  Update the details for {formatAyahRange(editingItem.surah, editingItem.ayahStart, editingItem.ayahEnd)}
                </DialogDescription>
              </DialogHeader>
              <EditItemForm item={editingItem} onSave={handleSaveEdit} onCancel={handleCancelEdit} />
            </DialogContent>
          </Dialog>
        )}

        {/* ─── Quick Review Modal ─── */}
        {reviewingItem && (
          <QuickReviewModal
            item={reviewingItem}
            onClose={() => setReviewingItem(null)}
            onSubmit={async (rating) => {
              const updated = updateInterval(reviewingItem, rating);
              setReviewingItem(null);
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
          onConfirm={handleAddFromHome}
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
                <p className="text-sm font-semibold text-foreground">"Still learning" mode</p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  You can mark individual passages as "still learning" when you add or edit them. This caps intervals at 1, 1, 2, 3, then 5 days across five successful reviews on separate days. Hard restarts progress; same-day repetition does not advance graduation. Use this for passages you just memorized or ones you keep struggling with.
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
