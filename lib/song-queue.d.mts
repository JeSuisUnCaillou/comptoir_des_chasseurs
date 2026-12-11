export declare function nextSong(queue: {
  ids: number[];
  currentId: number | null;
  step: 1 | -1;
  shuffle: boolean;
  repeat: boolean;
  history: number[];
  random?: () => number;
}): { id: number; history: number[] } | null;
