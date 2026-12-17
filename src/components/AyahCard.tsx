'use client';

import { useState, useEffect, useLayoutEffect, useId, useContext, useRef } from 'react';
import { MemorizeContext } from './MemorizeContext';
import AyahTranslation from './AyahTranslation';
import MemorizeAyah from './MemorizeAyah';
import { MistakeData } from '@/lib/storageService';
import { TajweedAyahText } from './TajweedAyahText';
import { useIsMobile } from '@/lib/hooks/useIsMobile';
import { TajweedBreakdownModal } from './TajweedBreakdownModal';
import { TafsirContent } from './TafsirContent';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatAyahRange, formatAyahRangeArabic, getSurahName, getSurahNameArabic } from '@/lib/quran';
import { Layers, Volume2, Pause, Bookmark, TriangleAlert, BookOpen, CircleCheck, X, BookOpenCheck } from 'lucide-react';
import { previewIntervals, getReviewSettings, isItemBeginner } from '@/lib/reviewAlgorithms';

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

const VerseStarMedallion = ({ num, className }: { num: number; className?: string }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    className={className}
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* Rab el Hizb 8-pointed star */}
    <rect
      x="6"
      y="6"
      width="20"
      height="20"
      rx="1.5"
      transform="rotate(0 16 16)"
      stroke="currentColor"
      strokeWidth="1.2"
      fill="currentColor"
      fillOpacity={0.03}
    />
    <rect
      x="6"
      y="6"
      width="20"
      height="20"
      rx="1.5"
      transform="rotate(45 16 16)"
      stroke="currentColor"
      strokeWidth="1.2"
      fill="currentColor"
      fillOpacity={0.03}
    />
    {/* Inner dashed ring for detail */}
    <circle
      cx="16"
      cy="16"
      r="7"
      stroke="currentColor"
      strokeWidth="0.75"
      strokeDasharray="1.5 1.5"
    />
    {/* Verse Number text */}
    <text
      x="16"
      y="19.5"
      textAnchor="middle"
      fontSize="9"
      fontWeight="bold"
      fill="currentColor"
      className="font-sans"
    >
      {num}
    </text>
  </svg>
);

interface AyahCardProps {
  ayah: any;
  index: number;
  pageData: any;
  isMemorization: boolean;
  status: string | null;
  isSelected: boolean;
  isInHighlightedRange: boolean;
  showTranslation: boolean;
  memorizationItems: any[];
  onAyahClick: (ayahNumber: number) => void;
  onPlayAudio: (surahNumber: number, ayahNumber: number) => void;
  onQuickReview: (surahNumber: number, ayahNumber: number, rating: 'easy' | 'medium' | 'hard') => void;
  onToggleReviewDropdown: (key: string | null) => void;
  openReviewDropdown: string | null;
  onReviewComplete?: (item: any) => void;
  reviewsOnPage?: any[];
  fontSize?: number;
  arabicFontSize?: number;
  translationFontSize?: number;
  fontTargetArabic?: boolean;
  mistakes?: Record<string, boolean | MistakeData>;
  onToggleMistake?: (surahNumber: number, ayahNumber: number) => void;
  hideMistakes?: boolean;
  onRevealMistake?: (surahNumber: number, ayahNumber: number) => void;
  revealedMistakes?: Set<string>;
  hideWords?: boolean;
  hideWordsDelay?: number;
  wordByWordData: any[];
  showWordByWordTooltip: boolean;
  padding?: number;
  borderless?: boolean;
  layoutMode?: 'spread' | 'single';
  isCurrentlyPlaying?: boolean;
  isAyahBookmarked?: boolean;
  onToggleAyahBookmark?: () => void;
}

