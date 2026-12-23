/**
 * Supabase client. Each device signs in anonymously, so a runner's data is saved
 * to the cloud from the first launch without an account screen. Row-level security
 * keeps every runner's row private. A real sign-in can later be linked to the same user.
 */
import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** Null when the env vars are missing: the app then keeps working offline only. The demo build has a local stand-in. */
export const supabase =
  process.env.EXPO_PUBLIC_DEMO === '1'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('@/demo/client') as typeof import('@/demo/client')).demoClient
    : url && key
      ? createClient(url, key, {
          auth: {
            storage: AsyncStorage,
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: false,
          },
        })
      : null;

// Refresh the session token only while the app is in the foreground (native only).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** The signed-in account's email, or null for an anonymous (device-only) runner. */
export async function accountEmail(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  return user && !user.is_anonymous ? user.email ?? null : null;
}

/**
 * Creates an account. An anonymous runner keeps their user id and data: the
 * email and password are attached to the existing user.
 */
export async function createAccount(email: string, password: string): Promise<{ needsConfirm: boolean }> {
  if (!supabase) throw new Error('Accounts need an internet connection.');
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.is_anonymous) {
    const { error } = await supabase.auth.updateUser({ email, password });
    if (error) throw error;
    return { needsConfirm: true };
  }
  const { data: signed, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return { needsConfirm: !signed.session };
}

/** Signs in to an existing account. Its saved data replaces what's on this device. */
export async function signIn(email: string, password: string): Promise<string> {
  if (!supabase) throw new Error('Accounts need an internet connection.');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user.id;
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

/** Returns the signed-in user's id, signing in anonymously on first launch. */
export async function ensureUser(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: signed, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return signed.user?.id ?? null;
}
