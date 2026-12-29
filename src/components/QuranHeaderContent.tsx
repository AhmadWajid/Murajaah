'use client';

import Link from 'next/link';
import { useState, useEffect, useRef } from 'react';
import { Button } from './ui/button';
import { Switch } from './ui/switch';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import ReaderIndex from './ReaderIndex';
import type { ReadingLayout } from '@/lib/readerPage';
import { Flag, Rows3, AlignJustify, PanelLeft, ChevronDown, Plus, ChevronLeft, ChevronRight, Settings, Volume2, Search, X, Palette, TriangleAlert } from 'lucide-react';
import { getNextMistakeInVerseOrder, getPreviousMistakeInVerseOrder, type MistakeData } from '@/lib/storageService';
import { useTajweedFocus } from './TajweedFocus';
import TajweedLegend, { topicNames } from './TajweedLegend';
import ReciterPicker from './ReciterPicker';

interface QuranHeaderContentProps {
  indexOpen: boolean;
  onToggleIndex: () => void;
  currentPage: number;
  currentSurah: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onNavigateToAyah: (surahNumber: number, ayahNumber: number) => void;
  surahList: any[];
  showTranslation: boolean;
  onToggleTranslation: () => void;
  readingLayout: ReadingLayout;
  onReadingLayoutChange: (layout: ReadingLayout) => void;
  layoutMode: 'spread' | 'single';
  onToggleLayout: () => void;
  selectedReciter: string;
  onReciterChange: (reciter: string) => void;
  onEnhancedMemorization?: () => void;
  arabicFontSize: number;
  translationFontSize: number;
  onArabicSizeChange: (size: number) => void;
  onTranslationSizeChange: (size: number) => void;
  padding: number;
  onPaddingChange: (padding: number) => void;
  hideMistakes?: boolean;
  onToggleHideMistakes?: () => void;
  showWordByWordTooltip?: boolean;
  onToggleWordByWordTooltip?: () => void;
  currentAyah?: number;
  onNavigateToNextMistake?: (surahNumber: number, ayahNumber: number) => void;
  pageData?: any;
  mistakes?: Record<string, MistakeData | boolean>;
  hideWords: boolean;
  onToggleHideWords: () => void;
  hideWordsDelay: number;
  onHideWordsDelayChange: (delay: number) => void;
}

const tools = {
  display: {label: 'Reading layout', icon: Rows3, hint: 'Text size, translation and self-test'},
  tajweed: {label: 'Tajweed colors', icon: Palette, hint: 'Highlight a rule or turn colors off'},
  reciter: {label: 'Reciter', icon: Volume2, hint: 'Choose a voice for playback'},
  mistakes: {label: 'Mistakes', icon: TriangleAlert, hint: 'Jump to a marked ayah'},
};
type Tool = keyof typeof tools;

function RangeControl({label, value, change, min = 16, max = 48, step = 1, unit = 'px'}: {
  label: string; value: number; change: (value: number) => void;
  min?: number; max?: number; step?: number; unit?: string;
}) {
  return <label className="grid gap-1.5 text-sm font-medium py-1.5">
    <span className="flex justify-between">{label}<span className="text-muted-foreground tabular-nums">{value} {unit}</span></span>
    <input type="range" className="w-full accent-primary h-5 cursor-pointer" aria-label={label}
      value={value} min={min} max={max} step={step} onChange={e => change(e.target.valueAsNumber)}/>
  </label>;
}

function Toggle({label, checked, change}: {label: string; checked?: boolean; change?: () => void}) {
  if (!change) return null;
  return <label className="flex gap-2 justify-between items-center py-2.5 text-sm cursor-pointer">
    {label}<Switch aria-label={label} checked={!!checked} onCheckedChange={change}/>
  </label>;
}

