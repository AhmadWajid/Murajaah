# Quran review pacing

## Why a passage could disappear for weeks

The previous Adaptive method gave a first Easy rating a modeled stability of 8.2956 days and difficulty of 1. On a second Easy rating eight days later, stability rose to about 65.62. The app rounded that estimate to a **66-day gap**. Familiar and Confident both used the same first-rating initialization. The gradual limits described in [the historical graduation experiment](GRADUATION_TRANSITION.md) applied only to passages leaving New. Even that path eventually allowed gaps of 365 days.

A second problem concerned successful practice before a due date. Some paths moved the date forward from the practice day or treated the practice as a new test of long-term memory. Repeating this could keep a review out of the due queue.

## What the evidence supports

[Rawson and Dunlosky](https://pubmed.ncbi.nlm.nih.gov/21707204/) studied retrieval of concepts. Their students benefited from recalling material successfully within the initial session and then relearning it across separated sessions. [Cepeda and colleagues](https://pubmed.ncbi.nlm.nih.gov/19076480/) found that useful spacing depended on how long learners wanted to retain the material. Neither study establishes an optimum interval or daily ayah count for verbatim recitation.

[FSRS](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm) models memory from elapsed time and ratings. [Anki's scheduling guide](https://docs.ankiweb.net/manual/deck-options) discusses the workload cost of targeting higher recall. Murajaah keeps its FSRS-6 memory calculations and limits the days scheduled from those estimates. The pace settings, multipliers, first gaps and daily goal below are adjustable product choices or heuristics. Measured recall in this app is unknown.

## Rating and practice

Rate a complete recitation from memory. Easy means fluent recall without help. Medium means successful unaided recall with effort. Hard means needing a prompt or forgetting, so it maps to the FSRS lapse grade. Hard always brings the next test back tomorrow. If part of a passage fails, practice that part and try the whole passage again later. The per-ayah path waits for all ratings and uses the weakest.

A passage starts due today. Under Adaptive, these are the gaps in days after successive on-time ratings with Steady pace and no other passages competing for a date.

| Starting familiarity | All Easy | All Medium |
| --- | --- | --- |
| New | 1, 1, 2, 3, 5, 10, 20, 30 | 1, 1, 2, 3, 5, 8, 12, 18, 20 |
| Familiar | 2, 4, 8, 16, 30 | 1, 2, 3, 5, 8, 12, 18, 20 |
| Confident | 3, 6, 12, 24, 30 | 2, 3, 5, 8, 12, 18, 20 |

- New uses five short learning gaps as upper bounds. During learning and the initial Adaptive transition a lapse restarts the five successes. Later lapses preserve the memory estimate after the lapse and rebuild from a one-day gap.
- Adaptive limits Easy growth to twice the previous gap and Medium to 1.5 times, rounded, using the shorter of elapsed and scheduled days. Medium also tops out at roughly two thirds of the selected maximum. The transition ends when the capped proposal fits this growth limit. The growth limit continues for mature passages.
- Successful early practice counts as a rating and preserves the last scheduled test date used for elapsed time. It cannot advance learning or push the due date later. A newly shorter limit can bring an old date forward. Once already back on daily revision with no learning streak to reset, repeated Hard taps that day avoid further compounding the penalty.
- Existing saved dates remain untouched on load. **Upcoming → Bring forward** suggests the last review plus the pace limit, or today if that has passed. Saving accepts the edit. The suggestion is offered one passage at a time.

## Workload

The maximum applies to all three methods. Below are simulated review counts for one New passage rated on time for 365 days including day zero. These are workload estimates under the specified ratings.

| Pace | Maximum gap | All Easy | All Medium |
| --- | ---: | ---: | ---: |
| Steady | 30 days | 18 | 24 |
| Frequent | 14 days | 31 | 45 |
| Intensive | 7 days | 56 | 76 |

The default goal of **30 ayahs** is a starting point. Adjust it to what you can recite carefully. Each completed passage counts once per local day. Separate passages that overlap each other count separately. Ayah count approximates work and does not account for verse length or recitation speed.

For Adaptive and Classic gaps of at least five days outside learning, the scheduler checks the ayahs already booked. If the goal would be exceeded, it checks up to the last fifth of the gap, capped at three days earlier. It picks the latest day that fits or the least loaded candidate, favoring later dates on ties. Eight 15-ayah passages otherwise due in 30 days can spread across days 27–30 in pairs. This leaves short learning gaps and the fixed Hifz ladder intact. Urgent reviews stay visible, even if they exceed the goal. The scheduler never moves another passage to make room.

Run `npm test` for regression checks and use `/review-simulator` to explore individual timelines. The simulator models one passage in isolation. The saved state records the latest test and total ratings, so historical recall rates and precise past daily workloads cannot be inferred from it.
