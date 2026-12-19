"use client";

import { useState } from "react";

/** A panel whose content shows once its title is pressed (not a <details>: its hidden content would still take room). */
export function Disclosure({
  title,
  open: initial = false,
  className = "panel",
  label,
  children,
}: {
  title: React.ReactNode;
  open?: boolean;
  className?: string;
  /** The panel's name for assistive technologies, when the title alone isn't one. */
  label?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(initial);
  return (
    <section className={`${className} disclosure`} aria-label={label}>
      <button className="link-button disclosure-toggle" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {title}
      </button>
      {open && <div className="disclosure-body">{children}</div>}
    </section>
  );
}
