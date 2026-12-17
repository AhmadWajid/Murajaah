# Prompt to feed ChatGPT

Copy everything below the line into ChatGPT:

---

I'm building a Quran memorization & revision web app (Next.js + TypeScript). I need you to help me write a detailed, well-structured prompt that I will later feed into "GPT Astra" — an AI coding agent that has direct access to my codebase and can make code changes. So your job is NOT to write code. Your job is to write the best possible instruction prompt for Astra.

## What my app does (high level)

The app helps people memorize and revise the Quran more effectively using spaced repetition. Users add passages (a surah + ayah range) they've memorized, and the app schedules when they should review each passage next. The core goal: help people retain what they've memorized with as little wasted effort as possible.

## How the review system works (overview — don't over-specify, Astra will read the code)

- Each memorized passage is stored as an item with fields like: interval (days until next review), nextReview (date), easeFactor, reviewCount, stability, difficulty, and a per-item "beginner mode" flag.
- When a user reviews a passage, they rate it **Easy / Medium / Hard**. Based on the rating, the app recalculates the interval and the next review date.
- There are **three selectable algorithms** the user can switch between:
  1. **Adaptive (FSRS-6)** — the default. Tracks per-item "stability" (how stable the memory is) and "difficulty" (how hard it is for that user), and predicts the optimal next interval. This is the most sophisticated one.
  2. **Classic (SM-2 style)** — a simpler ease-factor multiplier approach (the algorithm Anki used for years).
  3. **Traditional Hifz** — a fixed schedule (1→2→4→7→14→30→60→90→180 days) based on traditional madrasa methods (7-3-2-1 + Sabak/Sabqi/Dhor).
- There's a **beginner mode** per passage: when a passage is still being learned, intervals are kept short and gradually relax after enough successful reviews (auto-disables after ~5-7 successes).
- Users can also rate **individual ayahs** within a passage separately, and if ratings differ a lot the passage can be split.
- Data is stored client-side (localStorage). Timezone handling matters (uses luxon).
- The key files are: `src/lib/reviewAlgorithms.ts` (the three algorithms + FSRS math), `src/lib/spacedRepetition.ts` (item types + review update logic), `src/lib/storageService.ts` (persistence), and `src/components/EnhancedMemorizationModal.tsx` (the review UI).

## What I want Astra to do

I want the prompt you write for Astra to cover these goals:

1. **Research & audit the current review system.** Astra should read the code carefully, understand how the three algorithms work, and identify flaws, bugs, edge cases, or suboptimal behavior. For example: are intervals behaving sensibly across rating transitions? Is beginner mode logic correct? Are there off-by-one or timezone bugs? Is the FSRS implementation faithful? Does same-day re-review behave correctly? Etc.

2. **Improve the revision system** based on that research — make the scheduling smarter and more reliable, fix any issues found, and generally make the system better at helping users retain memorization with fewer reviews.

3. **Build a testing/simulation interface** that can exercise the review mechanism end-to-end. This is the most important part. I want a reusable tool (a page or component in the app) that:
   - Lets me simulate a user reviewing a passage over time — e.g. "this person started review of passage X, rated Easy/Medium/Hard on these days" — and **visualizes how the intervals, stability, difficulty, ease factor, and next-review dates change step by step**.
   - Shows a timeline/log of the simulated reviews so I can see the scheduling evolve (like a table or chart: review #, date, rating, old interval → new interval, stability, difficulty, etc.).
   - Lets me pick which algorithm to simulate (Adaptive / Classic / Hifz) and compare them side by side.
   - Lets me toggle beginner mode on/off and see the difference.
   - Is **reusable**: if I later tweak the algorithms or add new ones, the same simulation tool should keep working without being rewritten.
   - Ideally can also run automated assertions / sanity checks (e.g. "after 10 Easy ratings, interval should be increasing", "Hard should never increase the interval", "beginner mode should cap intervals", etc.) so I have a regression safety net.

## Constraints for the prompt you write

- Keep it focused and well-organized with clear sections. Astra works best with structured, explicit instructions.
- Tell Astra to **read the actual code first** rather than assuming — don't over-specify the algorithm details in the prompt; let Astra discover them from the files.
- Tell Astra to preserve existing behavior unless it's clearly a bug, and to keep changes compatible with the localStorage data format (don't break existing users' data).
- Tell Astra to follow the existing code style and conventions in the repo.
- Make sure Astra knows the simulation tool should be **self-contained and not interfere with real user data** (use mock/in-memory items, not the real localStorage).
- The prompt should be detailed enough that Astra can work autonomously, but not so verbose that it's overwhelming.

Please write the full Astra prompt now.
