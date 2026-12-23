# RunnX rules

The standing instructions and product decisions for RunnX, logged as they are made.
Newest entries go at the bottom of the log. When a decision changes, edit the rule and log the change.

Full spec: [RunnX product spec](https://claude.ai/artifact/Tjuy4tSRLhgZn8vNBSURqr)

## How we work

1. Keep this file up to date. Every new standing instruction or product decision is logged here as it comes in.
2. iOS and Android ship from one codebase: Expo / React Native. A web build is used for clickable previews.
3. The code lives in GitHub under Low's account (`lowburrry/runnx`, private).
4. Training rules come from reliable academic sources and proven coaching practice. Each rule carries an evidence label and a source.

## Look and feel

1. Keep it intuitive.
2. Take deep inspiration from Duolingo (streaks, XP, chunky playful UI, short lessons, celebrations) and Runna (structured workouts, plan views, watch sync), plus other popular apps.
3. Use motion and animation to make the app feel alive: bouncy buttons, flame streaks, rings, confetti, haptics.
4. Text is set in Inter, and corners are slightly sharper than in the first drafts. The logo keeps its own rounded lettering.
5. **Keep the plan uncluttered.** No explanatory subtext under headings, no streak goal line and no time of day on the week view. The time of day is still chosen in onboarding and under run days, because reminders use it.

## Product principles

1. **Teach, don't prescribe.** RunnX does not write training plans. It teaches runners what goes into a good plan and lets them build their own, inside guardrails.
2. **Reward keeping to your plan, not running more.** Rest days and planned easy weeks count. Extra distance or intensity earns nothing.
3. **Ranges, not fixed numbers.** Easy and long runs are given as a range to land in.
4. **Rescheduling is part of accountability.** Moving a run in advance never breaks a streak. Only silent skipping does.
5. **Every rule explains itself.** Absolute codes can't be broken. Guidelines can be overridden. Every flag shows why the rule exists.
6. **Be honest about goals.** If a goal is too big for the time available, say so kindly and offer a safer target.

## Runners and modes

1. Three modes, set in onboarding and switchable at any time: Beginner, Improver, Self-planner.
2. **Absolute beginners get no plan.** They get a weekly run count (any days, any length) and their streak. Consistency is the only goal.
3. For beginners only the safety codes apply: B1, F1 and F2 (G4).
4. Plan building opens at level 3. Harder workout types follow kept weeks (tempo 1, threshold and intervals 2, VO2max and the rest 3), never XP. Experienced runners start with everything open.
5. **Nothing is locked for good.** A runner who proves their speed gets everything at once, and anyone can open a workout type early after reading why it can wait.
6. **Challenges are opt-in** and open to everyone from day one. A full training block only exists when there is a race or time goal behind it.
7. The running algorithm has no name of its own: the app just says **RunnX**. Demo or simulated runs never count. The separate demo version is the only place with made-up runs.
8. **Ideas for the week are optional.** An idea leaves the row once it is added, and comes back if that run is removed. A runner can dismiss an idea for that week only, and bring dismissed ones back. Every new week starts with its own ideas.

## Habit and rewards

1. Streaks are weekly: hit your week's run target to keep the streak. Taper and recovery weeks never break it.
2. Protectors save a streak: every 4 kept weeks earns one, 2 at most in stock.
3. **Levels are a flex**, based on XP. XP has a weekly cap, so running more than planned earns nothing extra. Stopping short of the planned run earns a matching share.
4. **A planned workout is completed on its own day.** Logging later is fine if the run happened on that day. Any other day, the workout can be moved. With two workouts on a day, the runner chooses.
5. **A run outside the plan is its own run.** It shows on its own day, counts for the week and never ticks off a planned workout. It earns half an easy run's base XP, within the weekly cap. In a week with nothing planned, runs earn as usual.
6. A planned race or time trial run on its day earns its own XP on top of the weekly cap, and adds no room for other runs.
7. **Hard days need an easy day between them.** After any hard run, planned or not, RunnX strongly discourages a hard workout the next day: at completion, on Today and before starting. The runner can move it, make it easy or do it anyway. The second hard day is saved and counts, but earns no XP, whichever order the two are logged in. A planned race or time trial keeps its XP, and beginners on a weekly run count are exempt.
8. Runs outside the plan are asked what kind they were. Hard means hills, tempo, threshold, intervals, VO2max, race pace or a race. When the runner isn't sure, a rating of Hard or All out counts as hard.
9. **No currency for now.**
10. **The companion (mascot) is parked for later.**

## Watches and logging

1. The watch sync design is a rolling workout window, updated when the plan changes, with finished runs matched to planned sessions. The tester has no watch connection and must never mark a workout as sent.
2. Garmin, Apple Watch, COROS and Suunto are under consideration. Onboarding records a preference, not a connection.
3. The tester can log a run manually or record it with the phone. The web recorder needs the app open; locked-screen GPS is native work tracked in LOW-2.

## Data

1. Runner data is stored in Supabase (project `runnx`, Singapore region): profile, plan, planned runs and finished runs.
2. The device is the source of truth and works offline. Every change is mirrored to Supabase; a fresh install pulls the runner's data back.
3. Runners start signed in anonymously. Email or Apple sign-in can be linked to the same account later.
4. Row-level security: each runner can only read and change their own rows.
5. Schema changes go in `supabase/migrations/`.
6. The current app backs up a full state snapshot when available and restores older backups from the original tables. Until the snapshot migration is applied, the original tables still back up the core plan and runs.

## Demo version

1. The demo is a separate build: `npm run build:demo` (output in `demo-build/dist`). It sets `EXPO_PUBLIC_DEMO=1`. Every other build has demo mode off and none of the sample data in it.
2. It opens as Alex, a made-up runner with 12 weeks of running, a half marathon block, friends and a league. Dates follow today, and Alex starts fresh each new day.
3. Social, account and backup run against a stand-in inside the browser (`src/demo`). The demo never contacts Supabase, reads contacts, or sends an email or notification, and its screens say so.
4. The strip at the top marks every screen as the demo. Tapping it resets the demo or starts a new runner from the welcome questions.
5. Demo data has its own storage keys (`runnx-demo/`), apart from a real runner's data.
6. The sample is built with the app's own rules. Change the story in `src/demo/sample.ts` and the people in `src/demo/people.ts`.

## The codebook

45 rules in seven areas (A to G), stored as data in `src/domain/guardrails.ts`.

| Tier | What it does | Count |
| --- | --- | --- |
| Absolute code | Can't be broken. The app won't save a week that breaks one and offers fixes (shorten, make easy, remove). | 23 |
| Guideline | Shows a warning with the reason. The runner may keep their choice. | 17 |
| Tip | A short lesson at the moment it matters. | 5 |

Evidence labels: Strong (meta-analysis or expert consensus), Moderate (large studies or clear physiology), Limited (small or inconclusive studies), Coaching practice (how proven coaches and top runners train).

**Absolute codes**

- A1 About 80% of weekly running time is easy, never less than 75%
- A2 At most 2 hard sessions a week, long run not counted (3 only for experienced runners in the race-specific phase)
- A3 Never two hard days in a row
- A4 No hard session the day after a long run
- A6 Every quality session has a 10 to 15 min warm-up and a cool-down
- B1 No run more than 10% longer than your longest run in the past 30 days
- B2 Weekly distance stays within about 30% of what the runner usually covers (3 km of room for very small weeks)
- B6 At least one full rest day a week for beginners and improvers
- C1 A block runs base, build, race-specific, taper
- C2 Minimum block length: 6 weeks for 5 km, 8 for 10 km, 10 for a half, 14 for a marathon
- C3 The first 2 weeks of a block build distance: mostly easy, at most 1 hard session
- C5 Workouts become more race-specific as the race nears
- D1 One long run every build week, for goals of 10 km and up
- D4 Half and full marathon builds include at least 3 long runs with goal-pace segments
- D7 One long run a week, no more
- E1 Taper: cut volume 40 to 60% over the final 1 to 2 weeks, keep intensity and frequency
- E2 Last hard session 3 to 5 days before the race
- E4 After a race, easy or off (1 to 2 weeks after a marathon, 3 to 7 days after a half, 2 to 3 days after 5 to 10 km)
- F1 Pain that changes how you run means stop and use the injury pause
- F2 Fever or symptoms below the neck: no running
- G1 Consistency first: a weekly run count, any days, any length
- G4 B1, F1 and F2 apply from the first run
- G5 Run/walk is for absolute beginners only

**Guidelines:** A7 threshold dose, A8 VO2max dose, B3 lighter week (20 to 40% less) every 3 to 4 weeks, B4 don't raise distance and intensity together, B5 restart at half after 2+ weeks off, B7 hold weekly distance or add up to about 10%, C4 base-phase quality limited, C6 peak week just before taper, D2 long run at most about 35% of the week (40% on 3 runs or fewer, 45 to 50% before a half or marathon), D3 long runs capped at about 3 hours, D5 two 28 to 35 km long runs for a marathon, D8 long run about 1.5 to 2 times an easy run, E5 at most 2 to 3 marathons a year, F3 strength training 2 to 3 times a week, G2 start easy and add harder kinds one at a time, G3 start small and progress slowly, G6 one hard session a week in the first 12 weeks.

**Weekly distance.** Each week gets a suggested range (`src/domain/mileage.ts`), shown while planning and on Progress.

1. "Usual" is the biggest of the last 4 weeks, unless it stands out from the rest. Before there are runs, the sign-up distance is used.
2. A normal week is about 15% under to 10% over usual. Lighter weeks are 60 to 80% of it. Taper weeks step down from the biggest week. After 2+ weeks off, the range restarts at half.
3. The range is advice (B3, B5, B7). Only the wide limits block a week (B2, and E1 in a taper).
4. The evidence for weekly growth limits is thin, and the rules say so. The best-supported limit is on a single run (B1).
5. Absolute beginners who train by time get a run count, with no distance target.

**Tips:** A5 easy runs stay conversational, D6 fuel long runs over 90 min, E3 nothing new in race week, F4 aim for 8 hours of sleep, F5 eat enough to fuel your training.

## Decision log

| Date | Decision |
| --- | --- |
| 2026-12-21 | Build the app skeleton: visual, animated, intuitive, inspired by Duolingo and Runna. |
| 2026-12-21 | Watch sync follows Runna's approach, with direct logging from the app as an alternative. |
| 2026-12-21 | No currency for now. The companion is parked for later. Levels are a flex, based on XP with a weekly cap. |
| 2026-12-21 | The app no longer builds or proposes plans. It teaches runners to build their own, inside guardrails based on reliable research. |
| 2026-12-21 | Absolute beginners get a weekly run count only: consistent running, any days, any length. |
| 2026-12-21 | Challenges are opt-in, for runners who want to step up. |
| 2026-12-21 | The rules grew to a 40-rule codebook. Absolute codes can't be broken. |
| 2026-12-21 | The codebook is wired into the app as data. |
| 2026-12-21 | Code goes to GitHub under Low's account. |
| 2026-12-21 | Keep this rules.md updated with standing instructions and decisions as we go. |
| 2026-12-21 | Store app data in Supabase, local-first with cloud backup and anonymous sign-in. |
| 2026-12-22 | Third draft: CompassX is the algorithm's name, no demo runs, faster unlocks, and advice instead of locks. |
| 2026-12-22 | One hard session a week in the first 12 weeks of running is strong advice with reasons, not a hard rule. |
| 2026-12-22 | Training blocks belong to a race or time goal, with workouts suggested for each phase. |
| 2026-12-22 | Leagues can demote as well as promote, open after 3 finished runs, and use RunnX's own names and look. |
| 2026-12-22 | Profiles use real photos. Runners choose what others can see. Phone contacts are optional. |
| 2026-12-22 | Reminders start in the web app. Native widgets wait for the public launch (list in issue LOW-2). |
| 2026-12-23 | Fourth draft: CompassX is dropped as a name and becomes plain RunnX. |
| 2026-12-23 | Less text on the plan: intro, streak goal, guardrail footnote, ideas subtext and time of day are gone. |
| 2026-12-23 | Added ideas leave the row, and ideas can be dismissed for the week they were suggested in. |
| 2026-12-23 | Fourth draft: testers found the look slightly childish, but after a team review the original design and colours stay. Only the font (Inter) and slightly sharper corners change. |
| 2026-12-23 | A separate demo version opens every feature, including social, with made-up people and runs. The normal app still starts empty. |
| 2026-12-23 | Workouts are only completed on the day they are planned. Other runs are saved as extra runs with their own kind and earn half an easy run's XP. Runs already matched to another day stay as they are. |
| 2026-12-23 | A hard run the day after a hard run earns no XP, and RunnX asks runners to move or ease a hard workout planned right after one. |
| 2026-12-23 | When a week has no day left to move a workout to, the move sheet also offers next week. |
| 2026-12-23 | Weekly distance matters in almost every plan, so each week has a range that suits the runner, and growth stays steady. |
| 2026-12-23 | Longest run is no longer a trend; it stays under personal bests. Weekly distance is the main trend, next to easy pace, training load, easy running and consistency. |
