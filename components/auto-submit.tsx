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
    const send = (e: Event) => {
      const field = e.target as HTMLElement;
      if (field instanceof HTMLSelectElement || (field instanceof HTMLInputElement && field.type === "date")) submitFilters(form);
    };
    // An empty filter stays out of the address (no `type=` for « Toutes »).
    const trim = (e: FormDataEvent) => {
      for (const [name, value] of [...e.formData.entries()]) if (value === "") e.formData.delete(name);
    };
    form.addEventListener("change", send);
    form.addEventListener("formdata", trim);
    return () => {
      form.removeEventListener("change", send);
      form.removeEventListener("formdata", trim);
    };
  }, []);
  return <span ref={mark} hidden />;
}

/** Sends a filter form, the live search's text with it. */
export function submitFilters(form: HTMLFormElement) {
  const typed = form.ownerDocument.querySelector<HTMLInputElement>(".live-search input[name=q]");
  const q = form.querySelector<HTMLInputElement>("input[type=hidden][name=q]");
  if (typed && q) q.value = typed.value.trim();
  form.requestSubmit();
}
