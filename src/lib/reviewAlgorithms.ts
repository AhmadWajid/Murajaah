/**
 * Review Algorithms — Three spaced repetition strategies for Quran memorization.
 *
 * Research-based implementation drawing from:
 *  - FSRS-6 (Free Spaced Repetition Scheduler) — DSR model (Difficulty, Stability, Retrievability)
 *    https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm
 *  - SM-2 (SuperMemo 2) — Classic ease-factor algorithm used by Anki for years
 *  - An app-specific fixed ladder inspired by staged Hifz revision
 *
 * Beginner Mode (per-passage): When a passage is marked as "still learning",
 * intervals stay short until the student builds confidence. Auto-disables
 * after five successful reviews on separate calendar days. Can always be re-toggled per passage.
 */

import type { MemorizationItem, ReviewRating } from './spacedRepetition';
import { getUserTimeZone, getTodayInUserTimeZone, addDaysInUserTimeZone } from './utils';
import { DateTime } from 'luxon';

export type AlgorithmType = 'adaptive' | 'classic' | 'hifz';

export const REVIEW_PACES = {
  steady: { label: 'Steady', maxDays: 30 },
  frequent: { label: 'Frequent', maxDays: 14 },
  intensive: { label: 'Intensive', maxDays: 7 },
} as const;
export type ReviewPace = keyof typeof REVIEW_PACES;

export interface ReviewSettings {
  algorithm: AlgorithmType;
  pace?: ReviewPace;
  dailyAyahs?: number;
}

export const DEFAULT_SETTINGS: Required<ReviewSettings> = {
  algorithm: 'adaptive', pace: 'steady', dailyAyahs: 30,
};

export function reviewPace(pace?: ReviewPace) {
  return pace && Object.hasOwn(REVIEW_PACES, pace) ? REVIEW_PACES[pace] : REVIEW_PACES.steady;
}

export function dailyTarget(value?: number): number {
  return value !== undefined && Number.isInteger(value) && value >= 1 && value <= 6236 ? value : DEFAULT_SETTINGS.dailyAyahs;
}

export const ALGORITHM_INFO: Record<AlgorithmType, { name: string; shortDesc: string; details: string; recommended?: boolean }> = {
  adaptive: { name: 'Adaptive', shortDesc: 'Adjusts to your recall', recommended: true,
    details: 'Uses FSRS-6 to estimate memory strength. Easy can double your last gap. Medium grows more slowly and tops out around two thirds of your pace limit.' },
  classic: { name: 'Classic', shortDesc: 'Simple ease-based progression',
    details: 'Starts with a one-day gap. Later gaps grow according to your ratings and how much time has passed.' },
  hifz: { name: 'Traditional Hifz', shortDesc: 'Fixed revision ladder',
    details: 'Steps through 1, 2, 4, 7, 14 and 30 days up to your pace limit. Easy moves up one step and Medium holds your place.' },
};

/* ─── FSRS-6 Default Parameters ─── */
// Source: https://github.com/open-spaced-repetition/py-fsrs/blob/main/fsrs/scheduler.py
const FSRS_PARAMS = [
  0.212,    // w0:  initial stability for Again
  1.2931,   // w1:  initial stability for Hard
  2.3065,   // w2:  initial stability for Good (Medium)
  8.2956,   // w3:  initial stability for Easy
  6.4133,   // w4:  initial difficulty (D0 when rating = Again)
  0.8334,   // w5:  difficulty slope
  3.0194,   // w6:  difficulty delta multiplier
  0.001,    // w7:  mean reversion weight
  1.8722,   // w8:  stability growth base (e^w8)
  0.1666,   // w9:  stability decay (S^-w9)
  0.796,    // w10: retrievability impact on growth
  1.4835,   // w11: forget stability base
  0.0614,   // w12: forget difficulty impact (D^-w12)
  0.2629,   // w13: forget stability impact ((S+1)^w13 - 1)
  1.6483,   // w14: forget retrievability impact
  0.6014,   // w15: hard penalty multiplier
  1.8729,   // w16: easy bonus multiplier
  0.5425,   // w17: short-term stability growth
  0.0912,   // w18: short-term rating offset
  0.0658,   // w19: short-term stability decay
  0.1542,   // w20: forgetting curve decay
];