function DisplaySettings(p: QuranHeaderContentProps) {
  return <div className="px-5 pb-3 overflow-y-auto overscroll-contain divide-y">
    <div className="pb-4 pt-1">
      <h4 className="text-sm font-medium mb-2">Reading layout</h4>
      <div role="group" aria-label="Reading layout" className="grid grid-cols-2 bg-muted p-1 gap-1 rounded-xl">
        {([['verse', 'Verse cards', Rows3], ['continuous', 'Continuous', AlignJustify]] as const).map(([value, label, Icon]) =>
          <button key={value} aria-pressed={p.readingLayout === value}
            onClick={() => p.onReadingLayoutChange(value)}
            className="flex gap-1.5 items-center justify-center h-11 text-[13px] font-semibold rounded-lg text-muted-foreground hover:text-primary aria-pressed:bg-card aria-pressed:shadow-sm aria-pressed:text-primary">
            <Icon size={16}/>{label}
          </button>)}
      </div>
      {p.readingLayout === 'continuous' && <p className="text-xs text-muted-foreground mt-2">
        Tap an ayah to highlight it. Open Study for {p.showTranslation ? 'translation and ' : ''}tools.
      </p>}
    </div>
    <div className="py-2">
      <RangeControl label="Arabic size" value={p.arabicFontSize} change={p.onArabicSizeChange}/>
      <Toggle label="Show translation" checked={p.showTranslation} change={p.onToggleTranslation}/>
      {p.showTranslation && <RangeControl label="Translation size" value={p.translationFontSize} change={p.onTranslationSizeChange}/>}
      <RangeControl label="Side margins" value={p.padding} min={0} max={64} change={p.onPaddingChange}/>
      <div className="max-[640px]:hidden"><Toggle label="Two-page spread" checked={p.layoutMode === 'spread'} change={p.onToggleLayout}/></div>
      <Toggle label="Meanings in Word sounds" checked={p.showWordByWordTooltip} change={p.onToggleWordByWordTooltip}/>
    </div>
    <div className="pt-3">
      <h4 className="text-muted-foreground text-xs font-semibold">Self-test</h4>
      <Toggle label="Hide marked mistakes" checked={p.hideMistakes} change={p.onToggleHideMistakes}/>
      <Toggle label="Hide words" checked={p.hideWords} change={p.onToggleHideWords}/>
      {p.hideWords && <RangeControl label="Hide again after" value={p.hideWordsDelay} min={0} max={3000} step={100}
        unit="ms" change={p.onHideWordsDelayChange}/>}
    </div>
  </div>;
}

