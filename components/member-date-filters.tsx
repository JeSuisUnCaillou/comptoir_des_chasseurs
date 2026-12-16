import Link from "next/link";
import type { ReactNode } from "react";
import { MemberFilterField } from "@/components/member-filter-field";

/**
 * The GET form of a filtered list: the page's own fields (`children`), then
 * the member field (left out without `members`) and the date-range fields,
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
  children?: ReactNode;
}) {
  const filtered = reset && Object.values(filters).some(Boolean);
  return (
    // Keyed on the filters so the reset link resets the fields, which keep their value across client navigation.
    <form key={JSON.stringify(filters)} className="inline-form filters" method="get" action={path} aria-label={label}>
      {children}
      {members && (
        <>
          <label className="small muted" htmlFor="f-employe">
            Employé
          </label>
          <MemberFilterField members={members} employe={employe} />
        </>
      )}
      <label className="small muted" htmlFor="f-du">
        Du
      </label>
      <input id="f-du" name="du" type="date" defaultValue={du ?? ""} />
      <label className="small muted" htmlFor="f-au">
        Au
      </label>
      <input id="f-au" name="au" type="date" defaultValue={au ?? ""} />
      <button className="btn btn-small" type="submit">
        Filtrer
      </button>
      {filtered && (
        <Link className="btn btn-small btn-ghost" href={path}>
          {resetLabel}
        </Link>
      )}
    </form>
  );
}
