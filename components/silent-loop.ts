// A near-silent sound to loop beside the bards' songs on Android (#550): Chrome
// there ends the page's media session when a song ends, and with the screen
// locked Android won't let it start again, so it mutes the next song. Looped
// under the songs, this keeps media playing through each change of song.

/** Seconds: past the 5 s Chrome takes for a short sound effect, which holds no session. */
const SECONDS = 10;
const RATE = 8000;
/** A constant -66 dBFS offset: still media to the browser, unheard, no hiss nor tone. */
const LEVEL = 16;

/** The sound as a WAV file (mono, 16 bits). */
export function silentLoop(): Blob {
  const samples = SECONDS * RATE;
  const view = new DataView(new ArrayBuffer(44 + samples * 2));
  const text = (at: number, value: string) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++) view.setInt16(44 + i * 2, LEVEL, true);
  return new Blob([view.buffer], { type: "audio/wav" });
}

/** Whether the page runs on Android, where the loop is needed (iOS may pause one sound for another). */
export function needsSilentLoop() {
  return /Android/i.test(navigator.userAgent);
}
