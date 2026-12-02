import Link from "next/link";
import type { CSSProperties } from "react";

/**
 * The charts of the Semaines page, drawn in plain HTML and CSS: bars over the
 * weeks (one measure each, the week looked at highlighted, each bar a link to
 * its week) and bars per member (their values written beside them).
 */

export type WeekBar = { monday: string; label: string; value: number; title: string; href: string };

/** One measure over the weeks, oldest first; a negative value goes below the zero line. */
export function WeekBars({ bars, selected, name }: { bars: WeekBar[]; selected: string; name: string }) {
  const top = Math.max(0, ...bars.map((b) => b.value));
  const bottom = Math.max(0, ...bars.map((b) => -b.value));
  const range = top + bottom || 1;
  const zero = (bottom / range) * 100;
  return (
    <div className="week-bars" role="list" aria-label={name}>
      {bars.map((b) => {
        const height = (Math.abs(b.value) / range) * 100;
        const style: CSSProperties =
          b.value >= 0 ? { bottom: `${zero}%`, height: `${height}%` } : { bottom: `${zero - height}%`, height: `${height}%` };
        return (
          <Link
            key={b.monday}
            role="listitem"
            href={b.href}
            className={`week-bar${b.monday === selected ? " is-selected" : ""}`}
            title={b.title}
            aria-label={b.title}
            aria-current={b.monday === selected ? "true" : undefined}
          >
            <span className="week-bar-plot">
              {bottom > 0 && <span className="week-bar-zero" style={{ bottom: `${zero}%` }} />}
              {b.value !== 0 && <span className={`week-bar-fill${b.value < 0 ? " is-negative" : ""}`} style={style} />}
            </span>
            <span className="week-bar-label">{b.label}</span>
          </Link>
        );
      })}
    </div>
  );
}

export type PersonBar = {
  key: number;
  name: string;
  href: string;
  /** Segments side by side on one bar, each with its kind of fill. */
  segments: { value: number; kind: "blue" | "blue-striped" | "gold" }[];
  text: string;
};

/** One row per member: name and figures on a line, their bar below, all bars on one scale. */
export function PersonBars({ rows, name }: { rows: PersonBar[][]; name: string }) {
  const max = Math.max(1, ...rows.flat().map((bar) => bar.segments.reduce((sum, s) => sum + s.value, 0)));
  return (
    <ul className="person-bars" aria-label={name}>
      {rows.map((bars) => (
        <li key={bars[0].key}>
          <div className="person-bar-head">
            <Link href={bars[0].href}>{bars[0].name}</Link>
            <span className="person-bar-text">{bars.map((bar) => bar.text).join(" · ")}</span>
          </div>
          {bars.map((bar, i) => (
            <div className="person-bar" key={i}>
              {bar.segments
                .filter((s) => s.value > 0)
                .map((s, j) => (
                  <span key={j} className={`person-bar-fill is-${s.kind}`} style={{ width: `${(s.value / max) * 100}%` }} />
                ))}
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}

/** The key of a chart with several kinds of fill. */
export function ChartLegend({ items }: { items: { kind: PersonBar["segments"][number]["kind"]; label: string }[] }) {
  return (
    <ul className="chart-legend">
      {items.map((item) => (
        <li key={item.label}>
          <span className={`chart-swatch is-${item.kind}`} aria-hidden="true" /> {item.label}
        </li>
      ))}
    </ul>
  );
}
