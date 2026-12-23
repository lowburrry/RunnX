/**
 * Web push: this browser's subscription, and what the server knows about it.
 * Setup of the server side: supabase/functions/send-reminders/README.md.
 */
import type { ReminderSettings } from '@/domain/reminders';
import { supabase } from '@/lib/supabase';

import type { PushServer, PushSupport } from './push';

const VAPID_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;
/** The sender runs every five minutes; after this long without a run it counts as off. */
const SENDER_ALIVE_MS = 30 * 60_000;
const WORKER_TIMEOUT_MS = 10_000;

export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
export const isIPhone = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** iPhone browsers only allow notifications in the home-screen app, which keeps its own storage. */
export const onIPhoneTab = () => isIPhone() && !isInstalled();

export function pushSupport(): PushSupport {
  if (onIPhoneTab()) return 'needs-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return VAPID_KEY && supabase ? 'ready' : 'not-connected';
}

export const pushAllowed = () => 'Notification' in window && Notification.permission === 'granted';

/** Call straight from a tap: iPhones ignore the request otherwise. */
export const askPermission = () => Notification.requestPermission();

function withTimeout<T>(work: Promise<T>): Promise<T> {
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Service worker timed out')), WORKER_TIMEOUT_MS))]);
}

const reaches = (worker: ServiceWorker, state: ServiceWorkerState) =>
  new Promise<void>((resolve) => {
    const check = () => {
      if (worker.state !== state && worker.state !== 'activated') return;
      worker.removeEventListener('statechange', check);
      resolve();
    };
    worker.addEventListener('statechange', check);
    check();
  });

/** The service worker, moved on to its newest version: older ones can't show a push. */
async function newestWorker(): Promise<ServiceWorkerRegistration> {
  const registration = await withTimeout(navigator.serviceWorker.ready);
  await registration.update();
  const next = registration.installing ?? registration.waiting;
  if (next) {
    await withTimeout(reaches(next, 'installed'));
    next.postMessage('activate');
    await withTimeout(reaches(next, 'activated'));
  }
  return registration;
}

function keyBytes(key: string) {
  const text = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker?.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

async function subscribe(): Promise<PushSubscription> {
  const registration = await newestWorker();
  const key = keyBytes(VAPID_KEY!);
  const old = await registration.pushManager.getSubscription();
  if (old) {
    const oldKey = new Uint8Array(old.options.applicationServerKey ?? new ArrayBuffer(0));
    if (oldKey.length === key.length && oldKey.every((b, i) => b === key[i])) return old;
    await old.unsubscribe();
  }
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

async function userId(): Promise<string> {
  const { data } = await supabase!.auth.getSession();
  if (!data.session) throw new Error('Not signed in yet');
  return data.session.user.id;
}

const isMissing = (code: string) => ['PGRST205', '42P01'].includes(code);

export async function checkServer(): Promise<PushServer> {
  const user = await userId();
  const [sender, mine] = await Promise.all([
    supabase!.from('reminder_sender').select('last_run_at').maybeSingle(),
    supabase!.from('reminder_settings').select('run_day, streak, quiet_until').eq('user_id', user).maybeSingle(),
  ]);
  const error = sender.error ?? mine.error;
  if (error && isMissing(error.code)) return { connected: false, settings: null };
  if (error) throw error;
  return {
    connected: !!sender.data && Date.now() - Date.parse(sender.data.last_run_at) < SENDER_ALIVE_MS,
    settings: mine.data && { runDay: mine.data.run_day, streak: mine.data.streak, quietUntil: mine.data.quiet_until },
  };
}

/** Saves this device, the runner's choices, their time zone and that they were here. */
export async function connectDevice(settings: ReminderSettings) {
  const user = await userId();
  const { endpoint, keys } = (await subscribe()).toJSON();
  const device = await supabase!.rpc('save_push_device', { device_endpoint: endpoint, device_p256dh: keys?.p256dh, device_auth: keys?.auth });
  if (device.error) throw device.error;
  const { error } = await supabase!.from('reminder_settings').upsert({
    user_id: user,
    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    run_day: settings.runDay,
    streak: settings.streak,
    quiet_until: settings.quietUntil,
    last_seen_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** Ending the subscription is enough on its own: the sender drops addresses that no longer work. */
export async function disconnectDevice() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await supabase?.from('push_devices').delete().eq('endpoint', subscription.endpoint);
  await subscription.unsubscribe();
}

/** A real push, all the way through the server. True when the push service accepted it. */
export async function sendTestPush(): Promise<boolean> {
  const subscription = await currentSubscription();
  if (!supabase || !subscription) return false;
  const { data, error } = await supabase.functions.invoke('send-reminders', { body: { endpoint: subscription.endpoint } });
  return !error && data?.sent === true;
}