export default function AyahCard({
  ayah,
  index,
  pageData,
  isMemorization,
  status,
  isSelected,
  isInHighlightedRange,
  showTranslation,
  memorizationItems,
  onAyahClick,
  onPlayAudio,
  onQuickReview,
  onReviewComplete,
  reviewsOnPage,
  fontSize = 24,
  arabicFontSize = 24,
  translationFontSize = 20,
  fontTargetArabic = false,

  mistakes = {},
  onToggleMistake,
  hideMistakes = false,
  onRevealMistake,
  revealedMistakes = new Set(),
  hideWords = false,
  hideWordsDelay = 500,
  wordByWordData = [],
  showWordByWordTooltip = false,
  padding = 0,
  borderless = false,
  layoutMode = 'single',
  isCurrentlyPlaying = false,
  isAyahBookmarked = false,
  onToggleAyahBookmark,
}: AyahCardProps) {
  // Local state for immediate visual feedback
  const [localMistakeState, setLocalMistakeState] = useState<Record<string, boolean>>({});
  const [isMistakeLoading, setIsMistakeLoading] = useState(false);

  const tafsirId = useId();
  const practiceId = useId();
  const practiceButton = useRef<HTMLButtonElement>(null);
  const practice = useContext(MemorizeContext);
  const [showReviewRatingDropdown, setShowReviewRatingDropdown] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  // Tajweed breakdown modal state
  const [studyWord, setStudyWord] = useState<number>();
  const [showTajweedBreakdown, setShowTajweedBreakdown] = useState(false);
  // Inline commentary
  const [showTafsir, setShowTafsir] = useState(false);
  const [tafsirData, setTafsirData] = useState<any>(null);

  const [selectedAuthor, setSelectedAuthor] = useState<string | null>(null);
  const [loadingTafsir, setLoadingTafsir] = useState(false);

  const handleMistakeToggle = async (e?: React.MouseEvent) => {
    e?.stopPropagation();

    if (isMistakeLoading) return; // Prevent multiple clicks
    
    const newMistakeState = !hasMistake;
    
    // Immediately update local state for instant visual feedback
    setLocalMistakeState(prev => ({
      ...prev,
      [mistakeKey]: newMistakeState
    }));
    
    setIsMistakeLoading(true);
    
    try {
      // Call the actual toggle function
      if (onToggleMistake) {
        await onToggleMistake(surahNumber, ayahNumber);
      }
    } catch (error) {
      console.error('Error toggling mistake:', error);
      // Revert local state on error
      setLocalMistakeState(prev => ({
        ...prev,
        [mistakeKey]: !newMistakeState
      }));
    } finally {
      setIsMistakeLoading(false);
    }
  };

  // Add null checks for ayah data
  if (!ayah) {
    return (
      <div className="p-4 rounded-lg bg-gray-100 dark:bg-gray-700">
        <div className="text-center text-gray-500 dark:text-gray-400">
          Loading ayah data...
        </div>
      </div>
    );
  }

  // Handle different data structures (page data vs surah data)
  const ayahNumber = ayah.numberInSurah;
  const surahNumber = ayah.surah?.number || pageData?.surah || 1;
  const surahName = ayah.surah?.englishName || 'Unknown Surah';
  const surahArabicName = ayah.surah?.name || '';
  const surahTranslation = ayah.surah?.englishNameTranslation || '';
  const numberOfAyahs = ayah.surah?.numberOfAyahs || 0;
  
  const getHighlightColor = (status: string | null) => {
    switch (status) {
      case 'overdue': return 'border-red-500 dark:border-red-400 bg-gradient-to-r from-red-500/5 to-transparent dark:from-red-500/10 dark:to-transparent shadow-[0_0_15px_-3px_rgba(239,68,68,0.12)]';
      case 'due-today': return 'border-orange-500 dark:border-orange-400 bg-gradient-to-r from-orange-500/5 to-transparent dark:from-orange-500/10 dark:to-transparent shadow-[0_0_15px_-3px_rgba(249,115,22,0.12)]';
      case 'due-soon': return 'border-accent bg-gradient-to-r from-accent/5 to-transparent dark:from-accent/10 dark:to-transparent shadow-[0_0_15px_-3px_rgba(245,158,11,0.12)]';
      case 'upcoming': return 'border-emerald-500 dark:border-emerald-400 bg-gradient-to-r from-emerald-500/5 to-transparent dark:from-emerald-500/10 dark:to-transparent shadow-[0_0_15px_-3px_rgba(16,185,129,0.12)]';
      default: return '';
    }
  };

  const getCurrentRating = () => {
    if (!isMemorization) return null;
    
    const item = memorizationItems.find(item => 
      item.surah === surahNumber && 
      ayahNumber >= item.ayahStart && 
      ayahNumber <= item.ayahEnd
    );
    
    if (item?.individualRatings) {
      return item.individualRatings[ayahNumber];
    }
    
    return null;
  };

  const currentRating = getCurrentRating();
  
  const highlightClass = getHighlightColor(status);
  
  // Check if this is the first ayah of a surah (ayah number 1)
  const isFirstAyahOfSurah = ayahNumber === 1;

  // Check if this is the last ayah of a complete review (not just on this page)
  const isLastAyahOfCompleteReview = () => {
    if (!reviewsOnPage || !onReviewComplete) {
      return false;
    }
    
    return reviewsOnPage.some(review => {
      return review.surah === surahNumber && review.ayahEnd === ayahNumber;
    });
  };

  // Check if this ayah marks the end of a ruku
  const isEndOfRuku = () => {
    if (!pageData?.ayahs || index >= pageData.ayahs.length - 1) {
      return false;
    }
    
    const currentAyah = pageData.ayahs[index];
    const nextAyah = pageData.ayahs[index + 1];
    
    // If the next ayah has a different ruku number, this ayah ends a ruku
    return currentAyah.ruku !== nextAyah.ruku;
  };

  // Check if this ayah marks the start of a new ruku
  const isStartOfRuku = () => {
    if (!pageData?.ayahs || index === 0) {
      return false;
    }
    
    const currentAyah = pageData.ayahs[index];
    const previousAyah = pageData.ayahs[index - 1];
    
    // If the previous ayah has a different ruku number, this ayah starts a new ruku
    return currentAyah.ruku !== previousAyah.ruku;
  };

  // Check if this ayah is both end of one ruku and start of another
  const isRukuTransition = () => {
    return isEndOfRuku() && isStartOfRuku();
  };

  const getReviewItem = () => {
    if (!reviewsOnPage) return null;
    
    return reviewsOnPage.find(review => {
      return review.surah === surahNumber && 
             review.ayahEnd === ayahNumber; // Use the complete review end
    });
  };

  // Check if this ayah has been marked as a mistake
  const mistakeKey = `${surahNumber}:${ayahNumber}`;
  // Use local state for immediate feedback, fallback to props for initial state
  const hasMistake = localMistakeState[mistakeKey] !== undefined
    ? localMistakeState[mistakeKey]
    : (mistakes[mistakeKey] || false);
  const isMistakeHidden = hasMistake && hideMistakes;

  // Sync local state with props when mistakes change
  useEffect(() => {
    const propValue = Boolean(mistakes[mistakeKey]);
    setLocalMistakeState(prev => {
      // Only update if the prop value differs from what we have locally.
      // This keeps instant feedback (optimistic toggle) while ensuring we
      // converge to the server state once the async refresh completes.
      if (prev[mistakeKey] === propValue) return prev;
      return { ...prev, [mistakeKey]: propValue };
    });
  }, [mistakes, mistakeKey]);

  // Reveal is only meaningful while the mistake is still marked.
  // If the mistake is unmarked, the reveal state is irrelevant — the
  // verse shows normally. If re-marked, it should hide again (clean state).
  const isRevealed = hasMistake && revealedMistakes.has(mistakeKey);
  const shouldShowHidden = isMistakeHidden && !isRevealed;
  const practicing = practice?.active === mistakeKey;
  const practiceTop = useRef<number | null>(null);
  useLayoutEffect(() => {
    // Closing a different practice panel above this one changes the card's
    // offset. Keep the button that was actually pressed under the pointer.
    if (practicing && practiceTop.current !== null && practiceButton.current) {
      const shift = practiceButton.current.getBoundingClientRect().top - practiceTop.current;
      if (Math.abs(shift) > 1) window.scrollBy({top: shift, behavior: 'instant'});
    }
    practiceTop.current = null;
  }, [practicing]);

  const closePractice = () => {
    practice?.setActive(null);
    practiceButton.current?.focus({preventScroll: true});
  };

  // Check if this is the first ayah of a surah (except Al-Fatiha and Al-Tawbah)
  const isFirstAyah = ayahNumber === 1 && surahNumber !== 1 && surahNumber !== 9;
  
  // The reader edition keeps the opening basmala separate from numbered verses.
  const finalHasBismillah = isFirstAyah;
  const translation = showTranslation && !shouldShowHidden
    ? stripRuleTags(ayah.translation || 'Translation unavailable') : '';
  const readerTranslation = finalHasBismillah
    ? translation.replace(/In the name of Allah, the Most Gracious, the Most Merciful/gi, '').trim()
    : translation;

  // Fetch tafsir for this ayah
  const fetchTafsir = async () => {
    setLoadingTafsir(true);
    setTafsirData(null);
    try {
      const res = await fetch(`https://quranapi.pages.dev/api/tafsir/${surahNumber}_${ayahNumber}.json`);
      const data = await res.json();
      setTafsirData(data);
      setSelectedAuthor(data.tafsirs?.[0]?.author || null);
    } catch (e) {
      setTafsirData(null);
    }
    setLoadingTafsir(false);
  };

  // Mobile detection — single shared hook
  const isMobile = useIsMobile();

  const actionButtons = (
    <div className="ayah-actions-toolbar flex items-center gap-0.5 text-muted-foreground" role="group" aria-label={`Actions for ${mistakeKey}`}
      onKeyDown={e => {
        if (practicing && e.key === 'Escape') { e.stopPropagation(); closePractice(); }
      }}
      onClick={e => e.stopPropagation()}>
      {practice && <button ref={practiceButton} type="button" className="reader-tool study-action practice-action"
        aria-expanded={practicing} aria-controls={practicing ? practiceId : undefined}
        aria-label={`Memorize ${mistakeKey}`} onClick={event => {
          if (practicing) { closePractice(); return; }
          setShowTafsir(false);
          practiceTop.current = event.currentTarget.getBoundingClientRect().top;
          practice.setActive(mistakeKey);
        }}>
        <BookOpenCheck size={17}/><span>Memorize</span>
      </button>}
      <button className="reader-tool study-action text-primary" aria-label={`Tajweed details for ${mistakeKey}`}
        onClick={() => setShowTajweedBreakdown(true)}>
        <Layers size={17}/><span>Tajweed</span>
      </button>
      <button className="reader-tool study-action" aria-expanded={showTafsir} aria-controls={tafsirId}
        aria-label={`Tafsir for ${mistakeKey}`} onClick={() => {
          if (practicing) practice?.setActive(null);
          if (!showTafsir && !tafsirData && !loadingTafsir) void fetchTafsir();
          setShowTafsir(!showTafsir);
        }}>
        <BookOpen size={17}/><span>Tafsir</span>
      </button>
      <button className="reader-tool aria-pressed:text-primary aria-pressed:bg-secondary" aria-pressed={isCurrentlyPlaying}
        aria-label={`${isCurrentlyPlaying ? 'Pause' : 'Play'} audio for ${mistakeKey}`}
        onClick={() => onPlayAudio(surahNumber, ayahNumber)}>
        {isCurrentlyPlaying ? <Pause size={17} fill="currentColor"/> : <Volume2 size={18}/>}
      </button>
      {onToggleAyahBookmark && (
        <button className="reader-tool aria-pressed:text-primary" aria-pressed={isAyahBookmarked}
          aria-label={isAyahBookmarked ? 'Remove bookmark' : 'Bookmark this ayah'} onClick={onToggleAyahBookmark}>
          <Bookmark size={17} fill={isAyahBookmarked ? 'currentColor' : 'none'}/>
        </button>
      )}
      {onToggleMistake && (
        <button className="reader-tool aria-pressed:bg-warning/10 aria-pressed:text-warning" aria-pressed={!!hasMistake}
          aria-label={hasMistake ? 'Remove mistake' : 'Mark as mistake'}
          onClick={handleMistakeToggle} disabled={isMistakeLoading}>
          <TriangleAlert size={17}/><span>{hasMistake ? 'Marked' : 'Mistake'}</span>
        </button>
      )}
      {isLastAyahOfCompleteReview() && (
        <button className="reader-tool text-primary" aria-label="Finish review" onClick={() => setShowReviewRatingDropdown(true)}>
          <CircleCheck size={18}/><span>Finish</span>
        </button>
      )}
    </div>
  );

  const arabicTextContainer = (
    <div className="text-right">
      <TajweedAyahText
        ayahText={ayah.text}
        words={ayah.words}
        onStudyWord={index => { setStudyWord(index); setShowTajweedBreakdown(true); }}
        hideBoxColor={shouldShowHidden ? 'var(--warning)' : undefined}
        surahNumber={surahNumber}
        ayahNumber={ayahNumber}
        fontSize={fontSize}
        arabicFontSize={arabicFontSize}
        translationFontSize={translationFontSize}
        fontTargetArabic={fontTargetArabic}
        pageNumber={ayah.page}
        hideWords={shouldShowHidden || hideWords}
        hideWordsDelay={hideWordsDelay}
      />
      {shouldShowHidden && <button className="mt-3 text-warning text-sm" onClick={e => {
        e.stopPropagation();
        onRevealMistake?.(surahNumber, ayahNumber);
      }}>Marked mistake · Reveal verse</button>}
    </div>
  );

  const hasSajdah = !!ayah.sajdah || (surahNumber === 32 && ayahNumber === 15);

  return (
    <div key={ayah.number} className="relative">
      {/* Ornate Ruku and Sajdah Margin Medallions (Floating in right margin on desktop) */}
      {borderless && isStartOfRuku() && (
        <div className="hidden lg:flex absolute -left-14 top-6 items-center justify-center w-10 h-10 select-none pointer-events-auto z-20 group/ruku transition-all duration-300 hover:scale-110">
          <svg viewBox="0 0 36 36" fill="none" className="w-10 h-10 text-accent/80 drop-shadow-sm" xmlns="http://www.w3.org/2000/svg">
            <circle cx="18" cy="18" r="14" stroke="currentColor" strokeWidth="1" />
            <circle cx="18" cy="18" r="12" stroke="currentColor" strokeWidth="0.5" strokeDasharray="1.5 1.5" />
            {Array.from({ length: 8 }).map((_, i) => {
              const angle = (i * 45 * Math.PI) / 180;
              const x = 18 + 14 * Math.cos(angle);
              const y = 18 + 14 * Math.sin(angle);
              return <circle key={i} cx={x} cy={y} r="0.75" fill="currentColor" />;
            })}
            <text x="18" y="21.5" textAnchor="middle" fontSize="11" fontWeight="bold" fill="currentColor" className="font-serif">ع</text>
            <text x="18" y="29.5" textAnchor="middle" fontSize="7" fontWeight="extrabold" fill="currentColor" className="font-sans">{(ayah.ruku)}</text>
          </svg>
          <span className="absolute -right-12 top-1/2 -translate-y-1/2 text-[9px] font-bold tracking-wider text-accent bg-[#FAF8F5]/95 dark:bg-[#12161A]/95 border border-border/20 px-2 py-0.5 rounded-md opacity-0 group-hover/ruku:opacity-100 transition-opacity font-sans whitespace-nowrap shadow-sm">Ruku' {ayah.ruku}</span>
        </div>
      )}

      {borderless && hasSajdah && (
        <div className="hidden lg:flex absolute -left-14 top-20 items-center justify-center w-10 h-10 select-none pointer-events-auto z-20 group/sajdah transition-all duration-300 hover:scale-110">
          <svg viewBox="0 0 36 36" fill="none" className="w-10 h-10 text-accent/80 drop-shadow-sm" xmlns="http://www.w3.org/2000/svg">
            <rect x="7" y="7" width="22" height="22" rx="2" transform="rotate(45 18 18)" stroke="currentColor" strokeWidth="1" />
            <circle cx="18" cy="18" r="9" stroke="currentColor" strokeWidth="0.5" strokeDasharray="1.5 1.5" />
            <path d="M14 21.5 C14 18.5, 22 18.5, 22 21.5 Z" fill="currentColor" fillOpacity={0.15} stroke="currentColor" strokeWidth="0.75" />
            <path d="M18 13.5 L18 17 M16.5 15 L19.5 15" stroke="currentColor" strokeWidth="0.75" />
          </svg>
          <span className="absolute -right-14 top-1/2 -translate-y-1/2 text-[9px] font-bold tracking-wider text-accent bg-[#FAF8F5]/95 dark:bg-[#12161A]/95 border border-border/20 px-2 py-0.5 rounded-md opacity-0 group-hover/sajdah:opacity-100 transition-opacity font-sans whitespace-nowrap shadow-sm">۩ Sajdah</span>
        </div>
      )}

      {/* Elegant Ruku Divider (Boxed mode only) */}
      {isRukuTransition() && !borderless && (
        <div className="my-10 flex items-center justify-center select-none w-full">
          <div className="flex-1 border-t border-double border-accent/25 dark:border-accent/20" />
          <div className="mx-6 relative z-10 px-5 py-2 border-2 border-double border-accent/35 dark:border-accent/25 rounded-2xl bg-[#FAF8F5] dark:bg-[#12161A] text-xs font-bold text-accent font-sans flex items-center gap-2 shadow-sm">
            <span className="text-accent/60 text-sm">۩</span>
            <span className="tracking-widest uppercase">Section (Ruku' {ayah.ruku - 1} → {ayah.ruku})</span>
            <span className="text-accent/60 text-sm">۩</span>
          </div>
          <div className="flex-1 border-t border-double border-accent/25 dark:border-accent/20" />
        </div>
      )}

      {/* Elegant Ruku Start Divider (Boxed mode only) */}
      {isStartOfRuku() && !isRukuTransition() && !borderless && (
        <div className="my-10 flex items-center justify-center select-none w-full">
          <div className="flex-1 border-t border-dashed border-accent/20 dark:border-accent/15" />
          <div className="mx-6 relative z-10 px-5 py-1.5 border border-accent/25 dark:border-accent/20 rounded-2xl bg-[#FAF8F5] dark:bg-[#12161A] text-xs font-bold text-accent font-sans flex items-center gap-1.5">
            <span className="text-accent/50">✥</span>
            <span className="tracking-wider uppercase">Ruku' {ayah.ruku} Start</span>
            <span className="text-accent/50">✥</span>
          </div>
          <div className="flex-1 border-t border-dashed border-accent/20 dark:border-accent/15" />
        </div>
      )}

      {/* Elegant Surah Header Card (Boxed mode) */}
      {isFirstAyahOfSurah && !borderless && (
        <div className="surah-header-card mb-8 p-8 sm:p-10 relative overflow-hidden rounded-3xl text-center animate-fade-in-up">
          <div className="absolute inset-0 opacity-[0.02] dark:opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'radial-gradient(rgba(212, 175, 55, 0.5) 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>

          {/* Decorative top ornament */}
          <div className="flex items-center justify-center gap-3 mb-5">
            <div className="flex-1 max-w-[100px] h-px bg-gradient-to-r from-transparent to-accent/25 dark:to-accent/20" />
            <svg className="w-4 h-4 text-accent/35 dark:text-accent/30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M12 2 L14 8 L20 8 L15 12 L17 18 L12 14 L7 18 L9 12 L4 8 L10 8 Z" />
            </svg>
            <div className="flex-1 max-w-[100px] h-px bg-gradient-to-l from-transparent to-accent/25 dark:to-accent/20" />
          </div>

          <div className="relative z-10">
            <span className="text-[9px] font-bold text-accent/50 tracking-[0.3em] uppercase font-sans block mb-2">Surah</span>
            {surahArabicName && (
              <div
                className="text-2xl sm:text-3xl text-accent-foreground mb-1"
                dir="rtl"
                style={{
                  fontFamily: "'UthmanicHafs_V22', 'Amiri', serif",
                  fontSize: `${arabicFontSize * 1.15}px`,
                  lineHeight: '1.8',
                }}
              >
                {surahArabicName}
              </div>
            )}
            <h2 className="text-xl sm:text-2xl font-bold font-serif-header text-gray-700 dark:text-gray-200 mb-2">
              {surahName}
            </h2>
            <div className="text-[11px] font-sans text-gray-400 dark:text-gray-500 flex items-center justify-center gap-2 flex-wrap">
              <span>{surahTranslation}</span>
              <span className="w-0.5 h-0.5 rounded-full bg-accent/40" />
              <span>Chapter {surahNumber}</span>
              <span className="w-0.5 h-0.5 rounded-full bg-accent/40" />
              <span>{numberOfAyahs} Verses</span>
            </div>

            {finalHasBismillah && (
              <div className="mt-8 border-t border-border pt-6">
                <div
                  className="leading-relaxed text-accent-foreground font-arabic text-center py-2"
                  style={{
                    fontFamily: "'UthmanicHafs_V22', 'Amiri', serif",
                    direction: 'rtl',
                    fontSize: `${arabicFontSize * 1.3}px`,
                    lineHeight: '2',
                    fontFeatureSettings: "'liga' 1, 'calt' 1, 'ccmp' 1, 'kern' 1, 'mark' 1, 'mkmk' 1",
                  }}
                >
                  بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Elegant Surah Header (Borderless mode) — inspired by traditional mushaf chapter banners */}
      {isFirstAyahOfSurah && borderless && (
        <div className="chapter-heading select-none relative">
          {/* Surah name row — English name | divider | Arabic name */}
          <div className="flex items-center justify-center gap-4 sm:gap-6">
            {/* English name */}
            <h2 className="text-lg sm:text-xl font-bold font-serif-header text-accent leading-tight text-right">
              {surahName}
            </h2>

            {/* Divider */}
            <div className="h-7 w-px bg-gradient-to-b from-transparent via-accent/30 dark:via-accent/25 to-transparent" />

            {/* Arabic name */}
            {surahArabicName && (
              <div
                className="text-xl sm:text-2xl text-accent-foreground"
                dir="rtl"
                style={{
                  fontFamily: "'UthmanicHafs_V22', 'Amiri', serif",
                  fontSize: `${arabicFontSize * 1.1}px`,
                  lineHeight: '1.6',
                }}
              >
                {surahArabicName}
              </div>
            )}
          </div>

          {/* Chapter number & verses — on its own line below */}
          <div className="flex items-center justify-center gap-2 mt-2">
            <span className="text-sm font-bold text-accent font-sans">
              {surahNumber}
            </span>
            <span className="text-[9px] text-accent/50 font-sans uppercase tracking-widest">
              Surah
            </span>
            <span className="text-accent/30 text-xs">•</span>
            <span className="text-xs text-gray-500 dark:text-gray-400 font-sans">
              {numberOfAyahs} verses
            </span>
          </div>

          {/* Bismillah — using QPC Quran font */}
          {finalHasBismillah && (
            <div className="mt-4 text-center">
              <div
                className="inline-block leading-relaxed text-accent-foreground font-arabic text-center"
                style={{
                  fontFamily: "'UthmanicHafs_V22', 'Amiri', serif",
                  direction: 'rtl',
                  fontSize: `${arabicFontSize * 1.2}px`,
                  lineHeight: '1.8',
                  fontFeatureSettings: "'liga' 1, 'calt' 1, 'ccmp' 1, 'kern' 1, 'mark' 1, 'mkmk' 1",
                }}
              >
                بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* Ayah Content Card/Container */}
      <div
        id={`ayah-${surahNumber}-${ayahNumber}`}
        data-ayah={ayahNumber}
        className={`relative group rounded-2xl transition-all duration-300 ${
          isMobile ? 'cursor-default' : 'cursor-pointer'
        } ${
          borderless
            ? 'border border-border bg-card p-4 sm:px-7 sm:py-6 shadow-[0_2px_4px_rgb(24_50_39/0.025)]'
            : 'ayah-card-surface p-4 sm:p-5 lg:p-7'
        } ${
          isMemorization ? `border-l-4 ${highlightClass}` : ''
        } ${
          isSelected
            ? (borderless
                ? 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                : 'ayah-card-selected')
            : ''
        } ${
          isInHighlightedRange
            ? (borderless
                ? 'bg-accent/[0.04] dark:bg-accent/[0.04]'
                : 'border-accent/40 dark:border-accent/30')
            : ''
        } ${
          isCurrentlyPlaying
            ? 'bg-accent/[0.06] dark:bg-accent/[0.07] ring-1 ring-accent/40 dark:ring-accent/40 shadow-[0_0_18px_-4px_rgba(245,158,11,0.25)]'
            : ''
        }`}
        style={borderless ? {} : { paddingLeft: `${padding}px`, paddingRight: `${padding}px`, paddingTop: '1.5rem', paddingBottom: '1.5rem' }}
        onClick={e => { if (!isMobile && !window.getSelection()?.toString() && !(e.target as Element).closest('button, a, [role=button], [role=dialog], input, select, textarea')) onAyahClick(ayahNumber) }}
      >
        {borderless && (
          <>
            <div className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-gradient-to-br from-accent/[0.03] via-accent/[0.005] to-transparent dark:from-accent/[0.05] dark:via-accent/[0.01] to-transparent z-0" />
          </>
        )}

        <div className="relative z-10 w-full">
          {/* Header row: badge and actions */}
          <div className="ayah-controls flex flex-wrap items-center justify-between gap-y-1 mb-3">
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
              <button type="button" className="flex items-center space-x-2 rounded-md hover:bg-secondary"
                aria-label={`Select ayah ${surahNumber}:${ayahNumber} for review`} aria-pressed={isSelected}
                onClick={e => {e.stopPropagation(); onAyahClick(ayahNumber)}}>
                {borderless ? (
                  <VerseStarMedallion num={ayahNumber} className="w-8 h-8 text-accent/85 flex-shrink-0" />
                ) : (
                  <div
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center"
                    style={{
                      background: 'linear-gradient(135deg, #E0BC40 0%, #D4AF37 50%, #C69A1A 100%)',
                      boxShadow: '0 1px 3px rgba(180, 140, 30, 0.2), inset 0 0.5px 0 rgba(255, 255, 255, 0.2)',
                    }}
                  >
                    <span className="text-white font-bold text-xs sm:text-sm">
                      {ayahNumber}
                    </span>
                  </div>
                )}
                <span className="text-xs sm:text-sm font-semibold text-accent font-sans">
                  {surahNumber}:{ayahNumber}
                </span>
              </button>
              {isInHighlightedRange && (() => {
                // Find the review item this ayah belongs to
                const reviewItem = memorizationItems.find(item =>
                  item.surah === surahNumber &&
                  ayahNumber >= item.ayahStart &&
                  ayahNumber <= item.ayahEnd
                );
                const totalAyahs = reviewItem ? reviewItem.ayahEnd - reviewItem.ayahStart + 1 : 0;
                const ratedCount = reviewItem?.individualRatings
                  ? Object.keys(reviewItem.individualRatings).length
                  : 0;
                const allRated = totalAyahs > 0 && ratedCount >= totalAyahs;

                if (allRated) {
                  return (
                    <span className="px-2 py-0.5 text-xs font-semibold bg-success/15 text-success rounded-[var(--radius-sm)] font-sans flex items-center gap-1">
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                      Reviewed
                    </span>
                  );
                }
                return (
                  <span className="px-2 py-0.5 text-xs font-semibold bg-accent/15 text-accent rounded-[var(--radius-sm)] font-sans">
                    {ratedCount > 0 ? `${ratedCount}/${totalAyahs} reviewed` : 'In review'}
                  </span>
                );
              })()}
              {currentRating && (
                <span className={`px-2 py-0.5 text-xs font-semibold rounded-[var(--radius-sm)] font-sans ${
                  currentRating === 'easy' ? 'bg-success/15 text-success' :
                  currentRating === 'medium' ? 'bg-accent/15 text-accent' :
                  'bg-warning/15 text-warning'
                }`}>
                  {currentRating === 'easy' ? 'Easy' : currentRating === 'medium' ? 'Medium' : 'Hard'}
                </span>
              )}
              {hasSajdah && (
                <span className="px-2 py-0.5 text-[10px] font-bold bg-accent/10 text-accent border border-accent/20 rounded-md font-sans flex items-center gap-1">
                  ۩ Sajdah
                </span>
              )}
            </div>
            
            {actionButtons}
          </div>

          {/* Arabic Script */}
          {practicing && practice && !shouldShowHidden ?
            <MemorizeAyah key={mistakeKey} id={practiceId} surah={surahNumber} ayah={ayahNumber}
              text={ayah.text} words={ayah.words} translation={readerTranslation}
              initiallyHidden={hideWords} arabicSize={arabicFontSize} englishSize={translationFontSize}
              close={closePractice} navigate={practice.navigate} />
            : arabicTextContainer}

          {/* English Translation */}
          {readerTranslation && !practicing &&
            <AyahTranslation size={translationFontSize}>{readerTranslation}</AyahTranslation>}
          {showTafsir && !practicing && (
            <section id={tafsirId} aria-label={`Tafsir for ${mistakeKey}`} className="mt-4 pt-4 border-t text-left cursor-auto"
              onClick={e => e.stopPropagation()}>
              <div className="flex gap-2 items-center mb-3">
                <h3 className="font-semibold text-sm">Tafsir</h3>
                {tafsirData?.tafsirs?.length > 0 && (
                  <select aria-label="Commentary source" value={selectedAuthor || ''}
                    className="max-w-full min-w-0 bg-card border rounded-lg p-2 text-sm"
                    onChange={e => setSelectedAuthor(e.target.value)}>
                    {tafsirData.tafsirs.map((t: {author:string}) => <option key={t.author}>{t.author}</option>)}
                  </select>
                )}
                <button className="reader-tool ml-auto" aria-label="Close tafsir" onClick={() => setShowTafsir(false)}><X size={17}/></button>
              </div>
              {loadingTafsir ? <p role="status" className="text-sm">Loading commentary…</p>
                : tafsirData?.tafsirs?.length ? (
                  <div className="max-h-[48dvh] overflow-y-auto overscroll-contain pr-2 leading-relaxed" tabIndex={0}>
                    <TafsirContent content={tafsirData.tafsirs.find((t: {author:string}) => t.author === selectedAuthor)?.content || ''}/>
                  </div>
                ) : <p className="text-sm">Commentary unavailable. <button className="text-primary font-medium" onClick={fetchTafsir}>Try again</button></p>}
            </section>
          )}
        </div>
      </div>

      {/* Review Rating Modal - positioned outside card for proper overlay */}
      {showReviewRatingDropdown && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }}
          data-modal="review-rating"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowReviewRatingDropdown(false);
          }}
        >
          <div className="bg-card text-card-foreground rounded-[var(--radius-2xl)] w-full max-w-md max-h-[90vh] shadow-2xl border border-border flex flex-col animate-fade-in-up overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[var(--radius)] bg-accent/15 flex items-center justify-center flex-shrink-0">
                  <svg className="w-4 h-4 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold font-serif-header text-foreground leading-tight">Finish Review</h3>
                  {(() => {
                    const reviewItem = getReviewItem();
                    const s = reviewItem ? reviewItem.surah : surahNumber;
                    return (
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-sm text-foreground font-medium truncate">{getSurahName(s)}</span>
                        <span className="font-arabic text-accent text-sm" dir="rtl">{getSurahNameArabic(s)}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatAyahRange(s, reviewItem ? reviewItem.ayahStart : ayahNumber, reviewItem ? reviewItem.ayahEnd : ayahNumber)}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>
              <button
                className="w-8 h-8 flex items-center justify-center rounded-[var(--radius-sm)] hover:bg-muted transition-colors flex-shrink-0"
                onClick={() => setShowReviewRatingDropdown(false)}
                aria-label="Close"
                type="button"
              >
                <svg className="h-4 w-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Review Item Info */}
              {(() => {
                const reviewItem = getReviewItem();
                if (!reviewItem) return null;
                const beginnerActive = isItemBeginner(reviewItem);
                return (
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{reviewItem.reviewCount} {reviewItem.reviewCount === 1 ? 'review' : 'reviews'}</span>
                    <span>·</span>
                    <span>{reviewItem.interval}d interval</span>
                    {beginnerActive && (
                      <>
                        <span>·</span>
                        <span className="text-accent font-semibold">Learning mode</span>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* Rating Selection */}
              <div className="space-y-3">
                <div>
                  <h4 className="text-base font-semibold text-foreground mb-1">How well did you remember it?</h4>
                  <p className="text-sm text-muted-foreground">This decides when you'll see this passage again.</p>
                </div>
                {(() => {
                  const reviewItem = getReviewItem();
                  if (!reviewItem) return null;

                  // Get intervals from the selected algorithm
                  const settings = getReviewSettings();
                  const intervals = previewIntervals(reviewItem, settings);

                  const ratingOptions: { rating: 'easy' | 'medium' | 'hard'; label: string; desc: string; color: string; bg: string; border: string }[] = [
                    { rating: 'easy', label: 'Easy', desc: 'Remembered it perfectly', color: 'text-success', bg: 'bg-success/15', border: 'hover:border-success/30 hover:bg-success/[0.04]' },
                    { rating: 'medium', label: 'Medium', desc: 'Mostly remembered it', color: 'text-accent', bg: 'bg-accent/15', border: 'hover:border-accent/30 hover:bg-accent/[0.04]' },
                    { rating: 'hard', label: 'Hard', desc: 'Struggled to remember', color: 'text-warning', bg: 'bg-warning/15', border: 'hover:border-warning/30 hover:bg-warning/[0.04]' },
                  ];

                  return (
                    <div className="space-y-2.5">
                      {ratingOptions.map((opt) => {
                        const days = intervals[opt.rating];
                        return (
                          <button
                            key={opt.rating}
                            disabled={isSubmittingReview}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isSubmittingReview) return;
                              setIsSubmittingReview(true);
                              const itemToSubmit = { ...reviewItem, rating: opt.rating };
                              setShowReviewRatingDropdown(false);
                              // Call onReviewComplete after closing modal
                              Promise.resolve().then(() => {
                                onReviewComplete?.(itemToSubmit);
                              }).finally(() => {
                                setIsSubmittingReview(false);
                              });
                            }}
                            className={`w-full flex items-center justify-between p-3.5 rounded-[var(--radius-lg)] border border-border ${opt.border} transition-colors text-left`}
                          >
                            <div>
                              <div className="font-semibold text-sm text-foreground">{opt.label}</div>
                              <div className="text-xs text-muted-foreground mt-0.5">{opt.desc}</div>
                            </div>
                            <span className={`text-xs font-semibold ${opt.color} ${opt.bg} px-2.5 py-1 rounded-[var(--radius-sm)] flex-shrink-0`}>
                              +{days} {days === 1 ? 'day' : 'days'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Tajweed Breakdown Modal */}
      {showTajweedBreakdown && (
        <TajweedBreakdownModal
          surah={surahNumber}
          ayah={ayahNumber}
          initialWord={studyWord}
          meanings={showWordByWordTooltip ? Object.fromEntries(wordByWordData
            .filter(w => w.surah === surahNumber && w.ayah === ayahNumber)
            .map(w => [w.position, w.translation])) : undefined}
          onClose={() => {setShowTajweedBreakdown(false); setStudyWord(undefined)}}
        />
      )}

    </div>
  );
}
