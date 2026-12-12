export declare function oldAnchor(id: number): string;
export declare function songAnchors(songs: { id: number; title: string; artist: string }[]): Map<number, string>;
export declare function songOfAnchor(hash: string, anchors: Map<number, string>): number | undefined;