const DECAY = -FSRS_PARAMS[20];
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
const DESIRED_RETENTION = 0.9;
const MAX_INTERVAL = 365;

/* ─── FSRS Core Functions ─── */

// Map our 3-grade system (easy/medium/hard) to FSRS 4-grade (1=again, 2=hard, 3=good, 4=easy)
// Three-button contract: hard=Again, medium=Good, easy=Easy.
function ratingToGrade(rating: ReviewRating): number {
  if (rating === 'easy') return 4;
  if (rating === 'medium') return 3;
  return 1; // Hard means failed unaided recitation in this three-button app.
}

// Initial stability after first review: S0(G) = w[G-1]
function initStability(grade: number): number {
  return Math.max(0.01, FSRS_PARAMS[grade - 1]);
}

// Initial difficulty: D0(G) = w4 - e^(w5*(G-1)) + 1, clamped to [1, 10]
function initDifficulty(grade: number): number {
  const d = FSRS_PARAMS[4] - Math.exp(FSRS_PARAMS[5] * (grade - 1)) + 1;
  return Math.min(10, Math.max(1, d));
}

// Next difficulty with linear damping and mean reversion
function nextDifficulty(d: number, grade: number): number {
  const deltaD = -FSRS_PARAMS[6] * (grade - 3);
  const dampedD = d + (deltaD * (10 - d) / 9);
  const d0Easy = FSRS_PARAMS[4] - Math.exp(FSRS_PARAMS[5] * 3) + 1; // mean reversion target
  const nextD = FSRS_PARAMS[7] * d0Easy + (1 - FSRS_PARAMS[7]) * dampedD;
  return Math.min(10, Math.max(1, nextD));
}

// Retrievability: R(t, S) = (1 + FACTOR * t/S)^DECAY
function retrievability(elapsedDays: number, stability: number): number {
  const t = Math.max(0, elapsedDays);
  const s = Math.max(0.01, stability);
  return Math.pow(1 + FACTOR * t / s, DECAY);
}

// Next interval from stability: I = (S / FACTOR) * (R^(1/DECAY) - 1)
function nextInterval(stability: number): number {
  const interval = (stability / FACTOR) * (Math.pow(DESIRED_RETENTION, 1 / DECAY) - 1);
  return Math.min(MAX_INTERVAL, Math.max(1, Math.round(interval)));
}

// Next stability after successful recall (Hard/Good/Easy)
// S'r = S * (1 + e^w8 * (11-D) * S^-w9 * (e^(w10*(1-R)) - 1) * hardPenalty * easyBonus)
function nextRecallStability(d: number, s: number, r: number, grade: number): number {
  const hardPenalty = grade === 2 ? FSRS_PARAMS[15] : 1;
  const easyBonus = grade === 4 ? FSRS_PARAMS[16] : 1;
  const growth = 1 +
    Math.exp(FSRS_PARAMS[8]) *
    (11 - d) *
    Math.pow(s, -FSRS_PARAMS[9]) *
    (Math.exp((1 - r) * FSRS_PARAMS[10]) - 1) *
    hardPenalty *
    easyBonus;
  return Math.max(0.01, s * growth);
}

// Next stability after lapse (Again)
// S'f = w11 * D^-w12 * ((S+1)^w13 - 1) * e^(w14*(1-R))
function nextForgetStability(d: number, s: number, r: number): number {
  const longTerm = FSRS_PARAMS[11] *
    Math.pow(d, -FSRS_PARAMS[12]) *
    (Math.pow(s + 1, FSRS_PARAMS[13]) - 1) *
    Math.exp((1 - r) * FSRS_PARAMS[14]);
  const shortTermCap = s / Math.exp(FSRS_PARAMS[17] * FSRS_PARAMS[18]);
  return Math.max(0.01, Math.min(longTerm, shortTermCap));
}

// Short-term stability (same-day review)
// S' = S * e^(w17*(G-3+w18)) * S^-w19
function shortTermStability(s: number, grade: number): number {
  const inc = Math.exp(FSRS_PARAMS[17] * (grade - 3 + FSRS_PARAMS[18])) * Math.pow(s, -FSRS_PARAMS[19]);
  // Ensure SInc >= 1 for non-Again ratings
  const clampedInc = grade >= 2 ? Math.max(1, inc) : inc;
  return Math.max(0.01, s * clampedInc);
}

