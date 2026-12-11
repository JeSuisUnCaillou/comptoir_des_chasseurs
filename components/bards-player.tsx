"use client";

import { Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type PlayerSong = { id: number; title: string; artist: string; src: string | null };

/** 3:07 for 187 seconds. */
function clock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * The bards' album: the list of songs, and a bar at the bottom of the screen
 * that plays them one after another, screen off or in another tab, and from
 * the phone's lock screen (Media Session).
 */
export function BardsPlayer({ songs }: { songs: PlayerSong[] }) {
  const audio = useRef<HTMLAudioElement>(null);
  const playable = useMemo(() => songs.filter((song) => song.src), [songs]);
  // The songs played, in order: « Précédente » goes back along it when shuffling,
  // and a shuffle without repeat ends once every song had its turn.
  const history = useRef<number[]>([]);
  // Songs that failed one after the other: past the whole album, the player gives up.
  const failures = useRef(0);
  const [currentId, setCurrentId] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [repeat, setRepeat] = useState(true);
  const [shuffle, setShuffle] = useState(false);
  const current = playable.find((song) => song.id === currentId) ?? null;

  const play = useCallback((song: PlayerSong, remember = true) => {
    const element = audio.current;
    if (!element || !song.src) return;
    if (remember && history.current.at(-1) !== song.id) history.current.push(song.id);
    setCurrentId(song.id);
    if (element.getAttribute("src") !== song.src) {
      element.src = song.src;
      setTime(0);
      setDuration(0);
    }
    // A failed load fires the element's error event, which moves on; a refused play (no tap yet) just stops.
    element.play().catch(() => setPlaying(false));
  }, []);

  /**
   * The song after (or before) the current one: from the top again when
   * repeating, else none past the end. Shuffling, the next is drawn among
   * those not played yet (all of them again when repeating), and the one
   * before is the one played before.
   */
  const neighbour = useCallback(
    (step: 1 | -1): { song: PlayerSong; back?: boolean } | null => {
      if (playable.length === 0) return null;
      if (shuffle) {
        if (step === -1) {
          const previous = history.current.at(-2);
          const song = playable.find((candidate) => candidate.id === previous);
          return song ? { song, back: true } : null;
        }
        const played = new Set(history.current);
        let left = playable.filter((song) => !played.has(song.id));
        if (left.length === 0) {
          if (!repeat) return null;
          history.current = currentId === null ? [] : [currentId];
          left = playable.filter((song) => song.id !== currentId);
          if (left.length === 0) left = playable;
        }
        return { song: left[Math.floor(Math.random() * left.length)] };
      }
      const index = playable.findIndex((song) => song.id === currentId);
      // Nothing chosen yet: the first song, or the last one going back.
      if (index === -1) return { song: step === 1 ? playable[0] : playable[playable.length - 1] };
      const next = index + step;
      if (next >= 0 && next < playable.length) return { song: playable[next] };
      if (!repeat) return null;
      return { song: playable[(next + playable.length) % playable.length] };
    },
    [playable, currentId, shuffle, repeat],
  );

  const skip = useCallback(
    (step: 1 | -1) => {
      const element = audio.current;
      // Back to the start of the song when it has been playing a while, like any player.
      if (step === -1 && element && element.currentTime > 3) {
        element.currentTime = 0;
        return;
      }
      const found = neighbour(step);
      if (!found) return;
      if (found.back) history.current.pop();
      play(found.song, !found.back);
    },
    [neighbour, play],
  );

  function toggle() {
    const element = audio.current;
    if (!element) return;
    if (!current) {
      const first = neighbour(1);
      if (first) play(first.song);
    } else if (element.paused) {
      element.play().catch(() => setPlaying(false));
    } else {
      element.pause();
    }
  }

  useEffect(() => {
    if (audio.current) {
      audio.current.volume = volume;
      audio.current.muted = muted;
    }
  }, [volume, muted]);

  // The phone's lock screen and the headphones' buttons: what plays, set once per song…
  useEffect(() => {
    if (!("mediaSession" in navigator) || !current) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artist,
      album: "Les bardes de Libre-Ciel",
    });
  }, [current]);

  // …and the buttons, set once, reaching the latest skip through a ref.
  const latestSkip = useRef(skip);
  useEffect(() => {
    latestSkip.current = skip;
  }, [skip]);
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => audio.current?.play()],
      ["pause", () => audio.current?.pause()],
      ["previoustrack", () => latestSkip.current(-1)],
      ["nexttrack", () => latestSkip.current(1)],
      [
        "seekto",
        (details) => {
          if (audio.current && details.seekTime !== undefined) audio.current.currentTime = details.seekTime;
        },
      ],
    ];
    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {}
    }
  }, []);

  /** At the end of a song, or when it can't be played (the network dropped, the file is gone): the next one. */
  function goOn(failed: boolean) {
    failures.current = failed ? failures.current + 1 : 0;
    if (failures.current > playable.length) return;
    const next = neighbour(1);
    if (next) play(next.song);
  }

  return (
    <>
      {songs.length === 0 ? (
        <p className="muted bardes-empty">Aucune musique pour l&apos;instant.</p>
      ) : (
        <ul className="bardes-songs" aria-label="Musiques">
          {songs.map((song) => (
            <li key={song.id}>
              <button
                type="button"
                className="bardes-song"
                aria-current={song.id === currentId ? "true" : undefined}
                disabled={!song.src}
                onClick={() => play(song)}
              >
                <span>{song.title}</span>
                <span className="bardes-song-artist">{song.artist}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <section className="bardes-bar" aria-label="Lecteur">
        <audio
          ref={audio}
          preload="none"
          data-testid="bardes-audio"
          onPlay={() => setPlaying(true)}
          onPlaying={() => {
            failures.current = 0;
          }}
          onError={() => goOn(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          onDurationChange={(event) => setDuration(event.currentTarget.duration)}
          onEnded={() => goOn(false)}
        />
        <div className="bardes-now">
          <span className="bardes-time" aria-label="Temps écoulé">
            {clock(time)}
          </span>
          <span className="bardes-now-song" aria-live="polite" data-testid="now-playing">
            {current ? (
              <>
                <strong>{current.title}</strong> <span className="muted">{current.artist}</span>
              </>
            ) : (
              "Choisis une musique"
            )}
          </span>
          <span className="bardes-time" aria-label="Durée">
            {clock(duration)}
          </span>
        </div>
        <input
          className="bardes-progress"
          type="range"
          aria-label="Avancer dans la musique"
          min={0}
          max={duration || 0}
          step="any"
          value={Math.min(time, duration || 0)}
          disabled={!current || !duration}
          onChange={(event) => {
            if (audio.current) audio.current.currentTime = Number(event.target.value);
          }}
        />
        <div className="bardes-controls">
          <div className="bardes-volume">
            <button
              type="button"
              className="bardes-icon"
              aria-label={muted ? "Remettre le son" : "Couper le son"}
              onClick={() => setMuted(!muted)}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(event) => {
                setVolume(Number(event.target.value));
                setMuted(false);
              }}
            />
          </div>
          <div className="bardes-main">
            <button type="button" className="bardes-icon" aria-label="Musique précédente" onClick={() => skip(-1)}>
              <SkipBack size={26} />
            </button>
            <button
              type="button"
              className="bardes-icon bardes-play"
              aria-label={playing ? "Pause" : "Lecture"}
              disabled={playable.length === 0}
              onClick={toggle}
            >
              {playing ? <Pause size={34} /> : <Play size={34} />}
            </button>
            <button type="button" className="bardes-icon" aria-label="Musique suivante" onClick={() => skip(1)}>
              <SkipForward size={26} />
            </button>
          </div>
          <div className="bardes-modes">
            <button
              type="button"
              className="bardes-icon"
              aria-label="Répéter l'album"
              aria-pressed={repeat}
              onClick={() => setRepeat(!repeat)}
            >
              <Repeat size={18} />
            </button>
            <button
              type="button"
              className="bardes-icon"
              aria-label="Lecture aléatoire"
              aria-pressed={shuffle}
              onClick={() => setShuffle(!shuffle)}
            >
              <Shuffle size={18} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
