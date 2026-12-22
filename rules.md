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
4. Plan building, and then harder workout types, unlock as beginners level up. Experienced runners start with everything unlocked.
5. **Challenges are opt-in**, for anyone who wants to step up their game.

## Habit and rewards

1. Streaks are weekly: hit your week's run target to keep the streak. Taper and recovery weeks never break it.
2. Protectors save a streak, earned by keeping weeks.
3. **Levels are a flex**, based on XP. XP has a weekly cap, so running more than planned earns nothing extra.
4. **No currency for now.**
5. **The companion (mascot) is parked for later.**

## Watches and logging

1. Watch sync works like Runna's: a rolling two weeks of workouts is sent to the watch, resent when the plan changes, and finished runs are pulled back and matched to planned sessions.
2. Supported watches: Garmin, Apple Watch, COROS and Suunto.
3. Logging a run straight from the app (GPS recording, guided step by step) is always available as an alternative.

## Data

1. Runner data is stored in Supabase (project `runnx`, Singapore region): profile, plan, planned runs and finished runs.
2. The device is the source of truth and works offline. Every change is mirrored to Supabase; a fresh install pulls the runner's data back.
3. Runners start signed in anonymously. Email or Apple sign-in can be linked to the same account later.
4. Row-level security: each runner can only read and change their own rows.
5. Schema changes go in `supabase/migrations/`.
6. The current app backs up a full state snapshot when available and restores older backups from the original tables. Until the snapshot migration is applied, the original tables still back up the core plan and runs.

## The codebook

40 rules in seven areas (A to G), stored as data in `src/domain/guardrails.ts`.

| Tier | What it does | Count |
| --- | --- | --- |
| Absolute code | Can't be broken. The app won't save a week that breaks one and offers fixes (shorten, make easy, remove). | 22 |
| Guideline | Shows a warning with the reason. The runner may keep their choice. | 13 |
| Tip | A short lesson at the moment it matters. | 5 |

Evidence labels: Strong (meta-analysis or expert consensus), Moderate (large studies or clear physiology), Limited (small or inconclusive studies), Coaching practice (how proven coaches and top runners train).

**Absolute codes**

- A1 About 80% of weekly running time is easy, never less than 75%
- A2 At most 2 hard sessions a week, long run not counted (3 only for experienced runners in the race-specific phase)
- A3 Never two hard days in a row
- A4 No hard session the day after a long run
- A6 Every quality session has a 10 to 15 min warm-up and a cool-down
- B1 No run more than 10% longer than your longest run in the past 30 days
- B2 Weekly distance rises no more than about 30% over two weeks
- B6 At least one full rest day a week for beginners and improvers
- C1 A block runs base, build, race-specific, taper
- C2 Minimum block length: 6 weeks for 5 km, 8 for 10 km, 10 for a half, 14 for a marathon
- C3 The first 2 weeks of a block build distance: mostly easy, at most 1 hard session
- C5 Workouts become more race-specific as the race nears
- D1 One long run every build week, for goals of 10 km and up
- D4 Half and full marathon builds include at least 3 long runs with goal-pace segments
- E1 Taper: cut volume 40 to 60% over the final 1 to 2 weeks, keep intensity and frequency
- E2 Last hard session 3 to 5 days before the race
- E4 After a race, easy or off (1 to 2 weeks after a marathon, 3 to 7 days after a half, 2 to 3 days after 5 to 10 km)
- F1 Pain that changes how you run means stop and use the injury pause
- F2 Fever or symptoms below the neck: no running
- G1 Consistency first: a weekly run count, any days, any length
- G2 All runs easy until harder training unlocks
- G4 B1, F1 and F2 apply from the first run

**Guidelines:** A7 threshold dose, A8 VO2max dose, B3 lighter week every 3 to 4 weeks, B4 don't raise distance and intensity together, B5 restart at half after 2+ weeks off, C4 base-phase quality limited, C6 peak week just before taper, D2 long run at most about 30% of the week, D3 long runs capped at about 3 hours, D5 two 28 to 35 km long runs for a marathon, E5 at most 2 to 3 marathons a year, F3 strength training 2 to 3 times a week, G3 start small and progress slowly.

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
