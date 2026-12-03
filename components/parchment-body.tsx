"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

/**
 * A parchment's text, rolled up past a maximum height (`.parchment-body.rolled`
 * in the CSS); a button under it unrolls the rest. Short texts show no button.
 */
export function ParchmentBody({ text, title }: { text: string; title: string }) {
  const body = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [unrolled, setUnrolled] = useState(false);

  useLayoutEffect(() => {
    const el = body.current;
    if (!el || unrolled) return;
    const measure = () => setOverflows(el.scrollHeight - el.clientHeight > 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, unrolled]);

  return (
    <>
      <div ref={body} className={`parchment-body${unrolled ? "" : " rolled"}${overflows && !unrolled ? " cut" : ""}`}>
        {text}
      </div>
      {(overflows || unrolled) && (
        <button
          type="button"
          className="parchment-unroll"
          aria-expanded={unrolled}
          aria-label={`${unrolled ? "Enrouler" : "Dérouler"} « ${title} »`}
          onClick={() => setUnrolled(!unrolled)}
        >
          {unrolled ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {unrolled ? "Enrouler" : "Dérouler"}
        </button>
      )}
    </>
  );
}
