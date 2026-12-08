export const PAGE_SIZE = 25;

type Param = string | string[] | undefined;

/** First value of a query parameter (Next gives an array when it is repeated). */
export function param(value: Param) {
  return Array.isArray(value) ? value[0] : value;
}

/** A search typed in the query string, trimmed and cut to 100 characters; "" when none. */
export function searchParam(value: Param) {
  return (param(value) ?? "").trim().slice(0, 100);
}

/** Page number from the query string, starting at 1. */
export function pageParam(value: Param) {
  const n = Number(param(value));
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function pageCount(total: number, size = PAGE_SIZE) {
  return Math.max(1, Math.ceil(total / size));
}

export function offsetOf(page: number, size = PAGE_SIZE) {
  return (page - 1) * size;
}

/**
 * The page numbers a pagination shows, with "gap" for an ellipsis: every page
 * up to 7, else always 7 slots (first, last, the current page and its
 * neighbours), so the bar keeps its width from one page to the next.
 */
export function pageItems(current: number, pages: number): (number | "gap")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, "gap", pages];
  if (current >= pages - 3) return [1, "gap", pages - 4, pages - 3, pages - 2, pages - 1, pages];
  return [1, "gap", current - 1, current, current + 1, "gap", pages];
}
