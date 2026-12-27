"use client";

import { arrayMove } from "@dnd-kit/sortable";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { SortableRows } from "@/components/sortable-list";

/**
 * The lines of a form put in order before it is sent (`SortableRows`).
 * Unlike `SortableList`, nothing is saved: the form sends its fields in the
 * new order. A line's handle names it by its rank (« la marchandise 2 »).
 */
export function SortableLines<T extends { key: number }>({
  lines,
  setLines,
  children,
}: {
  lines: T[];
  setLines: Dispatch<SetStateAction<T[]>>;
  children: (line: T, index: number, handle: ReactNode) => ReactNode;
}) {
  return (
    <SortableRows
      // dnd-kit takes no 0 for an id.
      items={lines.map((line, i) => ({ line, sortId: `l${line.key}`, name: `la marchandise ${i + 1}` }))}
      move={(from, to) => setLines((all) => arrayMove(all, from, to))}
      tag="div"
    >
      {(item, index, handle) => children(item.line, index, handle)}
    </SortableRows>
  );
}
