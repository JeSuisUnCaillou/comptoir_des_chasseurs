"use client";

import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type Modifier } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useEffect, useId, useRef, useState, type Dispatch, type KeyboardEvent, type ReactNode, type SetStateAction } from "react";

type Line = { key: number };

/** The lines only move up and down. */
const vertical: Modifier = ({ transform }) => ({ ...transform, x: 0 });

/** dnd-kit takes no 0 for an id. */
const idOf = (key: number) => `l${key}`;

function Row<T extends Line>({
  line,
  index,
  onKey,
  children,
}: {
  line: T;
  index: number;
  onKey: (e: KeyboardEvent<HTMLButtonElement>, index: number) => void;
  children: (line: T, index: number, handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: idOf(line.key),
  });
  const handle = (
    <button
      ref={setActivatorNodeRef}
      type="button"
      className="icon-btn drag-handle"
      data-handle={line.key}
      title="Glisser pour changer l'ordre (ou flèches du clavier)"
      {...attributes}
      {...listeners}
      aria-label={`Déplacer la marchandise ${index + 1}`}
      onKeyDown={(e) => onKey(e, index)}
    >
      <GripVertical size={16} />
    </button>
  );
  return (
    <div
      ref={setNodeRef}
      className={isDragging ? "sortable-line dragging" : "sortable-line"}
      style={{ transform: CSS.Translate.toString(transform), transition, position: "relative", zIndex: isDragging ? 1 : undefined }}
    >
      {children(line, index, handle)}
    </div>
  );
}

/**
 * The lines of a form put in order before it is sent: a line moves by
 * dragging its handle (mouse or finger), or with the arrow keys once its
 * handle has the focus. Unlike `SortableList`, nothing is saved: the form
 * sends its fields in the new order.
 */
export function SortableLines<T extends Line>({
  lines,
  setLines,
  children,
}: {
  lines: T[];
  setLines: Dispatch<SetStateAction<T[]>>;
  children: (line: T, index: number, handle: ReactNode) => ReactNode;
}) {
  const [focus, setFocus] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  // A small move before a drag starts, so a tap on the handle stays a tap.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  // Moving an element in the page loses its focus: the keyboard gives it back.
  useEffect(() => {
    if (focus == null) return;
    box.current?.querySelector<HTMLElement>(`[data-handle="${focus}"]`)?.focus();
    setFocus(null);
  }, [focus]);

  function dropped({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    setLines((all) => {
      const from = all.findIndex((l) => idOf(l.key) === active.id);
      const to = all.findIndex((l) => idOf(l.key) === over.id);
      return arrayMove(all, from, to);
    });
  }

  function key(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    const to = index + step;
    if (to < 0 || to >= lines.length) return;
    setFocus(lines[index].key);
    setLines((all) => arrayMove(all, index, to));
  }

  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[vertical]}
      onDragEnd={dropped}
      accessibility={{
        screenReaderInstructions: { draggable: "Glisse avec la souris ou le doigt, ou utilise les flèches haut et bas." },
      }}
    >
      <SortableContext items={lines.map((l) => idOf(l.key))} strategy={verticalListSortingStrategy}>
        <div ref={box}>
          {lines.map((line, index) => (
            <Row key={line.key} line={line} index={index} onKey={key}>
              {children}
            </Row>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
