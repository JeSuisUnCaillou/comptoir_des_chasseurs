"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Grid rows of this many pixels; each item spans as many as its height takes. */
const ROW = 4;

/**
 * A grid whose items pack by height, like a mosaic: each item spans the rows
 * its own height needs, and the dense flow fills the holes a tall item leaves.
 * Until measured (or without JavaScript), it is a plain grid.
 */
export function MasonryList({ className, children }: { className: string; children: ReactNode }) {
  const list = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const layout = () => {
      const gap = parseFloat(getComputedStyle(ul).getPropertyValue("--masonry-gap")) || 0;
      for (const li of Array.from(ul.children) as HTMLElement[]) {
        const item = li.firstElementChild as HTMLElement | null;
        if (!item) continue;
        const height = item.offsetHeight + parseFloat(getComputedStyle(li).paddingTop);
        li.style.gridRowEnd = `span ${Math.ceil((height + gap) / ROW)}`;
      }
      ul.dataset.masonry = "on";
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(ul);
    for (const li of Array.from(ul.children)) if (li.firstElementChild) observer.observe(li.firstElementChild);
    return () => observer.disconnect();
  }, [children]);

  return (
    <ul ref={list} className={className}>
      {children}
    </ul>
  );
}
