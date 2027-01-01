"use client";

import { useEffect, useRef } from "react";

/**
 * Put in a filter form: a choice in its list or a date sends the form at once,
 * with the text typed in the page's live search (`q`), so no button is needed.
 * A member picked in `MemberFilterField` sends it too (its `autoSubmit`).
 */
export function AutoSubmit() {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = mark.current?.closest("form");
    if (!form) return;
    // A date typed on the keyboard changes at each digit (0002, 0020, 0202, 2026…):
    // it goes once the typing pauses on a whole year, or when the field is left.
    let pending: number | undefined;
    const sendDate = () => {
      window.clearTimeout(pending);
      pending = undefined;
      submitFilters(form);
    };
    const send = (e: Event) => {
      const field = e.target;
      if (field instanceof HTMLSelectElement) submitFilters(form);
      if (field instanceof HTMLInputElement && field.type === "date") {
        window.clearTimeout(pending);
        pending = wholeDate(field.value) ? window.setTimeout(sendDate, DATE_PAUSE) : undefined;
      }
    };
    const leave = (e: FocusEvent) => {
      if (pending !== undefined && e.target instanceof HTMLInputElement && e.target.type === "date" && wholeDate(e.target.value)) sendDate();
    };
    // An empty filter stays out of the address (no `type=` for « Toutes »).
    const trim = (e: FormDataEvent) => {
      for (const [name, value] of [...e.formData.entries()]) if (value === "") e.formData.delete(name);
    };
    form.addEventListener("change", send);
    form.addEventListener("focusout", leave);
    form.addEventListener("formdata", trim);
    return () => {
      window.clearTimeout(pending);
      form.removeEventListener("change", send);
      form.removeEventListener("focusout", leave);
      form.removeEventListener("formdata", trim);
    };
  }, []);
  return <span ref={mark} hidden />;
}

/** How long a date waits for the next digit before it applies. */
const DATE_PAUSE = 800;

/** Empty (the filter removed), or a year a member would mean. */
function wholeDate(value: string) {
  return value === "" || Number(value.slice(0, 4)) >= 1900;
}

/** Sends a filter form, the live search's text with it. */
export function submitFilters(form: HTMLFormElement) {
  const typed = form.ownerDocument.querySelector<HTMLInputElement>(".live-search input[name=q]");
  const q = form.querySelector<HTMLInputElement>("input[type=hidden][name=q]");
  if (typed && q) q.value = typed.value.trim();
  form.requestSubmit();
}
