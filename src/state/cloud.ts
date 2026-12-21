/**
 * Cloud persistence for the app state: one row per runner in `runner_state`.
 * The device keeps a local copy (works offline); the cloud copy is the backup
 * and wins on a fresh install or when it is newer.
 */
import { ensureUser, supabase } from '@/lib/supabase';

export type SyncStatus = 'off' | 'connecting' | 'saving' | 'saved' | 'error';

export interface CloudRow<T> {
  state: T;
  updatedAt: string;
}

export async function loadCloud<T>(): Promise<{ userId: string; row: CloudRow<T> | null } | null> {
  const userId = await ensureUser();
  if (!supabase || !userId) return null;
  const { data, error } = await supabase.from('runner_state').select('state, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return { userId, row: data ? { state: data.state as T, updatedAt: data.updated_at as string } : null };
}

export async function saveCloud<T>(userId: string, state: T, version: number): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase
    .from('runner_state')
    .upsert({ user_id: userId, state, version }, { onConflict: 'user_id' })
    .select('updated_at')
    .single();
  if (error) throw error;
  return data.updated_at as string;
}
