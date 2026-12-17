'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useState, useEffect, useLayoutEffect, useCallback } from 'react';
import { addMemorizationItem, updateMemorizationItem, getMemorizationItem, toggleMistake, saveHideMistakesSetting, saveLastPage, loadLastPage, saveSelectedReciter, saveFontSettings, saveUISettings, saveReadingLayout, getBookmarks, addBookmark, removeBookmarkByTarget, Bookmark as BookmarkType } from '@/lib/storageService';
import { SYNC_DATA_EVENT } from '@/lib/syncClient';
import { useOptimizedData } from '@/lib/hooks/useOptimizedData';
import { MistakeData } from '@/lib/storageService';
import { MemorizationItem, updateInterval, updateIntervalWithSettings, updateIndividualAyahRating, createMemorizationItem } from '@/lib/spacedRepetition';
import { getReviewSettings } from '@/lib/reviewAlgorithms';
import { pageForAyah, pageReferences, pageCount as TOTAL_QURAN_PAGES, surahList } from '@/lib/readerIndex';
import { getReaderPage } from '@/lib/readerPage';
import { TajweedFocus } from '@/components/TajweedFocus';
import { MemorizeContext } from '@/components/MemorizeContext';
import ReaderIndex from '@/components/ReaderIndex';
import { DEFAULT_RECITER_ID, resolveReciterId } from '@/lib/recitations';
import { generateMemorizationId } from '@/lib/utils';
import AppHeader from '@/components/AppHeader';
import QuranHeaderContent from '@/components/QuranHeaderContent';
import QuranContent from '@/components/QuranContent';
import type { Verse } from '@/lib/recitationControls';
import AudioPlayer from '@/components/AudioPlayer';
import RevisionModal from '@/components/RevisionModal';
import EnhancedMemorizationModal from '@/components/EnhancedMemorizationModal';

// Define interfaces for the data structures
interface PageData {
  number: number;
  ayahs: Array<{
    number: number;
    text: string;
    surah: {
      number: number;
      name: string;
      englishName: string;
    };
    numberInSurah: number;
  }>;
}

interface ReviewItem extends MemorizationItem {
  currentAyah: { surah: number; ayah: number };
}

export default function QuranPage() {
  return (
    <Suspense fallback={
      <div className="reading-surface min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto mb-4 rounded-full loading-shimmer" />
          <p className="text-sm font-medium text-muted-foreground font-sans">Loading Quran…</p>
        </div>
      </div>
    }>
      <QuranPageContent />
    </Suspense>
  );
}

function QuranPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  
  // Use optimized data hook for settings and data
  const {
    hideMistakes,
    selectedReciter: optimizedSelectedReciter,
    fontSettings,
    memorizationItems,
    mistakes,
    setMistakes,
    isLoadingSettings,
    isLoadingData,
    refreshSettings,
    refreshData,
    refreshMistakesOnly,
    invalidateSettingsCache
  } = useOptimizedData();
  
  const [currentPage, setCurrentPage] = useState(1);
  const [practice, setPractice] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [currentSurah, setCurrentSurah] = useState(1);
  const [currentAyah, setCurrentAyah] = useState(1);
  const [readingLayout, setReadingLayout] = useState<'verse'>('verse');
  const [activeAyah, setActiveAyah] = useState<{ surah: number; ayah: number } | null>(null);
  const [pageData, setPageData] = useState<PageData | null>(null);
  const [previousPageData, setPreviousPageData] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState(false);
  const [reload, setReload] = useState(0);
  const [target, setTarget] = useState<{surah: number; ayah: number; top?: boolean} | null>(null);
  const [indexOpen, setIndexOpen] = useState(true);
  const [highlightedRange, setHighlightedRange] = useState<{surah: number, start: number, end: number} | null>(null);
  const [selectedAyahs, setSelectedAyahs] = useState<Set<{surah: number, ayah: number}>>(new Set());
  const [openReviewDropdown, setOpenReviewDropdown] = useState<string | null>(null);
  const [showEnhancedModal, setShowEnhancedModal] = useState(false);

  
  const [reviewsOnCurrentPage, setReviewsOnCurrentPage] = useState<ReviewItem[]>([]);
  
  const [track, setTrack] = useState<Verse | null>(null);
  const [paused, setPaused] = useState(false);
  const [selectedReciter, setSelectedReciter] = useState(DEFAULT_RECITER_ID);
  const [showTranslation, setShowTranslation] = useState(true);
  
  // Font settings state (will be loaded asynchronously)
  const [layoutMode, setLayoutMode] = useState<'spread' | 'single'>('single');
  const [isMobile, setIsMobile] = useState(false);
  const [fontSize] = useState(24); // Remove unused setFontSize
  const [arabicFontSize, setArabicFontSize] = useState(32);
  const [translationFontSize, setTranslationFontSize] = useState(17);
  const [padding, setPadding] = useState(16);
  const [fontTargetArabic, setFontTargetArabic] = useState(true);
  const [selectedLanguage, setSelectedLanguage] = useState('en');
  const [selectedTranslation, setSelectedTranslation] = useState('en.hilali');
  
  // Load font settings from optimized hook
  useEffect(() => {
    if (fontSettings) {
      // Don't apply spread layout on mobile screens
      const savedLayout = fontSettings.layoutMode || 'single';
      setLayoutMode(isMobile ? 'single' : savedLayout);
      setArabicFontSize(fontSettings.arabicFontSize || 32);
      setTranslationFontSize(fontSettings.translationFontSize || 17);
      setPadding(fontSettings.padding ?? 16);
      setFontTargetArabic(fontSettings.fontTargetArabic !== false);
      setSelectedLanguage(fontSettings.selectedLanguage || 'en');
      setSelectedTranslation(fontSettings.selectedTranslation || 'en.hilali');
    }
  }, [fontSettings, isMobile]);

  // Detect mobile viewport and force single-page layout on small screens
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkMobile = () => {
      const mobile = window.innerWidth <= 640;
      setIsMobile(mobile);
      if (mobile) setLayoutMode('single');
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Load reading layout from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('quran-reading-layout');
      if (saved === 'verse') {
        setReadingLayout(saved as any);
      }
    }
  }, []);

  // Save reading layout to localStorage and sync to DB whenever it changes
  useEffect(() => {
    if (isInitialized) {
      localStorage.setItem('quran-reading-layout', readingLayout);
      saveReadingLayout(readingLayout);
    }
  }, [readingLayout, isInitialized]);

  // Set initial active verse when pageData or previousPageData loads
  useEffect(() => {
    if (pageData?.ayahs && pageData.ayahs.length > 0) {
      const isCurrentOnCurrentPage = activeAyah && pageData.ayahs.some(
        (a: any) => a.surah?.number === activeAyah.surah && a.numberInSurah === activeAyah.ayah
      );
      const isCurrentOnPreviousPage = activeAyah && previousPageData?.ayahs?.some(
        (a: any) => a.surah?.number === activeAyah.surah && a.numberInSurah === activeAyah.ayah
      );
      
      if (!isCurrentOnCurrentPage && !isCurrentOnPreviousPage) {
        const firstAyah = pageData.ayahs[0];
        setActiveAyah({
          surah: firstAyah.surah?.number || currentSurah,
          ayah: firstAyah.numberInSurah
        });
      }
    }
  }, [pageData, previousPageData]);
  
  // Update selected reciter from optimized hook
  useEffect(() => {
    if (optimizedSelectedReciter) {
      setSelectedReciter(resolveReciterId(optimizedSelectedReciter));
    }
  }, [optimizedSelectedReciter]);
  

  const [revealedMistakes, setRevealedMistakes] = useState<Set<string>>(new Set());
  const [hideWords, setHideWords] = useState(false);
  const [hideWordsDelay, setHideWordsDelay] = useState(500);

  // Bookmark state
  const [bookmarks, setBookmarks] = useState<BookmarkType[]>([]);
  const [isPageBookmarked, setIsPageBookmarked] = useState(false);

  // Modal states
  const [showRevisionInput, setShowRevisionInput] = useState(false);
  const [revisionInput, setRevisionInput] = useState('');

  // Keep the stored preference key for readers who opted into word meanings.
  const [wordByWordData, setWordByWordData] = useState<any[]>([]);
  const [showWordByWordTooltip, setShowWordByWordTooltip] = useState(false);

  // Load from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('showWordByWordTooltip');
      if (saved !== null) {
        setShowWordByWordTooltip(saved === 'true');
      } else {
        // Default to disabled
        setShowWordByWordTooltip(false);
      }
    }
  }, []);

  // Save to localStorage and sync to DB when changed
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('showWordByWordTooltip', showWordByWordTooltip ? 'true' : 'false');
      // Sync to database if logged in
      saveUISettings({ showWordByWordTooltip });
    }
  }, [showWordByWordTooltip]);

  // Load hideWords + hideWordsDelay from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedHideWords = localStorage.getItem('hideWords');
      if (savedHideWords !== null) setHideWords(savedHideWords === 'true');
      const savedHideWordsDelay = localStorage.getItem('hideWordsDelay');
      if (savedHideWordsDelay !== null) setHideWordsDelay(parseInt(savedHideWordsDelay, 10));
    }
  }, []);

  // Save hideWords to localStorage and sync to DB when changed
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('hideWords', hideWords ? 'true' : 'false');
      saveUISettings({ hideWords });
    }
  }, [hideWords]);

  // Save hideWordsDelay to localStorage and sync to DB when changed
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('hideWordsDelay', String(hideWordsDelay));
      saveUISettings({ hideWordsDelay });
    }
  }, [hideWordsDelay]);

  // Resolve links, history navigation and saved positions through one path.
  useEffect(() => {
    let cancelled = false;
    async function navigate() {
      const reviewId = searchParams.get('review');
      const review = reviewId ? await getMemorizationItem(reviewId).catch(() => null) : null;
      const value = searchParams.get('ayah') ?? '';
      const match = value.match(/^(\d+):(\d+)(?:-\d+)?$/);
      const surah = review?.surah ?? Number(match?.[1] ?? searchParams.get('surah'));
      const ayah = review?.ayahStart ?? Number(match?.[2] ?? searchParams.get('ayahStart') ?? (value || 1));
      const mapped = pageForAyah(surah, ayah);
      const requested = mapped ?? (Number(searchParams.get('page')) || await loadLastPage().catch(() => 1));
      if (cancelled) return;
      const page = Number.isInteger(requested) && requested >= 1 && requested <= TOTAL_QURAN_PAGES ? requested : 1;
      const first = pageReferences(page)[0];
      const [s, a] = (localStorage.getItem('reader-position') || '').split(':').map(Number);
      const resume = !searchParams.has('page') && pageForAyah(s,a) === page;
      const position = mapped ? {surah, ayah} : resume ? {surah:s, ayah:a} : {surah: first.surah.number, ayah: first.numberInSurah};
      const end = review?.ayahEnd ?? Number(searchParams.get('ayahEnd') ?? value.split('-')[1]);
      setHighlightedRange(mapped && end >= ayah ? {surah, start: ayah, end} : null);
      setTarget(mapped || resume ? position : { ...position, top: true });
      setActiveAyah(position);
      setPractice(mapped && searchParams.get('memorize') === '1' ? `${surah}:${ayah}` : null);
      setCurrentSurah(position.surah);
      setCurrentAyah(position.ayah);
      setCurrentPage(page);
      setIsInitialized(true);

    }
    navigate();
    return () => { cancelled = true; };
  }, [searchParams]);

  useEffect(() => {
    if (!isInitialized) return;
    let cancelled = false;
    const adjacent = currentPage + (currentPage % 2 === 1 ? 1 : -1);
    setLoading(true);
    setPageError(false);
    Promise.all([
      getReaderPage(currentPage, selectedTranslation),
      layoutMode === 'spread' ? getReaderPage(adjacent, selectedTranslation) : null,
    ]).then(([page, other]) => {
      if (cancelled) return;
      setPageData(page);
      setPreviousPageData(other);
    }).catch(() => {
      if (!cancelled) setPageError(true);
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [currentPage, isInitialized, layoutMode, selectedTranslation, reload]);

  useLayoutEffect(() => {
    if (loading || pageData?.number !== currentPage || !target) return;
    const frame = requestAnimationFrame(() => {
      const el = document.getElementById(`ayah-${target.surah}-${target.ayah}`);
      if (target.top || !el) {
        window.scrollTo(0, 0);
      } else {
        const start = target.ayah === 1 ? el.closest('[data-verse]') : el;
        const studying = practice === target.surah + ':' + target.ayah;
        const smooth = studying && Math.abs(el.getBoundingClientRect().top) < window.innerHeight * 1.5 &&
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        (start ?? el).scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'instant' });
        if (!studying) el.classList.add('verse-target');
      }
      setCurrentSurah(target.surah);
      setCurrentAyah(target.ayah);
      setTarget(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, target, currentPage, pageData, practice]);

  // Follow the verse nearest the top of the reading area as the reader scrolls.
  useLayoutEffect(() => {
    if (loading || pageData?.number !== currentPage || target || layoutMode !== 'single') return;
    let frame = 0;
    function track() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = (document.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + 48;
        const verse = Array.from(document.querySelectorAll<HTMLElement>('main [data-ayah]'))
          .find(el => el.getBoundingClientRect().bottom > y);
        if (verse) {
          const [,s,a] = verse.id.split('-');
          if (pageForAyah(Number(s), Number(a)) !== currentPage) return;
          setCurrentSurah(Number(s));
          setCurrentAyah(Number(a));
        }
      });
    }
    window.addEventListener('scroll', track, {passive:true});
    return () => { window.removeEventListener('scroll', track); cancelAnimationFrame(frame); };
  }, [loading, pageData, target, layoutMode, currentPage]);

  useEffect(() => {
    if (isInitialized && !loading && pageForAyah(currentSurah, currentAyah) === currentPage) {
      localStorage.setItem('reader-position', currentSurah+':'+currentAyah);
    }
  }, [isInitialized, loading, currentPage, currentSurah, currentAyah]);

  // Save current page to localStorage whenever it changes
  useEffect(() => {
    if (isInitialized && currentPage >= 1 && currentPage <= TOTAL_QURAN_PAGES) {
      saveLastPage(currentPage);
    }
  }, [currentPage, isInitialized]);

  // Save font settings to localStorage whenever they change
  useEffect(() => {
    if (isInitialized) {
      saveFontSettingsToStorage();
    }
  }, [arabicFontSize, translationFontSize, fontTargetArabic, fontSize, padding, layoutMode, selectedLanguage, selectedTranslation, isInitialized]);

  // Load bookmarks on mount
  useEffect(() => {
    const refresh = () => { void getBookmarks().then(setBookmarks).catch(() => {}); };
    refresh();
    window.addEventListener(SYNC_DATA_EVENT, refresh);
    return () => window.removeEventListener(SYNC_DATA_EVENT, refresh);
  }, []);

  // Update isPageBookmarked when bookmarks or currentPage change
  useEffect(() => {
    setIsPageBookmarked(bookmarks.some(b => b.type === 'page' && b.page === currentPage));
  }, [bookmarks, currentPage]);

  const handleTogglePageBookmark = useCallback(async () => {
    const exists = bookmarks.find(b => b.type === 'page' && b.page === currentPage);
    if (exists) {
      await removeBookmarkByTarget('page', { page: currentPage });
      setBookmarks(prev => prev.filter(b => !(b.type === 'page' && b.page === currentPage)));
    } else {
      // Get surah name from page data if available
      const surahName = pageData?.ayahs?.[0]?.surah?.englishName || `Page ${currentPage}`;
      await addBookmark({ type: 'page', page: currentPage, surahName });
      setBookmarks(prev => [...prev, {
        id: `temp-${Date.now()}`,
        type: 'page' as const,
        page: currentPage,
        surahName,
        createdAt: new Date().toISOString(),
      }]);
    }
  }, [bookmarks, currentPage, pageData]);

  const handleToggleAyahBookmark = useCallback(async (surah: number, ayah: number) => {
    const exists = bookmarks.find(b => b.type === 'ayah' && b.surah === surah && b.ayah === ayah);
    if (exists) {
      await removeBookmarkByTarget('ayah', { surah, ayah });
      setBookmarks(prev => prev.filter(b => !(b.type === 'ayah' && b.surah === surah && b.ayah === ayah)));
    } else {
      const surahName = pageData?.ayahs?.find((a: any) => a?.surah?.number === surah)?.surah?.englishName || `Surah ${surah}`;
      await addBookmark({ type: 'ayah', surah, ayah, surahName });
      setBookmarks(prev => [...prev, {
        id: `temp-${Date.now()}`,
        type: 'ayah' as const,
        surah,
        ayah,
        surahName,
        createdAt: new Date().toISOString(),
      }]);
    }
  }, [bookmarks, pageData]);

  const isAyahBookmarked = useCallback((surah: number, ayah: number) => {
    return bookmarks.some(b => b.type === 'ayah' && b.surah === surah && b.ayah === ayah);
  }, [bookmarks]);

  // Detect reviews whenever page data or memorization items change
  useEffect(() => {
    const loadReviews = async () => {
      if (pageData && memorizationItems.length > 0) {
        try {
          const reviews = await getReviewsOnCurrentPage(pageData);
          setReviewsOnCurrentPage(reviews);
        } catch (error) {
          console.error('Error loading reviews on current page:', error);
        }
      }
    };
    loadReviews();
  }, [pageData, memorizationItems]);

  const goToPage = useCallback((page: number) => {
    if (page < 1 || page > TOTAL_QURAN_PAGES || !Number.isInteger(page)) return;
    if (page === currentPage) window.scrollTo(0, 0);
    else window.history.pushState(null, '', `/quran?page=${page}`);
  }, [currentPage]);

  const handleNavigateToAyah = (surah: number, ayah: number) => {
    if (!pageForAyah(surah, ayah)) return;
    const url = `/quran?ayah=${surah}:${ayah}`;
    if (window.location.pathname + window.location.search === url) setTarget({ surah, ayah });
    else window.history.pushState(null, '', url);
  };

  const handleNavigateToSurah = (surah: number) => {
    setSelectedAyahs(new Set());
    handleNavigateToAyah(surah, 1);
  };

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        document.querySelector('[role="dialog"]') ||
        (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], [role="slider"]'))) return;
      if (event.key.toLowerCase() === 'n') setHideWords(prev => !prev);
      if (track || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      goToPage(currentPage + (event.key === 'ArrowLeft' ? 1 : -1) * (layoutMode === 'spread' ? 2 : 1));
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, track, layoutMode, goToPage]);

  // Close review dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = () => {
      if (openReviewDropdown) {
        setOpenReviewDropdown(null);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [openReviewDropdown]);

  const loadMemorizationItems = async () => {
    try {
      // Get regular memorization items only
      // Complex items are handled separately and should not be mixed with regular items
      // This function is no longer needed as data is loaded via useOptimizedData hook
    } catch (error) {
      console.error('Error loading memorization items:', error);
    }
  };

  // These functions are no longer needed as data is loaded via useOptimizedData hook

  const saveFontSettingsToStorage = async () => {
    try {
      await saveFontSettings({
        arabicFontSize,
        translationFontSize,
        fontTargetArabic,
        fontSize,
        padding,
        layoutMode,
        selectedLanguage,
        selectedTranslation,
      });
    } catch (error) {
      console.error('Error saving font settings:', error);
    }
  };

  // Update handleAyahClick to accept surah and ayah
  const handleAyahClick = (surah: number, ayah: number) => {
    setSelectedAyahs(prev => {
      const newSet = new Set(prev);
      const key = JSON.stringify({ surah, ayah });
      let found = false;
      for (const item of newSet) {
        if (JSON.stringify(item) === key) {
          newSet.delete(item);
          found = true;
          break;
        }
      }
      if (!found) {
        newSet.add({ surah, ayah });
      }
      return newSet;
    });
  };

  // Update handleRemoveAyah to accept surah and ayah
  const handleRemoveAyah = (surah: number, ayah: number) => {
    setSelectedAyahs(prev => {
      const newSet = new Set(prev);
      for (const item of newSet) {
        if (item.surah === surah && item.ayah === ayah) {
          newSet.delete(item);
          break;
        }
      }
      return newSet;
    });
  };

  const handleClearSelectedAyahs = () => {
    setSelectedAyahs(new Set());
  };

  const handleAddRevision = () => {
    // Use the enhanced modal for both cases
    setShowEnhancedModal(true);
  };

  const handleEnhancedMemorization = async (selections: any[], name: string, description?: string, memorizationLevel?: string, memorizationAge?: number, isBeginner?: boolean) => {
    try {
      // If all selections are from the same surah and are adjacent, create a single item
      const allSameSurah = selections.every(s => s.surah === selections[0].surah);
      const allAdjacent = selections.length === 1 ||
        (allSameSurah && selections.every((s, i) =>
          i === 0 || s.ayahStart === selections[i-1].ayahEnd + 1
        ));

      if (allSameSurah && allAdjacent) {
        // Create a single memorization item for adjacent ayahs in the same surah
        const minAyah = Math.min(...selections.map(s => s.ayahStart));
        const maxAyah = Math.max(...selections.map(s => s.ayahEnd));
        const surah = selections[0].surah;

        const memorizationItem = await createMemorizationItem(
          surah,
          minAyah,
          maxAyah,
          memorizationLevel,
          undefined, // userTimeZone
          memorizationAge
        );

        memorizationItem.name = name;
        memorizationItem.description = description || '';
        memorizationItem.tags = [];
        memorizationItem.isBeginner = isBeginner || false;
        if (isBeginner) memorizationItem.beginnerStartedAtReview = 0;

        await addMemorizationItem(memorizationItem);
      } else {
        // Create separate memorization items for each selection
        const createdItems = [];
        for (let i = 0; i < selections.length; i++) {
          const selection = selections[i];
          const itemName = selections.length === 1 ? name : `${name} - Part ${i + 1}`;
          const itemDescription = selections.length === 1 ? description : `${description || ''} (Part ${i + 1})`;

          const memorizationItem = await createMemorizationItem(
            selection.surah,
            selection.ayahStart,
            selection.ayahEnd,
            memorizationLevel,
            undefined, // userTimeZone
            memorizationAge
          );

          memorizationItem.name = itemName;
          memorizationItem.description = itemDescription;
          memorizationItem.tags = [];
          memorizationItem.isBeginner = isBeginner || false;
          if (isBeginner) memorizationItem.beginnerStartedAtReview = 0;

          await addMemorizationItem(memorizationItem);
          createdItems.push(memorizationItem);
        }
      }

      // Clear selections and close modal
      setSelectedAyahs(new Set());
      setShowEnhancedModal(false);
      
      // Refresh memorization items to show the new additions in the UI
      loadMemorizationItems();
      
      // Also immediately update reviews on current page to show highlighting
      if (pageData) {
        const updatedReviews = await getReviewsOnCurrentPage(pageData);
        setReviewsOnCurrentPage(updatedReviews);
      }
      
    } catch (error) {
      console.error('Error creating enhanced memorization items:', error);
      throw error;
    }
  };



    const handleRevisionInputSubmit = async () => {
    if (revisionInput.trim()) {
      // Parse the revision input (e.g., "1:1-7" or "Al-Fatiha 1-7")
      const input = revisionInput.trim();
      
      // Try to parse as surah:ayah-ayah format
      const surahAyahMatch = input.match(/^(\d+):(\d+)-(\d+)$/);
      if (surahAyahMatch) {
        const [, surahStr, startStr, endStr] = surahAyahMatch;
        const surah = parseInt(surahStr);
        const start = parseInt(startStr);
        const end = parseInt(endStr);
        
        if (!isNaN(surah) && !isNaN(start) && !isNaN(end)) {
          // Create memorization item
          const id = generateMemorizationId(surah, start, end);
          const item = await createMemorizationItem(surah, start, end, 'active', undefined, 0);
          await addMemorizationItem(item);
          
          // Navigate to the page containing the first ayah
          window.history.pushState(null, '', `/quran?surah=${surah}&ayahStart=${start}&ayahEnd=${end}`);
          setRevisionInput('');
          setShowRevisionInput(false);
          loadMemorizationItems();
          return;
        }
      }
      
      // Try to parse as surah name format
      const surahNameMatch = input.match(/^([A-Za-z\s-]+)\s+(\d+)-(\d+)$/);
      if (surahNameMatch) {
        const [, surahName, startStr, endStr] = surahNameMatch;
        const start = parseInt(startStr);
        const end = parseInt(endStr);
        
        // Find surah by name
        const surah = surahList.find(s => 
          s.englishName.toLowerCase().includes(surahName.toLowerCase()) ||
          s.name.toLowerCase().includes(surahName.toLowerCase())
        );
        
        if (surah && !isNaN(start) && !isNaN(end)) {
          const id = generateMemorizationId(surah.number, start, end);
          const item = await createMemorizationItem(surah.number, start, end, 'active', undefined, 0);
          await addMemorizationItem(item);
          
          window.history.pushState(null, '', `/quran?surah=${surah.number}&ayahStart=${start}&ayahEnd=${end}`);
          setRevisionInput('');
          setShowRevisionInput(false);
          loadMemorizationItems();
          return;
        }
      }
      
      // If parsing fails, show error or use default
      console.error('Could not parse revision input:', input);
    }
  };

  const handleQuickReview = async (surahNumber: number, ayahNumber: number, rating: 'easy' | 'medium' | 'hard') => {
    try {
      // Find the memorization item that contains this ayah
      const item = memorizationItems.find((item: MemorizationItem) =>
        item.surah === surahNumber &&
        ayahNumber >= item.ayahStart &&
        ayahNumber <= item.ayahEnd
      );

      if (item) {
        // Rate this individual verse, not the whole range
        const { updatedItem } = updateIndividualAyahRating(item, ayahNumber, rating);
        await updateMemorizationItem(updatedItem);
        await refreshData();
      }
    } catch (error) {
      console.error('Error in handleQuickReview:', error);
    }
  };

  const handleOverallRating = async (item: any) => {
    if (item && item.rating) {
      const rating = item.rating;
      const { rating: _rating, ...itemWithoutRating } = item;
      const settings = getReviewSettings();
      const updatedItem = updateIntervalWithSettings(itemWithoutRating, rating, settings);
      await updateMemorizationItem(updatedItem);
      await refreshData();
    }
  };

  const handleToggleMistake = async (surahNumber: number, ayahNumber: number) => {
    const mistakeKey = `${surahNumber}:${ayahNumber}`;
    // Clear any reveal state for this ayah — toggling the mistake should
    // reset the hidden/revealed view to a clean state.
    setRevealedMistakes(prev => {
      if (!prev.has(mistakeKey)) return prev;
      const next = new Set(prev);
      next.delete(mistakeKey);
      return next;
    });
    // Optimistically update mistakes state so the UI (header nav, overlays)
    // reflects the change immediately without waiting for the async refresh.
    const wasMarked = Boolean(mistakes[mistakeKey]);
    setMistakes(prev => {
      const next = { ...prev };
      if (wasMarked) {
        delete next[mistakeKey];
      } else {
        next[mistakeKey] = {
          timestamp: new Date().toISOString(),
          surah: surahNumber,
          ayah: ayahNumber,
        };
      }
      return next;
    });
    try {
      await toggleMistake(surahNumber, ayahNumber);
      refreshMistakesOnly();
    } catch (error) {
      console.error('Error toggling mistake:', error);
      // Revert optimistic update on error
      setMistakes(prev => {
        const next = { ...prev };
        if (wasMarked) {
          next[mistakeKey] = { timestamp: new Date().toISOString(), surah: surahNumber, ayah: ayahNumber };
        } else {
          delete next[mistakeKey];
        }
        return next;
      });
      refreshMistakesOnly();
    }
  };

  const handleRevealMistake = (surahNumber: number, ayahNumber: number) => {
    const mistakeKey = `${surahNumber}:${ayahNumber}`;
    setRevealedMistakes(prev => new Set([...prev, mistakeKey]));
  };

  // Clear revealed mistakes when the page changes — stale reveals from
  // other pages are meaningless and would cause hidden verses to show.
  useEffect(() => {
    setRevealedMistakes(new Set());
  }, [currentPage]);

  const getReviewsOnCurrentPage = async (currentPageData: PageData): Promise<ReviewItem[]> => {
    if (!currentPageData || !currentPageData.ayahs) return [];

    const reviews: ReviewItem[] = [];
    
    try {
      // Use memorization items from optimized hook
      const allItems = memorizationItems;
      
      currentPageData.ayahs.forEach((ayah: any) => {
        const surahNumber = ayah.surah?.number;
        const ayahNumber = ayah.numberInSurah;
        
        if (surahNumber && ayahNumber) {
          const item = allItems.find((item: MemorizationItem) => 
            item.surah === surahNumber && 
            ayahNumber >= item.ayahStart && 
            ayahNumber <= item.ayahEnd
          );
          
          // Show ALL memorization items on this page, regardless of completion status
          // This allows multiple reviews per day - no filtering by nextReview or completedToday
          if (item) {
            const reviewItem: ReviewItem = {
              ...item,
              currentAyah: { surah: surahNumber, ayah: ayahNumber }
            };
            reviews.push(reviewItem);
          }
        }
      });
      
      return reviews;
    } catch (error) {
      console.error('Error getting reviews on current page:', error);
      return [];
    }
  };

  function playAyahAudio(surah: number, ayah: number) {
    if (track?.surah === surah && track.ayah === ayah) {
      setPaused(value => !value);
      return;
    }
    setPaused(false);
    setTrack({surah, ayah});
  }

  function followAudio(verse: Verse) {
    const page = pageForAyah(verse.surah, verse.ayah);
    if (!page) return;
    setCurrentPage(page);
    setCurrentSurah(verse.surah);
    setCurrentAyah(verse.ayah);
    setTarget(verse);
  }

  // Fetch word-by-word translation for the current page
  // Only fetch if the feature is explicitly enabled
  useEffect(() => {
    async function fetchWordByWord() {
      try {
        if (!showWordByWordTooltip) {
          setWordByWordData([]);
          return;
        }

        const pagesToFetch = [currentPage];
        if (layoutMode === 'spread' && previousPageData?.number) {
          pagesToFetch.push(previousPageData.number);
        }

        // Fetch all pages in parallel
        const results = await Promise.all(
          pagesToFetch.map(p => fetch(`/api/wordbyword?page=${p}`).then(res => res.ok ? res.json() : null).catch(() => null))
        );
        const allWords: any[] = [];
        for (const data of results) {
          if (data?.words) allWords.push(...data.words);
        }
        setWordByWordData(allWords);
      } catch {
        setWordByWordData([]);
      }
    }
    fetchWordByWord();
  }, [currentPage, layoutMode, previousPageData?.number, showWordByWordTooltip]);

  // Open Add Review modal if addReview param is present
  useEffect(() => {
    if (searchParams.get('addReview')) {
      setShowEnhancedModal(true);
    }
  }, [searchParams]);

  // Remove addReview param from URL when modal is closed
  const handleCloseEnhancedModal = () => {
    setShowEnhancedModal(false);
    if (searchParams.get('addReview')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('addReview');
      router.replace(url.pathname + url.search);
    }
  };

  // Add this guard clause after all hooks
  if (!isInitialized) return null;

  return (
    <TajweedFocus>
    <div className="reading-surface min-h-screen pb-32">
      {/* Header */}
      <AppHeader 
        pageType="quran"
        quranHeaderComponent={<>
          <QuranHeaderContent
            indexOpen={indexOpen}
            onToggleIndex={() => setIndexOpen(v => !v)}
            currentPage={currentPage}
            currentSurah={currentSurah}
            totalPages={TOTAL_QURAN_PAGES}
            onPageChange={goToPage}
            onNavigateToAyah={handleNavigateToAyah}
            surahList={surahList}
            showTranslation={showTranslation}
            onToggleTranslation={() => setShowTranslation(!showTranslation)}
            layoutMode={layoutMode}
            onToggleLayout={() => {
              // Prevent switching to spread on mobile screens
              if (isMobile && layoutMode === 'single') return;
              setLayoutMode(layoutMode === 'spread' ? 'single' : 'spread');
            }}
            selectedReciter={selectedReciter}
            onReciterChange={(reciter: string) => {
              setSelectedReciter(reciter);
              saveSelectedReciter(reciter);
            }}
            onEnhancedMemorization={() => setShowEnhancedModal(true)}
            arabicFontSize={arabicFontSize}
            translationFontSize={translationFontSize}
            onArabicSizeChange={setArabicFontSize}
            onTranslationSizeChange={setTranslationFontSize}
            padding={padding}
            onPaddingChange={setPadding}
            hideMistakes={hideMistakes}
            onToggleHideMistakes={() => {
              const newHideMistakes = !hideMistakes;
              saveHideMistakesSetting(newHideMistakes);
              refreshSettings();
            }}
            hideWords={hideWords}
            onToggleHideWords={() => setHideWords((prev) => !prev)}
            hideWordsDelay={hideWordsDelay}
            onHideWordsDelayChange={setHideWordsDelay}
            showWordByWordTooltip={showWordByWordTooltip}
            onToggleWordByWordTooltip={() => setShowWordByWordTooltip((prev) => !prev)}
            currentAyah={currentAyah}
            onNavigateToNextMistake={handleNavigateToAyah}
            pageData={pageData}
            mistakes={mistakes}
          />
          <AudioPlayer track={track} reciterId={selectedReciter} paused={paused} setPaused={setPaused}
            onStop={() => setTrack(null)}
            onLocate={followAudio}
            onChange={verse => {
              setTrack(verse);
              setPaused(false);
              followAudio(verse);
            }}/>
        </>}
      />

      {/* Revision Input Modal */}
      <RevisionModal
        isOpen={showRevisionInput}
        revisionInput={revisionInput}
        onInputChange={setRevisionInput}
        onSubmit={handleRevisionInputSubmit}
        onClose={() => {
                  setShowRevisionInput(false);
                  setRevisionInput('');
                }}
      />



      {/* Enhanced Memorization Modal */}
      <EnhancedMemorizationModal
        isOpen={showEnhancedModal}
        currentAyah={currentAyah}
        currentPage={currentPage}
        currentSurah={currentSurah}
        pageData={pageData}
        selectedAyahs={selectedAyahs}
        onConfirm={handleEnhancedMemorization}
        onClose={handleCloseEnhancedModal}
      />

      {/* Quran Content */}
      <MemorizeContext.Provider value={{
        active: practice, setActive: setPractice,
        navigate: ref => {
          const url = '/quran?ayah=' + ref + '&memorize=1';
          if (window.location.pathname + window.location.search === url) {
            setPractice(ref);
            const [surah, ayah] = ref.split(':').map(Number);
            setTarget({surah, ayah});
          } else window.history.pushState(null, '', url);
        },
      }}>
      <div className="reader-layout">
        {layoutMode === 'single' && indexOpen && (
          <aside className="reader-sidebar hidden lg:flex">
            <ReaderIndex currentSurah={currentSurah} currentAyah={currentAyah} onNavigate={handleNavigateToAyah} onPageChange={goToPage} />
          </aside>
        )}
        <div className="min-w-0 flex-1">
        {pageError ? <div role="alert" className="text-center py-16">
          <p>Couldn’t load page {currentPage}.</p>
          <button className="text-primary underline mt-3" onClick={() => setReload(n => n + 1)}>Try again</button>
        </div> : <QuranContent
        loading={loading}
        pageData={pageData}
        previousPageData={previousPageData}
        layoutMode={layoutMode}
        currentPage={currentPage}
        showTranslation={showTranslation}
        memorizationItems={memorizationItems}
        highlightedRange={highlightedRange}
        selectedAyahs={selectedAyahs}
        openReviewDropdown={openReviewDropdown}
        onAyahClick={handleAyahClick}
        onPlayAudio={playAyahAudio}
        onQuickReview={handleQuickReview}
        onToggleReviewDropdown={setOpenReviewDropdown}
        onAddRevision={handleAddRevision}
        onRemoveAyah={handleRemoveAyah}
        onClearSelectedAyahs={handleClearSelectedAyahs}
        onReviewComplete={handleOverallRating}
        reviewsOnPage={reviewsOnCurrentPage}
        fontSize={fontTargetArabic ? arabicFontSize : translationFontSize}
        arabicFontSize={arabicFontSize}
        translationFontSize={translationFontSize}
        fontTargetArabic={fontTargetArabic}
        mistakes={mistakes}
        onToggleMistake={handleToggleMistake}
        hideMistakes={hideMistakes}
        onRevealMistake={handleRevealMistake}
        revealedMistakes={revealedMistakes}
        hideWords={hideWords}
        hideWordsDelay={hideWordsDelay}
        wordByWordData={wordByWordData}
        showWordByWordTooltip={showWordByWordTooltip}
        padding={padding}
        readingLayout={readingLayout}
        activeAyah={activeAyah}
        onActiveAyahChange={setActiveAyah}
        playingAyah={paused ? null : track}
        isPageBookmarked={isPageBookmarked}
        onTogglePageBookmark={handleTogglePageBookmark}
        isAyahBookmarked={isAyahBookmarked}
        onToggleAyahBookmark={handleToggleAyahBookmark}
      />}
        </div>
      </div>
      </MemorizeContext.Provider>

    </div>
    </TajweedFocus>
  );
}
