/**
 * Cloud persistence for the app state: one row per runner in `runner_state`.
 * The device keeps a local copy (works offline); the cloud copy is the backup
 * and wins on a fresh install or when it is newer.
 */
import { clearState, pullState, pushState, type CloudState } from '@/data/cloudSync';
import { ensureUser, supabase } from '@/lib/supabase';

export type SyncStatus = 'off' | 'connecting' | 'saving' | 'saved' | 'limited' | 'error';

export interface CloudRow<T> {
  state: T;
  updatedAt: string;
}

const missingTable = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error &&
  (error.code === 'PGRST205' || error.code === '42P01');

export async function loadCloud<T>(restoreLegacy: (state: CloudState) => T, signedInUserId?: string): Promise<{ userId: string; row: CloudRow<T> | null; status: 'saved' | 'limited' } | null> {
  const userId = signedInUserId ?? await ensureUser();
  if (!supabase || !userId) return null;
  const { data, error } = await supabase.from('runner_state').select('state, updated_at').eq('user_id', userId).maybeSingle();
  if (error && !missingTable(error)) throw error;
  if (data) return { userId, row: { state: data.state as T, updatedAt: data.updated_at as string }, status: 'saved' };
  let older = null;
  try {
    older = await pullState(userId);
  } catch (legacyError) {
    if (error || !missingTable(legacyError)) throw legacyError;
  }
  return {
    userId,
    row: older ? { ...older, state: restoreLegacy(older.state) } : null,
    status: error ? 'limited' : 'saved',
  };
}

export async function saveCloud<T extends CloudState & { onboarded: boolean }>(userId: string, state: T, version: number): Promise<'saved' | 'limited'> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase
    .from('runner_state')
    .upsert({ user_id: userId, state, version }, { onConflict: 'user_id' });
  if (!error) return 'saved';
  if (!missingTable(error)) throw error;
  if (state.onboarded) await pushState(userId, state);
  else await clearState(userId);
  return 'limited';
}
