# RunnX cloud setup

The offline tester does not need Supabase. Do not add credentials to that export. Use a separate Supabase staging project and a separate preview URL for these steps. Nothing below is a production rollout.

## 1. Backups and accounts

1. Link the Supabase CLI to the **staging** project. Compare `supabase migration list` with the files in `supabase/migrations/` before running `supabase db push`. If a project already has tables without matching migration history, reconcile the history first; do not reset the database.
2. In Authentication, enable anonymous sign-ins and email sign-in. Set the staging Site URL and allow the staging redirect URL. Sign up, confirm the email, sign out, and sign back in. Starting with an anonymous profile, also verify that linking an email keeps that runner's data.
3. For the connected staging web build, set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the legacy `EXPO_PUBLIC_SUPABASE_KEY`). Use only the publishable or legacy anon key in the client. Set `EXPO_PUBLIC_WEB_URL` to the HTTPS site for invitation links built by native clients.
4. On two browser profiles, verify that runs, plan, schedules, injury pause and quest progress restore correctly to the same account. Verify a second account cannot read the first account's private data. Treat the “Limited” backup state as a migration problem to resolve before inviting connected testers.

## 2. Social and league

The social migration adds the league schedule and the private `photos` bucket. Test with at least two disposable accounts: requests in both directions, mutual streaks, blocking/reporting, photo access, private profile fields, league opt-in and weekly results. Confirm the database job is active. Verify account deletion removes remote data and clears the device. Do not invite public users until the age and privacy rules are agreed and someone is responsible for reviewing reports.

## 3. PWA reminders

Follow the [sender setup](functions/send-reminders/README.md) for VAPID, the Edge Function, Vault and the five-minute schedule. The VAPID public key goes in the connected build; private keys stay on the server. On Android and an installed iPhone PWA, verify opt-in and denial, an actual test push, notification taps, run-day delivery, quiet hours and opt-out. Test one scheduled occurrence with a disposable account before enabling the schedule for a tester group.

## 4. Release check

Keep the connected build separate from the offline tester. Verify HTTPS, account confirmation and restore, the PWA install flow, and that no service credentials are included in the web output. Keep watch connections and Strava off until integrations are available. Production config, deployment and inviting testers are separate steps after staging passes.
