# 27: Averages

**What to build:** A user sees their average calories and macros next to their goals.

**Blocked by:** 11 Log a food, 26 Weight trend

**Status:** done

- [x] Progress shows average calories and macros for the selected period, next to the goals
- [x] A bar chart shows calories per day with a goal line, and weekly averages for 3 months
- [x] Days without entries are gaps and don't count towards averages
- [x] Today isn't counted, and the page says so
- [x] The page says how many days the average is based on
- [x] There are no scores or comments on the result

## Comments

Checked by hand on 2026-12-29, locally with the fake Google in desktop Chrome at 360 px:

- Each period with 3 months of entries, with gaps, a day with 0 kcal and goals that changed, in light and dark. Also without entries and without goals.
- The day totals are the same as on Today.
- Another period while the averages load, a failed load with Try again, and a stopped database.
- Time zones from UTC+14 to UTC-11.
- There are no scores or comments: the texts only name the days and goals, and the bars look the same above the goal.
- 91 days with 12 entries each, among 87,600 entries, take less than 1 ms in the database and use the index.
- No real phone or screen reader was used.

Decisions:

- The averages cover the days of the period before today: 6, 29 or 90. The chart also has today, as an outlined bar that is "not counted". The weekly chart ends yesterday. Entries of later days never count.
- A day counts when it has at least one entry, also with 0 kcal. Very low bars have a flat mark, so that they don't look like gaps. The page doesn't guess whether a day is complete.
- The database keeps every change of the goals, so each day has the goals that applied then. The goal next to the averages is the average of the goals on the same days. The page says when the goals changed, and on how many days there were none yet. Goals from today don't show up as earlier ones.
- The goal line changes on the day on which the goals did. It starts with the first goals. In the table, the goal of a week is an average like its calories.
- Weeks are from Monday to Sunday, as on Today. The first and the last one have only their days in the period, and a narrower bar. A week's average is over its days with entries, and the average of the period is over days, not weeks.
- Calories and macros are always known: neither a food nor an entry can lack them. Only the optional nutrients can, and they have no averages.
- A day is totalled as on Today: each entry is rounded as it is shown, then added up. The average is rounded in the same way.
- One request has the 91 days for all periods, so another period needs no request and can't show the wrong data. It loads again after midnight.
- The averages and the weights load and fail apart from each other.

For later tickets:

- `GET /api/day-totals?from=&to=` has the total and the goals of each day, for at most 91 days.
- Tickets 28 and 30: new goals only need a row in `goals`. The averages then use them from that day.
- Ticket 31: `progress.averages` has new texts. Dates come from `DayNames`, and numbers from `toLocaleString()`.
- Ticket 34: nothing new is stored.
- `chart.css` in `app/src/app/progress` has the styles that both charts share.
- The first load is 430 kB.
