/**
 * Which points of a map stand too close together to be told apart at the
 * zoom they are seen at, and so are drawn as one group. Pure: usable from
 * client components.
 */

/** How close (in screen pixels) two points or groups may be before they merge: about a pin's width. */
export const CLUSTER_RADIUS = 36;

/**
 * Splits `items`, placed in screen pixels, into groups: the two closest
 * groups merge, at their average position weighted by how many points each
 * holds, as long as they are less than `radius` apart. A point far from all
 * others stays alone. The groups keep the order of their first item.
 */
export function clusterByDistance<T extends { x: number; y: number }>(items: readonly T[], radius = CLUSTER_RADIUS): T[][] {
  const groups = items.map((item) => ({ members: [item], x: item.x, y: item.y }));
  const limit = radius * radius;
  for (;;) {
    let best: [number, number] | null = null;
    let bestDistance = limit;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const dx = groups[i].x - groups[j].x;
        const dy = groups[i].y - groups[j].y;
        const distance = dx * dx + dy * dy;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = [i, j];
        }
      }
    }
    if (!best) break;
    const [i, j] = best;
    const a = groups[i];
    const b = groups[j];
    const total = a.members.length + b.members.length;
    a.x = (a.x * a.members.length + b.x * b.members.length) / total;
    a.y = (a.y * a.members.length + b.y * b.members.length) / total;
    a.members.push(...b.members);
    groups.splice(j, 1);
  }
  return groups.map((g) => g.members);
}
