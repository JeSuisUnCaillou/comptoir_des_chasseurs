"use client";

import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent, type ReactNode } from "react";

/** Something put in order: its id (never 0, which dnd-kit refuses) and what the handle and announcements call it. */
type Sortable = { sortId: UniqueIdentifier; name: string };

/** The rows only move up and down. */
const vertical: Modifier = ({ transform }) => ({ ...transform, x: 0 });

function Row({
  item,
  index,
  tag: Tag,
  onKey,
  children,
}: {
  item: Sortable;
  index: number;
  tag: "li" | "div";
  onKey: (e: KeyboardEvent<HTMLButtonElement>, index: number) => void;
  children: (handle: ReactNode) => ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.sortId,
  });
  const handle = (
    <button
      ref={setActivatorNodeRef}
      type="button"
      className="icon-btn drag-handle"
      data-handle={item.sortId}
      title="Glisser pour changer l'ordre (ou flèches du clavier)"
      {...attributes}
      {...listeners}
      aria-label={`Déplacer ${item.name}`}
      onKeyDown={(e) => onKey(e, index)}
    >
      <GripVertical size={16} />
    </button>
  );
  return (
    <Tag
      ref={setNodeRef}
      className={isDragging ? "dragging" : undefined}
      style={{ transform: CSS.Translate.toString(transform), transition, position: "relative", zIndex: isDragging ? 1 : undefined }}
    >
      {children(handle)}
    </Tag>
  );
}

/**
 * Rows put in order: one moves by dragging its handle (mouse or finger), the
 * others making room as it passes, or with the arrow keys once its handle has
 * the focus. `move(from, to)` gets each move; the rows are drawn in the
 * order of `items`. A list (`ul`, `label` naming it) or a box of form lines (`div`).
 */
export function SortableRows<T extends Sortable>({
  items,
  move,
  tag,
  label,
  className,
  children,
}: {
  items: T[];
  move: (from: number, to: number) => void;
  tag: "ul" | "div";
  label?: string;
  className?: string;
  children: (item: T, index: number, handle: ReactNode) => ReactNode;
}) {
  const [focus, setFocus] = useState<UniqueIdentifier | null>(null);
  const box = useRef<HTMLUListElement & HTMLDivElement>(null);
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
    move(
      items.findIndex((p) => p.sortId === active.id),
      items.findIndex((p) => p.sortId === over.id),
    );
  }

  function key(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    const to = index + step;
    if (to < 0 || to >= items.length) return;
    setFocus(items[index].sortId);
    move(index, to);
  }

  const name = (itemId: unknown) => items.find((p) => p.sortId === itemId)?.name ?? "";
  const Tag = tag;
  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[vertical]}
      onDragEnd={dropped}
      accessibility={{
        screenReaderInstructions: { draggable: "Glisse avec la souris ou le doigt, ou utilise les flèches haut et bas." },
        announcements: {
          onDragStart: ({ active }) => `${name(active.id)} est saisi.`,
          onDragOver: ({ active, over }) => (over ? `${name(active.id)} passe sur ${name(over.id)}.` : undefined),
          onDragEnd: ({ active }) => `${name(active.id)} est posé.`,
          onDragCancel: ({ active }) => `${name(active.id)} revient à sa place.`,
        },
      }}
    >
      <SortableContext items={items.map((p) => p.sortId)} strategy={verticalListSortingStrategy}>
        <Tag ref={box} className={className} aria-label={label}>
          {items.map((item, i) => (
            <Row key={item.sortId} item={item} index={i} tag={tag === "ul" ? "li" : "div"} onKey={key}>
              {(handle) => children(item, i, handle)}
            </Row>
          ))}
        </Tag>
      </SortableContext>
    </DndContext>
  );
}

type Item = { id: number; name: string };

const sameOrder = (a: Item[], b: Item[]) => a.map((p) => p.id).join() === b.map((p) => p.id).join();

/**
 * A list a gérant puts in order (`SortableRows`): `save` gets the new order
 * once an item is dropped; refused (false), the list goes back to the server's.
 */
export function SortableList<T extends Item>({
  items,
  label,
  className,
  save,
  children,
}: {
  items: T[];
  label: string;
  className: string;
  save: (ids: number[]) => Promise<boolean>;
  children: (item: T, handle: ReactNode) => ReactNode;
}) {
  const [order, setOrder] = useState(items);
  const [, startTransition] = useTransition();
  const router = useRouter();

  // A new list from the server (an item added, renamed or removed) wins.
  const [received, setReceived] = useState(() => JSON.stringify(items));
  if (received !== JSON.stringify(items)) {
    setReceived(JSON.stringify(items));
    setOrder(items);
  }

  function move(from: number, to: number) {
    const next = arrayMove(order, from, to);
    setOrder(next);
    if (sameOrder(next, items)) return;
    startTransition(async () => {
      if (!(await save(next.map((p) => p.id)))) {
        setOrder(items);
        router.refresh();
      }
    });
  }

  return (
    <SortableRows
      items={order.map((item) => ({ ...item, sortId: item.id }))}
      move={move}
      tag="ul"
      label={label}
      className={className}
    >
      {(item, _i, handle) => children(item, handle)}
    </SortableRows>
  );
}
