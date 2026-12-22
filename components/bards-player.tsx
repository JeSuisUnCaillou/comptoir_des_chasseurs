"use client";

import { Pause, Pencil, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { countPlayAction } from "@/app/les-bardes-de-libreciel/actions";
import { BardsDialog } from "@/components/bards-modal";
import { Combobox, type Choice } from "@/components/combobox";
import { needsSilentLoop, silentLoop } from "@/components/silent-loop";
import { SongEditForm } from "@/components/song-edit-form";
import { BARDES_PREVIEW } from "@/lib/page-previews";
import { SONG_PARAM, songAnchors, songOfLink } from "@/lib/song-anchors.mjs";
import { nextSong, songMatches, tapMode, type RepeatMode } from "@/lib/song-queue.mjs";
import { listenCounts } from "@/lib/song-rules.mjs";

// What a tap on the repeat button does, by the mode it's in (lib/song-queue.mjs).
const REPEAT_TAP: Record<RepeatMode, string> = {
  off: "Répéter la musique",
  one: "Répéter l'album",
  all: "Ne plus répéter",
};

const ALL_ARTISTS: Choice<string> = { id: "", name: "Tous les artistes" };

export type PlayerSong = { id: number; title: string; artist: string; src: string | null; plays: number; bardId: number };

/** « 1 écoute », « 12 écoutes ». */
function plays(n: number) {
  return `${n} écoute${n > 1 ? "s" : ""}`;
}

/** 3:07 for 187 seconds. */
function clock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * The bards' album: `top` (the page's heading and account) and the filters
 * held at the top of the screen, only the songs scrolling under them, and a
 * bar at the bottom of the screen that plays them one after another, screen
 * off or in another tab, and from the phone's lock screen (Media Session).
 */