export default function QuranHeaderContent(props: QuranHeaderContentProps) {
  const {currentPage, currentSurah, totalPages, onPageChange, onNavigateToAyah, surahList,
    layoutMode, selectedReciter, onReciterChange, onEnhancedMemorization, currentAyah = 1,
    onNavigateToNextMistake, pageData, mistakes} = props;
  const {topic} = useTajweedFocus();
  const [panel, setPanel] = useState<Tool | 'settings' | null>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  function dismiss() {
    setPanel(null);
    opener.current?.focus({preventScroll:true});
  }

  useEffect(() => {
    if (!panel) return;
    const root = panelRef.current;
    const search = window.matchMedia('(pointer: fine)').matches && root?.querySelector('input[type=search]');
    (search instanceof HTMLInputElement ? search : root)?.focus({preventScroll:true});
    function outside(e: Event) {
      if (!toolbar.current?.contains(e.target as Node)) setPanel(null);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (panel === 'settings') dismiss();
        else setPanel('settings');
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [panel]);

  const [showSurahSelector, setShowSurahSelector] = useState(false);
  const [draftPage, setPageInput] = useState<string>();
  const pageInput = draftPage ?? String(currentPage);
  const commitPage = () => {
    const page = Number(pageInput);
    if (Number.isInteger(page) && page >= 1 && page <= totalPages) onPageChange(page);
    setPageInput(undefined);
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (document.querySelector('[data-slot="dialog-content"]')) return;
        setPanel(null);
        setShowSurahSelector(true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  const [nextMistake, setNextMistake] = useState<MistakeData | null>(null);
  const [prevMistake, setPrevMistake] = useState<MistakeData | null>(null);
  useEffect(() => {
    const loadMistakes = async () => {
      try {
        const [next, prev] = await Promise.all([
          getNextMistakeInVerseOrder(currentSurah, currentAyah, pageData?.ayahs),
          getPreviousMistakeInVerseOrder(currentSurah, currentAyah, pageData?.ayahs),
        ]);
        setNextMistake(next);
        setPrevMistake(prev);
      } catch (error) {
        console.error('Error loading mistakes:', error);
        setNextMistake(null);
        setPrevMistake(null);
      }
    };
    loadMistakes();
  }, [currentSurah, currentAyah, pageData, mistakes]);


  const hasMistakes = mistakes && Object.values(mistakes).some(Boolean);
  const step = layoutMode === 'spread' ? 2 : 1;
  return (
    <>
      <div className="reader-toolbar" data-docked={props.indexOpen && layoutMode === 'single'}>
        <div className="flex gap-1 items-center min-w-0">
          {layoutMode === 'single' && <button className="reader-tool hidden lg:flex" aria-label="Toggle Quran index" title="Quran index"
            aria-expanded={props.indexOpen} onClick={props.onToggleIndex}><PanelLeft size={18}/></button>}
          <button className="reader-tool min-w-0" onClick={() => setShowSurahSelector(true)} aria-label="Find surah or ayah">
            <Search size={16} className="shrink-0"/>
            <span className={'flex min-w-0 gap-1.5 ' + (hasMistakes ? 'max-[420px]:flex-col max-[420px]:gap-0 max-[420px]:text-left' : '')}>
              <span className="truncate">{surahList[currentSurah - 1]?.englishName}</span>
              <span className="text-primary tabular-nums">{currentSurah}:{currentAyah}</span>
            </span>
            <ChevronDown size={14} className="shrink-0"/>
          </button>
        </div>
        <div className="reader-pager">
          <button aria-label="Next page" onClick={() => onPageChange(currentPage + step)}
            disabled={currentPage + step > totalPages}><ChevronLeft size={17}/></button>
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <span className="hidden min-[480px]:inline">Page</span>
            <input aria-label="Page number" type="text" inputMode="numeric" value={pageInput}
              onFocus={e => e.target.select()} onChange={e => setPageInput(e.target.value)}
              onBlur={commitPage} onKeyDown={e => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') setPageInput(undefined);
              }} className="w-9 rounded bg-secondary text-primary text-sm text-center h-7 font-semibold" />
            <span className="hidden sm:inline">/ {totalPages}</span>
          </label>
          <button aria-label="Previous page" onClick={() => onPageChange(currentPage - step)}
            disabled={currentPage <= step}><ChevronRight size={17}/></button>
        </div>
        <div className="reader-tools relative" ref={toolbar}>
          {hasMistakes &&
            <Link href={`/quran?mistakes=${currentSurah}:${currentAyah}`} title="Practice mistakes" aria-label="Practice mistakes"
              className="reader-tool text-primary">
              <Flag size={17}/><span className="hidden md:inline">Practice mistakes</span>
            </Link>}
          <button className="reader-tool" aria-label="Reader settings" title="Reader settings"
            aria-haspopup="dialog" aria-expanded={!!panel} aria-controls={panel ? 'reader-options' : undefined}
            onClick={e => {opener.current = e.currentTarget; setPanel(panel ? null : 'settings')}}>
            <Settings size={18}/><span className="hidden md:inline">Settings</span>
          </button>
          {onEnhancedMemorization && <Button size="lg" title="Add review" aria-label="Add review"
            onClick={() => {setPanel(null); onEnhancedMemorization();}} className="sm:ml-2 max-[560px]:size-10 max-[560px]:has-[>svg]:px-0">
            <Plus size={17}/><span className="hidden min-[560px]:inline">Add review</span>
          </Button>}
          {panel && <div key={panel} ref={panelRef} role="dialog" id="reader-options" tabIndex={-1}
            aria-labelledby="options-title" className="reader-options absolute right-0 top-full flex flex-col bg-card border rounded-2xl outline-none">
            <div className="flex items-center gap-1 px-2 py-2 border-b">
              {panel !== 'settings' && <button className="reader-tool size-11" aria-label="Back to settings"
                onClick={() => setPanel('settings')}><ChevronLeft size={18}/></button>}
              <h3 id="options-title" className="text-base font-semibold first:pl-3">
                {panel === 'settings' ? 'Reader settings' : tools[panel].label}
              </h3>
              <button className="reader-tool ml-auto size-11" aria-label="Close panel" onClick={dismiss}><X size={18}/></button>
            </div>
            {panel === 'settings' && <div className="overflow-y-auto overscroll-contain p-2">
              {(Object.keys(tools) as Tool[]).map(key => {
                if (key === 'mistakes' && (!onNavigateToNextMistake || (!prevMistake && !nextMistake))) return null;
                const {label, icon: Icon, hint} = tools[key];
                return <button key={key} className="flex gap-3 items-center rounded-xl hover:bg-muted text-left w-full px-3 py-3.5"
                  onClick={() => setPanel(key)}>
                  <Icon size={18} className="text-primary shrink-0"/>
                  <span className="flex-1 text-sm font-semibold">{label}
                    <span className="block text-xs font-normal text-muted-foreground mt-1">
                      {key === 'tajweed' && topic ? topicNames[topic] ?? 'Colors off' : hint}
                    </span>
                  </span>
                  <ChevronRight size={16} className="text-muted-foreground"/>
                </button>;
              })}
            </div>}
            {panel === 'tajweed' && <TajweedLegend close={dismiss}/>}
            {panel === 'reciter' && <ReciterPicker selected={selectedReciter} choose={id => {onReciterChange(id); dismiss();}}/>}
            {panel === 'display' && <DisplaySettings {...props}/>}
            {panel === 'mistakes' && <div className="px-3 pb-3">
              {[prevMistake, nextMistake].map((m,i) => m && <button key={i}
                className="w-full flex justify-between rounded-lg text-sm py-3 px-2 hover:bg-muted"
                onClick={() => {dismiss(); onNavigateToNextMistake?.(m.surah, m.ayah);}}>
                {i ? 'Next' : 'Previous'} mistake <span className="text-primary">{m.surah}:{m.ayah}</span>
              </button>)}
            </div>}
          </div>}
        </div>
      </div>
      <Dialog open={showSurahSelector} onOpenChange={setShowSurahSelector}>
        <DialogContent className="h-[min(76dvh,640px)] flex flex-col rounded-2xl bg-card p-5">
          <DialogTitle>Go to a passage</DialogTitle>
          <DialogDescription className="sr-only">Find a surah, ayah, juz or page.</DialogDescription>
          <ReaderIndex autoFocus currentSurah={currentSurah} currentAyah={currentAyah}
            onNavigate={(s,a) => { setShowSurahSelector(false); onNavigateToAyah(s,a); }}
            onPageChange={p => { setShowSurahSelector(false); onPageChange(p); }} />
        </DialogContent>
      </Dialog>

    </>
  );
}
