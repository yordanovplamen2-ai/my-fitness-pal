# 26: Weight trend

**What to build:** A user logs their weight when they like and sees where it is heading.

**Blocked by:** 09 Today page

**Status:** done

- [x] Progress shows the weight trend as a line, with logged values as faint dots
- [x] Today's weight can be logged in kg, and logging again replaces it
- [x] The chart covers a week, a month or 3 months
- [x] Gaps between weights are fine, and nothing reminds the user to log
- [x] An optional target weight can be set, without a deadline
- [x] The change over the period is shown without praise or warning
- [x] The chart has a text alternative
- [x] Weights are visible only to their owner

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- Each period with no weight, one weight and many weights, and a target weight in and outside the chart, in light and dark.
- With the keyboard: the period, the table, the fields, and saving with Enter. The focus stays on the page when a button is gone.
- With the database stopped, saving, removing and the target weight say that it did not work and keep what was entered. They work once it is back.
- An answer that was lost after the weight was stored: the page shows what is stored and says that it was saved.
- A weight that was changed on another device is not removed, and Undo does not replace it.
- Time zones from UTC+14 to UTC-11.
- Nothing reminds the user to log: there is no code for it, and a period without weights only says so.
- The API tests of the previous version pass on the new tables, apart from the one that lists the columns of `users`.
- No real phone or screen reader was used.

Decisions:

- The trend is a moving average that knows the days between weights. After 7 days a weight counts for half as much. So a weight a day later moves the trend by about a tenth of the difference, and one after a long gap almost completely. A later weight never changes earlier days. It is `calculateTrend` in `shared/src/weight.ts`.
- One weight is a point without a change. Two weights are a line. Gaps are crossed by a straight line, and the line ends at the last weight. Without weights in the period there is no chart.
- Weights before the period count. The line then starts with the period, unless the last weight before it is more than 90 days older.
- The change is the difference between the trend at the start and the end of the line, as they are shown, in words and without a colour.
- A week is 7 days, a month 30 and 3 months 91, with today as the last one. Month is chosen at first, and the choice is not kept.
- A weight can be entered for today and for the days that the chart can show, so 3 months back, to fill in or correct one. It can be removed, with Undo until the next saved change or until the page is left.
- The day is the user's date at the moment of saving. After flying west, a weight of the later day stays and is shown.
- A weight is from 20 to 500 kg with at most one decimal, with a comma or a point. More decimals are refused and not rounded.
- Logging again replaces the weight, also one from another device that is not shown yet.
- Weights and the target weight never change the goals. The goals don't store a weight so far.
- The axis covers at least 4 kg and does not start at 0. The target weight is a dashed line when the axis then covers at most 10 kg. Otherwise a text says that it is outside the chart.
- The chart is plain SVG without a library. "Show as a table" has its values.

For later tickets:

- Ticket 27: `period` in `app/src/app/progress/progress.ts` is the chosen period, and `PERIODS` has its days, which include today. Add the averages below the weight cards.
- Tickets 28 and 30: `calculateTrend` gives the trend, and needs the weights since `firstTrendDay`. Keep the weight that the goals were calculated with next to the goals, because weights can be changed and removed.
- Ticket 31: `progress` has new texts. `DayNames.short` writes dates such as "28 Dec". A stored weight is shown in the fields with a point.
- Ticket 34: the export has to include `weights` and `target_weight` in `users`.
- Weights are only in the bodies of requests, never in addresses, because these can end up in logs.
- `signalPerUser` in `app/src/app/core` is a signal that starts again when another user signs in.
- The first load is 430 kB.
