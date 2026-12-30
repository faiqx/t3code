// K3: the sound of a new entry in Klaudia's inbox. Two soft notes made on the spot, so there
// is no sound file to ship; whether it plays is kept in this browser profile's storage.
const STORAGE_KEY = "k3.inboxSound";

export function chimeEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setChimeEnabled(on: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // The choice still holds until the app restarts.
  }
}

let context: AudioContext | undefined;

export function playChime() {
  try {
    context ??= new AudioContext();
    const audio = context;
    void audio.resume();
    // A rising pair, a fifth apart, each fading within a third of a second.
    for (const [index, frequency] of [880, 1318.5].entries()) {
      const start = audio.currentTime + index * 0.14;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.4);
    }
  } catch {
    // No sound device, or the window may not play yet: the count on the bell still shows it.
  }
}