/* ─── Helpers ─── */

/** Calendar days, including across DST. Date-only values are floating local dates. */
export function reviewDay(value: string, zone: string): string {
  const date = DateTime.fromISO(value, { zone });
  if (!date.isValid) throw new RangeError('Invalid review date or timezone');
  return date.toISODate()!;
}

export function elapsedReviewDays(previous: string | undefined, today: string, zone: string): number {
  if (!previous) return 0;
  const last = DateTime.fromISO(previous, { zone }).startOf('day');
  if (!last.isValid) return 0;
  return Math.max(0, Math.round(DateTime.fromISO(today, { zone }).diff(last, 'days').days));
}

/**
 * Check if a specific item is currently in beginner mode.
 * Uses the per-item isBeginner flag, auto-disabled after enough successful reviews.
 */
export function isItemBeginner(item: MemorizationItem): boolean {
  return !!item.isBeginner;
}

/* ─── 1. Adaptive Algorithm (FSRS-6) ─── */
/*
 * FSRS-6 memory formulas with default parameters, wrapped in a daily recitation policy.
 * Tracks per-item stability (S) and difficulty (D) stored on the item.
 * Falls back to deriving S/D from interval/easeFactor for existing items.
 *
 * Beginner mode: caps intervals based on review count so the student
 * gets frequent reinforcement while still making progress.
 */

function getStability(item: MemorizationItem): number {
  // Use stored stability if available, otherwise derive from interval
  if (item.stability && item.stability > 0) return item.stability;
  return Math.max(0.01, item.interval);
}

function getDifficulty(item: MemorizationItem): number {
  // Use stored difficulty if available, otherwise derive from easeFactor
  if (item.difficulty && item.difficulty > 0) return item.difficulty;
  // easeFactor 2.5 → difficulty ~2.25, easeFactor 1.3 → difficulty ~5.45
  return Math.min(10, Math.max(1, 11 - item.easeFactor * 3.5));
}

function adaptiveInterval(
  item: MemorizationItem,
  rating: ReviewRating,
  elapsedDays: number,
): { interval: number; easeFactor: number; stability?: number; difficulty?: number } {
  const grade = ratingToGrade(rating);
  const isFirstReview = item.reviewCount === 0;

  let s: number;
  let d: number;

  if (isFirstReview) {
    // First review: initialize S and D from FSRS default parameters
    s = initStability(grade);
    d = initDifficulty(grade);
  } else {
    // Subsequent reviews: update S and D using FSRS formulas
    const currentS = getStability(item);
    const currentD = getDifficulty(item);
    const r = retrievability(elapsedDays, currentS);

    if (elapsedDays < 1) {
      // Same-day review: use short-term formula
      s = shortTermStability(currentS, grade);
    } else {
      // Long-term review
      if (grade === 1) {
        // Failed unaided recitation.
        s = nextForgetStability(currentD, currentS, r);
      } else {
        // Hard / Good / Easy
        s = nextRecallStability(currentD, currentS, r, grade);
      }
    }

    d = nextDifficulty(currentD, grade);
  }

  // Calculate interval from stability
  const newInterval = nextInterval(s);

  // Update easeFactor for backward compatibility / display
  let newEaseFactor = item.easeFactor;
  if (rating === 'easy') newEaseFactor = Math.min(2.5, item.easeFactor + 0.1);
  else if (rating === 'hard') newEaseFactor = Math.max(1.3, item.easeFactor - 0.15);

  return { interval: newInterval, easeFactor: newEaseFactor, stability: s, difficulty: d };
}

/* ─── 2. Classic Algorithm (SM-2 style) ─── */
/*
 * Uses ease factor (starts at 2.5, floor 1.3).
 * First success: 1 day; second: Easy 3 / Medium 2; later: elapsed-adjusted ease growth.
 * Beginner mode: forces daily review for first few reviews.
 */

