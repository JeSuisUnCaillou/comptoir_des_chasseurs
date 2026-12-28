"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Grid rows of this many pixels; each item spans as many as its height takes. */
const ROW = 4;

/**
 * A grid whose items pack by height, like a mosaic: each item spans the rows
 * its own height needs, and the dense flow fills the holes a tall item leaves.
 * When fewer columns would not make the list taller, it takes fewer, wider
 * columns, and neighbouring items stack in one column, in their order.
 * Until measured (or without JavaScript), it is a plain grid.
 */
export function MasonryList({ className, children }: { className: string; children: ReactNode }) {
  const list = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const items = Array.from(ul.children) as HTMLElement[];
    const span = () => {
      const gap = parseFloat(getComputedStyle(ul).getPropertyValue("--masonry-gap")) || 0;
      return items.map((li) => {
        const item = li.firstElementChild as HTMLElement | null;
        if (!item) return 0;
        const rows = Math.ceil((item.offsetHeight + parseFloat(getComputedStyle(li).paddingTop) + gap) / ROW);
        li.style.gridRowEnd = `span ${rows}`;
        return rows;
      });
    };
    // The columns chosen for a board this wide: unrolling an item stacks it taller
    // where it is, without reshuffling the board under the reader.
    let decidedWidth = -1;
    const layout = () => {
      if (ul.clientWidth === decidedWidth) {
        span();
        return;
      }
      decidedWidth = ul.clientWidth;
      // The mosaic as the stylesheet's columns make it.
      ul.style.gridTemplateColumns = "";
      for (const li of items) li.style.gridColumn = "";
      const rows = span();
      ul.dataset.masonry = "on";
      // Only the columns items fill: a lone item keeps its usual width.
      const tracks = getComputedStyle(ul).gridTemplateColumns.split(" ").filter(Boolean).length;
      const columns = Math.min(tracks, items.length);
      const height = Math.round(ul.clientHeight / ROW);
      // Heights measured in the narrower columns: wider ones only make items shorter.
      for (let count = 1; count < columns; count++) {
        const stacks = stack(rows, count, height);
        if (!stacks) continue;
        ul.style.gridTemplateColumns = `repeat(${count}, minmax(0, 1fr))`;
        items.forEach((li, i) => (li.style.gridColumn = String(stacks[i] + 1)));
        span();
        return;
      }
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(ul);
    for (const li of items) if (li.firstElementChild) observer.observe(li.firstElementChild);
    return () => observer.disconnect();
  }, [children]);

  return (
    <ul ref={list} className={className}>
      {children}
    </ul>
  );
}

/**
 * Splits the items, in order, into `count` columns no taller than `limit` rows,
 * as even as can be (least sum of squared heights); the column of each item, or null.
 */
function stack(rows: number[], count: number, limit: number): number[] | null {
  const n = rows.length;
  const prefix = [0];
  for (const r of rows) prefix.push(prefix[prefix.length - 1] + r);
  // cost[j][i]: the best split of the first i items into j columns; from[j][i]: where the last column starts.
  const cost = Array.from({ length: count + 1 }, () => Array<number>(n + 1).fill(Infinity));
  const from = Array.from({ length: count + 1 }, () => Array<number>(n + 1).fill(0));
  cost[0][0] = 0;
  for (let j = 1; j <= count; j++)
    for (let i = j; i <= n; i++)
      for (let k = j - 1; k < i; k++) {
        const height = prefix[i] - prefix[k];
        if (height > limit) continue;
        const c = cost[j - 1][k] + height * height;
        if (c < cost[j][i]) {
          cost[j][i] = c;
          from[j][i] = k;
        }
      }
  if (cost[count][n] === Infinity) return null;
  const columns = Array<number>(n);
  for (let j = count, i = n; j > 0; i = from[j][i], j--) columns.fill(j - 1, from[j][i], i);
  return columns;
}
