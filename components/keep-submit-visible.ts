const MARGIN = 16;

/**
 * After a line was added to a form, scrolls the page down just enough for the
 * form's submit button to stay on screen, but never so far that the new line
 * (the fieldset around `fieldId`) leaves the top of the screen or slips under
 * the sticky navigation.
 */
export function keepSubmitVisible(fieldId: string) {
  const field = document.getElementById(fieldId) as HTMLInputElement | null;
  const line = field?.closest("fieldset");
  const submit = field?.form?.querySelector<HTMLElement>('button[type="submit"]');
  if (!line || !submit) return;
  const below = submit.getBoundingClientRect().bottom + MARGIN - window.innerHeight;
  if (below <= 0) return;
  const nav = document.querySelector<HTMLElement>(".nav");
  // Once stuck to the top, the navigation covers its own height.
  const top = nav && getComputedStyle(nav).position === "sticky" ? nav.offsetHeight : 0;
  const room = line.getBoundingClientRect().top - top - MARGIN;
  const by = Math.min(below, room);
  if (by > 0) window.scrollBy({ top: by });
}