function classicInterval(
  item: MemorizationItem,
  rating: ReviewRating,
  elapsedDays: number,
): { interval: number; easeFactor: number; stability?: number; difficulty?: number } {
  // Update ease factor
  let newEaseFactor = item.easeFactor;
  if (rating === 'easy') newEaseFactor = Math.min(2.5, item.easeFactor + 0.1);
  else if (rating === 'hard') newEaseFactor = Math.max(1.3, item.easeFactor - 0.15);

  // SM-2 interval calculation
  let newInterval: number;
  if (rating === 'hard') {
    newInterval = 1;
  } else if (item.reviewCount === 0) {
    newInterval = 1;
  } else if (item.interval === 1) {
    newInterval = rating === 'easy' ? 3 : 2;
  } else {
    const ratingMultiplier = rating === 'easy' ? 1.3 : 1.0;
    newInterval = Math.round(Math.min(item.interval, Math.max(1, elapsedDays)) * newEaseFactor * ratingMultiplier);
  }

  newInterval = Math.max(1, Math.min(newInterval, MAX_INTERVAL));

  return { interval: newInterval, easeFactor: newEaseFactor, stability: undefined, difficulty: undefined };
}

/* ─── 3. Traditional Hifz: app-specific fixed ladder ─── */

const HIFZ_SCHEDULE = [1, 2, 4, 7, 14, 30];

function hifzInterval(
  item: MemorizationItem,
  rating: ReviewRating,
): { interval: number; easeFactor: number; stability?: number; difficulty?: number } {
  const currentTier = Math.max(0, HIFZ_SCHEDULE.findLastIndex(days => days <= item.interval));

  let nextTier: number;
  if (rating === 'easy') {
    nextTier = Math.min(currentTier + 1, HIFZ_SCHEDULE.length - 1);
  } else if (rating === 'medium') {
    nextTier = currentTier;
  } else {
    nextTier = 0;
  }

  let newInterval = HIFZ_SCHEDULE[nextTier];

  if (item.reviewCount === 0) newInterval = 1;
  return { interval: newInterval, easeFactor: item.easeFactor, stability: undefined, difficulty: undefined };
}

/* ─── Main entry point ─── */

export const SCHEDULERS = {
  adaptive: { name: 'Adaptive', metrics: ['stability', 'difficulty'] as const, apply: adaptiveInterval },
  classic: { name: 'Classic', metrics: ['easeFactor'] as const, apply: classicInterval },
  hifz: { name: 'Traditional Hifz', metrics: [] as const, apply: hifzInterval },
};

const finite = (value: number | undefined, fallback: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value!)) : fallback;

/** Safe, lazy normalization: no writes or rescheduling on load. */
export function normalizeSchedulingItem(item: MemorizationItem): MemorizationItem {
  const reviewCount = Math.floor(finite(item.reviewCount, 0, 0, 1_000_000));
  return { ...item,
    interval: Math.round(finite(item.interval, 1, 1, MAX_INTERVAL)),
    easeFactor: finite(item.easeFactor, 2.5, 1.3, 2.5), reviewCount,
    stability: item.stability == null ? undefined : finite(item.stability, 1, 0.01, 36500),
    difficulty: item.difficulty == null ? undefined : finite(item.difficulty, 5, 1, 10),
    beginnerStartedAtReview: Number.isInteger(item.beginnerStartedAtReview) && item.beginnerStartedAtReview! >= 0 && item.beginnerStartedAtReview! <= reviewCount
      ? item.beginnerStartedAtReview : item.isBeginner ? reviewCount : undefined,
  };
}

/** Existing progress offset also tracks the temporary Adaptive graduation bridge.
 * Missing offsets on legacy mature passages deliberately do not opt them into it.
 */
export function adaptiveTransitionProgress(item: MemorizationItem): number | undefined {
  const offset = item.beginnerStartedAtReview;
  return !item.isBeginner && Number.isInteger(offset) && offset! >= 0 && item.reviewCount - offset! >= 5
    ? item.reviewCount - offset! - 5 : undefined;
}

export function schedulingPhase(item: MemorizationItem, algorithm: AlgorithmType): string {
  return item.isBeginner ? 'Beginner' : algorithm === 'adaptive' && adaptiveTransitionProgress(item) !== undefined
    ? 'Transition' : algorithm === 'adaptive' ? 'Adaptive' : 'Normal';
}

export function passageSize(item: MemorizationItem): number {
  return item.ayahEnd - item.ayahStart + 1;
}

