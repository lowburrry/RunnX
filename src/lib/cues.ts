/** Vibration for step changes. Sound is only on the web for now. */
import { tap } from '@/ui/kit';

export function unlockCues() {}

export function playCue(kind: 'step' | 'done', _sound: boolean) {
  tap('success');
  setTimeout(() => tap(kind === 'step' ? 'medium' : 'success'), 260);
}

export const HAS_SOUND = false;
