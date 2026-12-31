import Link from "@/components/link";
import type { ReactNode } from "react";
import { MemberFilterField } from "@/components/member-filter-field";

/**
 * The GET form of a filtered list: the page's own fields (`children`), then
 * the member field (left out without `members`), the week field (`week`, a
 * WeekPicker, left out without it) and the date-range fields,
 * "Filtrer", and a link back to `path` (`resetLabel`) once something is
 * filtered, unless `reset` is false. `filters` holds every current filter value.
 */
export function MemberDateFilters({
  path,
  label,
  filters,
  members,
  employe,
  du,
  au,
  resetLabel = "Tout afficher",
  reset = true,
  week,
  grid = false,
  children,
}: {
  path: string;
  label: string;
  filters: Record<string, string | undefined>;
  members?: { id: number; name: string }[];
  employe?: string;
  du?: string;
  au?: string;
  resetLabel?: string;
  reset?: boolean;
  week?: ReactNode;
  /** Many fields: a grid, each label above its field. */
  grid?: boolean;
  children?: ReactNode;
}) {
  const filtered = reset && Object.values(filters).some(Boolean);
  return (
    // Keyed on the filters so the reset link resets the fields, which keep their value across client navigation.
    <form key={JSON.stringify(filters)} className={`inline-form filters${grid ? " filters-grid" : ""}`} method="get" action={path} aria-label={label}>
      {children}
      {members && (
        <span className="filter-pair">
          <label className="small muted" htmlFor="f-employe">
            Employé
          </label>
          <MemberFilterField members={members} employe={employe} />
        </span>
      )}
      {week && (
        // The label stays by its long field when the line wraps.
        <span className="filter-pair">
          <label className="small muted" htmlFor="f-semaine">
            Semaine
          </label>
          {week}
        </span>
      )}
      {/* Each label stays by its field when the line wraps. */}
      <span className="filter-pair">
        <label className="small muted" htmlFor="f-du">
          Du
        </label>
        <input id="f-du" name="du" type="date" defaultValue={du ?? ""} />
      </span>
      <span className="filter-pair">
        <label className="small muted" htmlFor="f-au">
          Au
        </label>
        <input id="f-au" name="au" type="date" defaultValue={au ?? ""} />
      </span>
      <span className="filter-buttons">
        <button className="btn btn-small" type="submit">
          Filtrer
        </button>
        {filtered && (
          <Link className="btn btn-small btn-ghost" href={path}>
            {resetLabel}
          </Link>
        )}
      </span>
    </form>
  );
}
