/** Sounds and vibration for step changes. iPhones can't vibrate from a web app, so sound does the work there. */
let audio: AudioContext | null = null;

/** Browsers only allow sound that was switched on by a tap. */
export function unlockCues() {
  audio ??= new AudioContext();
  audio.resume().catch(() => {});
}

const NOTES = { step: [660, 880], done: [660, 880, 1320] };

export function playCue(kind: keyof typeof NOTES, sound: boolean) {
  navigator.vibrate?.(kind === 'step' ? [180, 80, 180] : [120, 60, 120, 60, 320]);
  if (!sound || !audio) return;
  audio.resume().catch(() => {});
  NOTES[kind].forEach((hz, i) => {
    const at = audio!.currentTime + i * 0.18;
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    osc.connect(gain).connect(audio!.destination);
    osc.start(at);
    osc.stop(at + 0.18);
  });
}

export const HAS_SOUND = true;