// Prefer the least loaded date in the last fifth of a longer gap (at most
// three days earlier). Keep ties as late as possible and never delay a review.
function balanceInterval(item: MemorizationItem, interval: number, today: string, zone: string,
  target: number, items: readonly MemorizationItem[]): number {
  if (interval < 5 || !items.length) return interval;
  const load = new Map<string, number>();
  for (const other of items) {
    if (other.id === item.id) continue;
    const date = other.nextReview?.includes('T')
      ? DateTime.fromISO(other.nextReview, { zone }).toISODate() : other.nextReview;
    if (date) load.set(date, (load.get(date) ?? 0) + passageSize(other));
  }
  const scheduled = (days: number) => load.get(addDaysInUserTimeZone(today, days, zone)) ?? 0;
  let best = interval;
  let lowest = scheduled(interval);
  if (lowest + passageSize(item) <= target) return interval;
  const earliest = interval - Math.min(3, Math.floor(interval / 5));
  for (let days = interval - 1; days >= earliest && lowest > 0; days--) {
    const weight = scheduled(days);
    if (weight + passageSize(item) <= target) return days;
    if (weight < lowest) {
      best = days;
      lowest = weight;
    }
  }
  return best;
}

// Offer a correction for old long gaps. A read never changes saved dates or history.
export function earlierReview(item: MemorizationItem, settings: ReviewSettings, today: string,
  zone = getUserTimeZone()): MemorizationItem | undefined {
  const interval = reviewPace(settings.pace).maxDays;
  if (item.interval <= interval || !item.lastReviewed || !item.reviewCount) return;
  const date = addDaysInUserTimeZone(item.lastReviewed, interval, zone);
  if (!date || item.nextReview <= date || item.nextReview <= today) return;
  return { ...item, interval, nextReview: date < today ? today : date };
}

const LEARNING_GAPS = [1, 1, 2, 3, 5];