export function BardsPlayer({ songs, bardId, top }: { songs: PlayerSong[]; bardId: number | null; top: ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const topBlock = useRef<HTMLDivElement>(null);
  // The bard's own song being changed, in its window.
  const editDialog = useRef<HTMLDialogElement>(null);
  // Counted, so each opening starts a fresh form, without the last message.
  const [editing, setEditing] = useState<{ song: PlayerSong; opening: number } | null>(null);
  const [search, setSearch] = useState("");
  const [artist, setArtist] = useState("");
  const artists = useMemo(
    () => [ALL_ARTISTS, ...[...new Set(songs.map((song) => song.artist))].sort((a, b) => a.localeCompare(b, "fr")).map((name) => ({ id: name, name }))],
    [songs],
  );
  // The anchor naming each song in the page's address, and its row's id: « lydia-le-serment ».
  const anchors = useMemo(() => songAnchors(songs), [songs]);
  // The songs shown, as searched and filtered: the player goes through these.
  const shown = useMemo(() => songs.filter((song) => songMatches(song, { search, artist })), [songs, search, artist]);
  const playable = useMemo(() => shown.filter((song) => song.src), [shown]);
  // The songs played, in order: « Précédente » goes back along it when shuffling,
  // and a shuffle without repeat ends once every song had its turn.
  const history = useRef<number[]>([]);
  // Songs that failed one after the other: past the whole album, the player gives up.
  const failures = useRef(0);
  // Which way the listener last moved: a song that fails is passed over the same way.
  const direction = useRef<1 | -1>(1);
  // What's been heard of the song playing, to count it once (listenCounts).
  const heard = useRef({ seconds: 0, at: 0, counted: false });
  // Listens counted since the page opened, on top of the page's counts.
  const [counted, setCounted] = useState<Record<number, number>>({});
  const [currentId, setCurrentId] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  // The album repeats at first; the song alone and shuffling exclude each other (tapMode).
  const [modes, setModes] = useState<{ repeat: RepeatMode; shuffle: boolean }>({ repeat: "all", shuffle: false });
  const { repeat, shuffle } = modes;
  // The song playing stays shown in the bar even once filtered out of the list.
  const current = songs.find((song) => song.id === currentId && song.src) ?? null;

  // The song in the audio element, whatever its source (its address, or its file fetched ahead).
  const loadedId = useRef<number | null>(null);
  // The song coming next, its file fetched while the one before plays (#541):
  // screen off, a phone may put the page to sleep or cut its network once a
  // song ends, and the next one, waiting for the network then, stays silent.
  const upcoming = useRef<{ key: string; song: PlayerSong; history: number[]; url: string | null; fetching: AbortController } | null>(
    null,
  );

  /** Forgets the song fetched ahead, and its file unless it plays. */
  const dropUpcoming = useCallback(() => {
    const ready = upcoming.current;
    if (!ready) return;
    upcoming.current = null;
    ready.fetching.abort();
    if (ready.url && audio.current?.getAttribute("src") !== ready.url) URL.revokeObjectURL(ready.url);
  }, []);
  useEffect(() => dropUpcoming, [dropUpcoming]);

  // Android only: a near-silent loop under the songs, so media never stops
  // between two of them and the screen locked doesn't mute the next (#550).
  const silence = useRef<HTMLAudioElement>(null);
  const holdSession = useCallback((on: boolean) => {
    const element = silence.current;
    if (!element || !needsSilentLoop()) return;
    if (!on) {
      element.pause();
      return;
    }
    if (!element.getAttribute("src")) element.src = URL.createObjectURL(silentLoop());
    element.play().catch(() => {});
  }, []);
  useEffect(
    () => () => {
      const src = silence.current?.getAttribute("src");
      silence.current?.pause();
      if (src) URL.revokeObjectURL(src);
    },
    [],
  );
  /** A play the browser refused (no tap yet): nothing plays. */
  const refused = useCallback(() => {
    setPlaying(false);
    holdSession(false);
  }, [holdSession]);

  const play = useCallback((song: PlayerSong, remember = true, file: string | null = null) => {
    const element = audio.current;
    if (!element || !song.src) return;
    if (remember && history.current.at(-1) !== song.id) history.current.push(song.id);
    heard.current = { seconds: 0, at: 0, counted: false };
    setCurrentId(song.id);
    // The same song again keeps what's loaded; another takes its file fetched ahead, or its address.
    const src = file ?? (loadedId.current === song.id ? element.getAttribute("src") : null) ?? song.src;
    const before = element.getAttribute("src");
    if (before !== src) {
      element.src = src;
      if (before?.startsWith("blob:")) URL.revokeObjectURL(before);
      setTime(0);
      setDuration(0);
    }
    loadedId.current = song.id;
    // A failed load fires the element's error event, which moves on; a refused play (no tap yet) just stops.
    element.play().catch(refused);
  }, [refused]);

  /** The song after (or before) the current one (lib/song-queue.mjs), and what's played once it plays. */
  const neighbour = useCallback(
    (step: 1 | -1) => {
      const found = nextSong({
        ids: playable.map((song) => song.id),
        currentId,
        step,
        shuffle,
        // Skipping by hand goes on through the album even when the song repeats.
        repeat: repeat !== "off",
        history: history.current,
      });
      const song = found && playable.find((candidate) => candidate.id === found.id);
      return song ? { song, history: found.history } : null;
    },
    [playable, currentId, shuffle, repeat],
  );
  // What decides the next song: once any of it changes, the song fetched ahead may no longer be it.
  const queueKey = `${currentId}|${shuffle}|${repeat !== "off"}|${playable.map((song) => song.id).join(",")}`;

  /** Fetches the next song's file while this one plays, once. */
  function fetchUpcoming() {
    if (upcoming.current?.key === queueKey) return;
    dropUpcoming();
    const found = neighbour(1);
    if (!found || found.song.id === currentId || !found.song.src) return;
    const ready = { key: queueKey, ...found, url: null as string | null, fetching: new AbortController() };
    upcoming.current = ready;
    fetch(found.song.src, { signal: ready.fetching.signal })
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
      .then((blob) => {
        if (upcoming.current === ready) ready.url = URL.createObjectURL(blob);
      })
      // Not fetched (network, storage refusing it): the song plays from its address, as before.
      .catch(() => {});
  }

  const skip = useCallback(
    (step: 1 | -1) => {
      const element = audio.current;
      // Back to the start of the song when it has been playing a while, like any player.
      if (step === -1 && element && element.currentTime > 3) {
        element.currentTime = 0;
        return true;
      }
      // Forward, the song fetched ahead when it's still the next one: no network needed.
      const ready = step === 1 && upcoming.current?.key === queueKey ? upcoming.current : null;
      const found = ready ?? neighbour(step);
      if (!found) return false;
      direction.current = step;
      history.current = found.history;
      play(found.song, false, ready?.url ?? null);
      return true;
    },
    [neighbour, play, queueKey],
  );

  /** Plays on where the song was paused. */
  const resume = useCallback(() => {
    audio.current?.play().catch(refused);
  }, [refused]);
  const latestResume = useRef(resume);

  function toggle() {
    const element = audio.current;
    if (!element) return;
    if (!current) {
      skip(1);
    } else if (element.paused) {
      resume();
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

  // A song reached by its link stops under the block held at the top, not behind it.
  // A link opened in a new tab jumped before this height was known: it jumps again once measured.
  useLayoutEffect(() => {
    const block = topBlock.current;
    if (!block) return;
    const root = document.documentElement;
    // On the rows only (globals.css): a padding on the page would scroll it at each key typed in the filters.
    const measure = () => root.style.setProperty("--bardes-top", `${block.offsetHeight}px`);
    measure();
    // Its parameter, unlike an anchor, doesn't scroll on its own: the row is reached here.
    const { anchors } = latestSongs.current;
    const linked = songOfLink(window.location.search, window.location.hash, anchors);
    if (linked !== undefined) document.getElementById(anchors.get(linked)!)?.scrollIntoView();
    const observer = new ResizeObserver(measure);
    observer.observe(block);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--bardes-top");
    };
  }, []);

  // The address names the song playing (?musique=lydia-le-serment): copied, the link plays it
  // again, and the server reads it for the link's preview (an anchor never reaches it).
  useEffect(() => {
    const name = currentId === null ? undefined : anchors.get(currentId);
    if (name) nameInAddress(name);
  }, [currentId, anchors]);

  // A link to a song, opened or pasted in this tab: that song, played (or ready,
  // when the browser refuses to play before a tap). The row's id scrolls to it.
  // An old link (#lydia-le-serment, #musique-12) still finds its song, and the address takes its name.
  const latestSongs = useRef({ songs, anchors });
  useEffect(() => {
    latestSongs.current = { songs, anchors };
  }, [songs, anchors]);
  useEffect(() => {
    function playLinked() {
      const { songs, anchors } = latestSongs.current;
      const id = songOfLink(window.location.search, window.location.hash, anchors);
      const song = songs.find((candidate) => candidate.id === id && candidate.src);
      if (!song) return;
      const name = anchors.get(song.id)!;
      if (nameInAddress(name)) document.getElementById(name)?.scrollIntoView();
      direction.current = 1;
      play(song);
    }
    playLinked();
    window.addEventListener("hashchange", playLinked);
    return () => window.removeEventListener("hashchange", playLinked);
  }, [play]);

  // The phone's lock screen and the headphones' buttons: what plays, set once per song…
  useEffect(() => {
    if (!("mediaSession" in navigator) || !current) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artist,
      album: "Les bardes de Libreciel",
      // The bards' lute, square, for the phone's media controls (SVG isn't shown there).
      artwork: [{ src: BARDES_PREVIEW.image, sizes: "512x512", type: "image/png" }],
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
      ["play", () => latestResume.current()],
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

  /** Where the song is, for the bar of the phone's media controls. */
  function showPosition(element: HTMLAudioElement) {
    if (!("mediaSession" in navigator) || !Number.isFinite(element.duration) || element.duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: element.duration,
        playbackRate: element.playbackRate,
        position: Math.min(element.currentTime, element.duration),
      });
    } catch {}
  }

  /** Counts the song playing as listened to, once. */
  function countListen() {
    if (heard.current.counted || currentId === null) return;
    heard.current.counted = true;
    const id = currentId;
    setCounted((all) => ({ ...all, [id]: (all[id] ?? 0) + 1 }));
    countPlayAction(id).catch(() => {});
  }

  /** Adds what was just heard; a jump in the bar isn't listening. */
  function listen(element: HTMLAudioElement) {
    const step = element.currentTime - heard.current.at;
    heard.current.at = element.currentTime;
    if (element.paused || step <= 0 || step > 2) return;
    heard.current.seconds += step;
    if (!listenCounts(heard.current.seconds, element.duration)) return;
    countListen();
    // A song listened to is likely heard to its end: the next one gets ready.
    if (repeat !== "one") fetchUpcoming();
  }

  /**
   * At the end of a song, the same one again when it repeats, else the next;
   * when it can't be played (the network dropped, the file is gone), the next.
   */
  function goOn(failed: boolean) {
    failures.current = failed ? failures.current + 1 : 0;
    if (!failed && repeat === "one" && current) {
      play(current, false);
      return;
    }
    // The album over, or nothing left that plays: the loop stops with it.
    if (failures.current > playable.length || !skip(failed ? direction.current : 1)) holdSession(false);
  }

  return (
    <>
      <div className="bardes-top" ref={topBlock}>
        {top}
        {songs.length > 0 && (
          <div className="bardes-filters" role="search" aria-label="Chercher dans l'album">
            <input
              type="search"
              aria-label="Chercher une chanson ou un artiste"
              placeholder="Chercher une chanson ou un artiste"
              value={search}
              maxLength={100}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div className="bardes-artist">
              <label htmlFor="bardes-artiste" className="sr-only">
                Artiste
              </label>
              <Combobox
                id="bardes-artiste"
                choices={artists}
                listLabel="Artistes"
                emptyText="Aucun artiste ne correspond."
                value={artist}
                onChange={(id) => setArtist(id)}
              />
            </div>
          </div>
        )}
      </div>
      {songs.length === 0 ? (
        <p className="muted bardes-empty">Aucune musique pour l&apos;instant.</p>
      ) : shown.length === 0 ? (
        <p className="muted bardes-empty">Aucune musique ne correspond.</p>
      ) : (
        <ul className="bardes-songs" aria-label="Musiques">
          {shown.map((song) => (
            <li key={song.id} id={anchors.get(song.id)} className="bardes-row">
              {song.bardId === bardId && (
                <button
                  type="button"
                  className="bardes-icon bardes-edit"
                  aria-label={`Modifier « ${song.title} »`}
                  onClick={() => {
                    setEditing((last) => ({ song, opening: (last?.opening ?? 0) + 1 }));
                    editDialog.current?.showModal();
                  }}
                >
                  <Pencil size={16} />
                </button>
              )}
              <button
                type="button"
                className="bardes-song"
                aria-current={song.id === currentId ? "true" : undefined}
                disabled={!song.src}
                onClick={() => {
                  direction.current = 1;
                  play(song);
                }}
              >
                <span>{song.title}</span>
                <span className="bardes-song-artist">{song.artist}</span>
                <span className="bardes-song-plays">{plays(song.plays + (counted[song.id] ?? 0))}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <BardsDialog dialog={editDialog} label="Modifier la musique">
        {editing && (
          <SongEditForm
            key={editing.opening}
            // Its latest names, once saved.
            song={songs.find((song) => song.id === editing.song.id) ?? editing.song}
            onRemoved={() => editDialog.current?.close()}
          />
        )}
      </BardsDialog>

      <section className="bardes-bar" aria-label="Lecteur">
        <audio
          ref={audio}
          preload="none"
          data-testid="bardes-audio"
          onPlay={() => {
            setPlaying(true);
            holdSession(true);
            // The phone keeps the page awake for a player that says it plays.
            if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
          }}
          onPlaying={(event) => {
            failures.current = 0;
            showPosition(event.currentTarget);
          }}
          onSeeked={(event) => showPosition(event.currentTarget)}
          onError={() => goOn(true)}
          onPause={(event) => {
            setPlaying(false);
            // A song that ends pauses too: the loop goes on into the next one.
            if (!event.currentTarget.ended) holdSession(false);
            if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
          }}
          onTimeUpdate={(event) => {
            setTime(event.currentTarget.currentTime);
            listen(event.currentTarget);
          }}
          onDurationChange={(event) => {
            setDuration(event.currentTarget.duration);
            showPosition(event.currentTarget);
          }}
          onEnded={() => goOn(false)}
        />
        <audio ref={silence} loop preload="none" data-testid="bardes-silence" />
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
          className="bardes-range bardes-progress"
          type="range"
          // How far the song is, for the gold part of the bar (app/globals.css).
          style={{ "--done": `${duration ? (Math.min(time, duration) / duration) * 100 : 0}%` } as CSSProperties}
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
              className="bardes-range"
              type="range"
              aria-label="Volume"
              style={{ "--done": `${muted ? 0 : volume * 100}%` } as CSSProperties}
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
              aria-label={REPEAT_TAP[repeat]}
              title={REPEAT_TAP[repeat]}
              data-on={repeat !== "off"}
              onClick={() => setModes(tapMode(modes, "repeat"))}
            >
              {repeat === "one" ? <Repeat1 size={22} /> : <Repeat size={22} />}
            </button>
            <button
              type="button"
              className="bardes-icon"
              aria-label="Lecture aléatoire"
              aria-pressed={shuffle}
              onClick={() => setModes(tapMode(modes, "shuffle"))}
            >
              <Shuffle size={22} />
            </button>
          </div>
        </div>
      </section>
    </>
  );
}

/**
 * Names the song in the page's address (?musique=lydia-le-serment), the
 * other parameters kept and an old link's anchor dropped, without a step in
 * the browser's history nor a hashchange. True when the address changed.
 */
function nameInAddress(name: string): boolean {
  const url = new URL(window.location.href);
  url.searchParams.set(SONG_PARAM, name);
  url.hash = "";
  if (url.href === window.location.href) return false;
  window.history.replaceState(window.history.state, "", url);
  return true;
}
