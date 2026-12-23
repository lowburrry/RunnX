# send-reminders

Sends RunnX's reminders as web push. Every five minutes it looks for runners whose nudge is due, decides with `../_shared/reminders.ts`, and sends at most one a day.

Nothing here is live until these steps are done. Until then the app says reminders aren't connected.

## 1. Make the VAPID keys (once)

They prove to Apple, Google and Mozilla that a push comes from RunnX. Changing them later signs every device out of reminders.

```bash
npx web-push generate-vapid-keys
```

| Key | Where it goes |
| --- | --- |
| Public | `EXPO_PUBLIC_VAPID_PUBLIC_KEY` where the web app is built, and `VAPID_PUBLIC_KEY` below |
| Private | `VAPID_PRIVATE_KEY` below, and nowhere else. Never in the repo or an `EXPO_PUBLIC_` variable |

## 2. Database, secrets, function

```bash
supabase db push
supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
supabase functions deploy send-reminders --no-verify-jwt
```

`VAPID_SUBJECT` is a contact address for the push services. `--no-verify-jwt` is needed because the schedule calls with a secret key; the function checks every caller itself. Supabase supplies the project URL and keys to the function.

## 3. The schedule

In the Supabase SQL editor, turn on the `pg_cron` and `pg_net` extensions, then run this with the project's own values. The secret key is the one named `default` under Settings, API keys.

```sql
select vault.create_secret('https://PROJECT.supabase.co', 'project_url');
select vault.create_secret('SECRET_KEY', 'secret_key');

select cron.schedule('send-reminders', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'secret_key')
    ),
    body := '{}'::jsonb
  );
$$);
```

## 4. Check it

Rebuild and deploy the web app, open it, turn on nudges in Settings and tap **Send a test nudge**. That one goes through this function to the phone. `select * from reminder_sender` shows when the schedule last ran; the app treats reminders as disconnected after 30 minutes without a run.
