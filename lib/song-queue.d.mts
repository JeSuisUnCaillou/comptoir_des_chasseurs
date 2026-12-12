export declare function nextSong(queue: {
  ids: number[];
  currentId: number | null;
  step: 1 | -1;
  shuffle: boolean;
  repeat: boolean;
  history: number[];
  random?: () => number;
}): { id: number; history: number[] } | null;
export declare function songMatches(song: { title: string; artist: string }, filter: { search?: string; artist?: string }): boolean;
export type RepeatMode = "off" | "one" | "all";
export declare const REPEAT_MODES: RepeatMode[];
export declare function tapMode(modes: { repeat: RepeatMode; shuffle: boolean }, tapped: "repeat" | "shuffle"): { repeat: RepeatMode; shuffle: boolean };