/** Canonical scheduler. Supplying reviewDate and zone makes it deterministic and storage-free. */
export function calculateReviewInterval(
  input: MemorizationItem,
  rating: ReviewRating,
  settings: ReviewSettings,
  userTimeZone?: string,
  reviewDate?: string,
  items: readonly MemorizationItem[] = [],
): MemorizationItem {
  const tz = userTimeZone || getUserTimeZone();
  const today = reviewDay(reviewDate ?? getTodayInUserTimeZone(tz), tz);
  if (!['easy', 'medium', 'hard'].includes(rating)) throw new RangeError('Invalid review rating');
  const item = normalizeSchedulingItem(input);
  const lastDay = item.lastReviewed && DateTime.fromISO(item.lastReviewed, { zone: tz }).toISODate();
  if (reviewDate && lastDay && lastDay > today) {
    throw new RangeError('Review date precedes last review');
  }

  // Use the last interval as evidence of elapsed time when the anchor is missing.
  const elapsed = lastDay ? elapsedReviewDays(item.lastReviewed, today, tz) : item.interval;
  const beginner = !!item.isBeginner;
  const algorithm = typeof settings.algorithm === 'string' && Object.hasOwn(SCHEDULERS, settings.algorithm) ? settings.algorithm : 'adaptive';
  const maxDays = reviewPace(settings.pace).maxDays;
  const due = DateTime.fromISO(item.nextReview, { zone: tz }).toISODate();
  const progress = adaptiveTransitionProgress(item);
  const offset = item.beginnerStartedAtReview ?? item.reviewCount;

  const sameDay = !!lastDay && elapsed === 0;
  const early = due !== null && due > today;
  // Once the passage is back on daily revision, retries on that date
  // should not repeatedly compound the same lapse. Still reset learning streaks.
  const alreadyDaily = sameDay && item.interval === 1 && progress === undefined &&
    (!beginner || offset === item.reviewCount);
  // A successful rehearsal before the scheduled test is practice. Keep the
  // original elapsed-time anchor and count the action without advancing phases.
  if (item.reviewCount > 0 && (sameDay || early) && (rating !== 'hard' || alreadyDaily)) {
    const learningLimit = LEARNING_GAPS[Math.max(0, Math.min(4, item.reviewCount - offset - 1))];
    const interval = Math.min(item.interval, maxDays, beginner ? learningLimit : maxDays);
    const anchor = lastDay && lastDay < today ? lastDay : today;
    const limit = addDaysInUserTimeZone(anchor, interval, tz);
    const latest = limit > today ? limit : addDaysInUserTimeZone(today, 1, tz);
    const nextReview = early && due < latest ? due : latest;
    return {
      ...item, interval, nextReview, reviewCount: item.reviewCount + 1,
      beginnerStartedAtReview: beginner || progress !== undefined ? offset + 1 : undefined,
      completedToday: today, individualRatings: undefined,
    };
  }

  const result = SCHEDULERS[algorithm].apply(item, rating, elapsed);
  let interval = Math.min(maxDays, Math.round(finite(result.interval, 1, 1, MAX_INTERVAL)));
  const failed = rating === 'hard';
  const transitioning = algorithm === 'adaptive' && progress !== undefined;
  const learning = beginner || (transitioning && failed);
  const successes = failed ? 0 : item.reviewCount + 1 - offset;
  const stillBeginner = learning && successes < LEARNING_GAPS.length;
  let keepOffset = stillBeginner || (beginner && algorithm === 'adaptive');

  // Policy limits apply to scheduled dates only. Keep the model's memory
  // estimates intact, including when a mature passage needs relearning.
  if (failed) {
    interval = 1;
  } else if (learning) {
    interval = Math.min(interval, LEARNING_GAPS[Math.min(4, successes - 1)]);
  } else if (algorithm === 'adaptive') {
    const easy = rating === 'easy';
    const confident = (item.memorizationAge ?? 0) >= 60;
    const initial = (confident ? 2 : 1) + (easy ? 1 : 0);
    const growth = Math.round(Math.min(item.interval, Math.max(1, elapsed)) * (easy ? 2 : 1.5));
    const limit = item.reviewCount === 0 ? initial : growth;
    if (!easy) interval = Math.min(interval, Math.round(maxDays * 2 / 3));
    keepOffset = transitioning && interval > limit;
    interval = Math.min(interval, limit);
  }
  // Hifz uses the stored gap as its ladder position. A shortened date would
  // otherwise drop a passage down a tier and could block advancement forever.
  if (!learning && algorithm !== 'hifz') {
    interval = balanceInterval(item, interval, today, tz, dailyTarget(settings.dailyAyahs), items);
  }
  return {
    ...item, ...result, interval,
    nextReview: addDaysInUserTimeZone(today, interval, tz),
    stability: result.stability == null ? undefined : finite(result.stability, 1, 0.01, 36500),
    difficulty: result.difficulty == null ? undefined : finite(result.difficulty, 5, 1, 10),
    reviewCount: item.reviewCount + 1, lastReviewed: today, completedToday: today,
    isBeginner: stillBeginner, beginnerStartedAtReview: keepOffset ? (failed ? item.reviewCount + 1 : offset) : undefined,
    individualRatings: undefined,
  };
}

/* ─── Preview intervals (for UI display before rating) ─── */

export function previewIntervals(
  item: MemorizationItem,
  settings: ReviewSettings,
  userTimeZone?: string,
  items: readonly MemorizationItem[] = [],
): { easy: number; medium: number; hard: number } {
  const tz = userTimeZone || getUserTimeZone();

  const today = getTodayInUserTimeZone(tz);
  const days = (rating: ReviewRating) => elapsedReviewDays(today,
    calculateReviewInterval(item, rating, settings, tz, undefined, items).nextReview, tz);
  return { easy: days('easy'), medium: days('medium'), hard: days('hard') };
}

/* ─── Settings storage (localStorage) ─── */

const SETTINGS_KEY = 'mquran_review_settings';
export const REVIEW_SETTINGS_EVENT = 'mquran:review-settings-changed';

export function getReviewSettings(): ReviewSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      algorithm: typeof parsed?.algorithm === 'string' && Object.hasOwn(SCHEDULERS, parsed.algorithm) ? parsed.algorithm : DEFAULT_SETTINGS.algorithm,
      pace: typeof parsed?.pace === 'string' && Object.hasOwn(REVIEW_PACES, parsed.pace) ? parsed.pace : DEFAULT_SETTINGS.pace,
      dailyAyahs: dailyTarget(parsed?.dailyAyahs),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveReviewSettings(settings: ReviewSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(new Event(REVIEW_SETTINGS_EVENT));
  } catch (e) {
    console.error('Failed to save review settings:', e);
  }
}
