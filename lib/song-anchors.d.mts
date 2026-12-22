export declare function songAnchors(songs: { id: number; title: string; artist: string }[]): Map<number, string>;
export declare function songOfAnchor(hash: string, anchors: Map<number, string>): number | undefined;
export declare const SONG_PARAM: "musique";
export declare function songOfLink(search: string, hash: string, anchors: Map<number, string>): number | undefined;
