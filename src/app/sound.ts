const KEY = "spof-sound";

export const soundOn = () => localStorage.getItem(KEY) === "on";
export const setSound = (on: boolean) => localStorage.setItem(KEY, on ? "on" : "off");

/** One short pager tone. Does nothing if the browser doesn't allow sound yet. */
export function page() {
  const audio = new AudioContext();
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = 880;
  volume.gain.setValueAtTime(0.15, audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.35);
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.35);
  tone.onended = () => void audio.close();
}
