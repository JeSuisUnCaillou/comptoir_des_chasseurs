import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/link";
import { Fragment, type ReactNode } from "react";
import { pageCount, pageItems, PAGE_SIZE } from "@/lib/pagination";

/** Where a page number leads: a URL (server-paginated list) or a click (list paged in the browser). */
type Target = { href: string } | { onClick: () => void };

/**
 * The bar of a paginated list: « Précédent », the page numbers (with
 * ellipses past 7 pages), « Suivant », and under them the page and count.
 */
export function PageNav({
  current,
  pages,
  label,
  summary,
  target,
}: {
  current: number;
  pages: number;
  label: string;
  summary: ReactNode;
  target: (page: number) => Target;
}) {
  const go = (page: number, className: string, children: ReactNode, extra: { rel?: string; "aria-label"?: string }) => {
    const to = target(page);
    return "href" in to ? (
      <Link className={className} href={to.href} {...extra}>
        {children}
      </Link>
    ) : (
      <button className={className} type="button" onClick={to.onClick} aria-label={extra["aria-label"]}>
        {children}
      </button>
    );
  };
  // A missing arrow keeps its place, so the numbers don't move from page to page.
  const off = (children: ReactNode) => (
    <span className="btn btn-small btn-ghost pagination-off" aria-hidden="true">
      {children}
    </span>
  );
  const previous = (
    <>
      <ChevronLeft size={14} /> <span className="pagination-word">Précédent</span>
    </>
  );
  const next = (
    <>
      <span className="pagination-word">Suivant</span> <ChevronRight size={14} />
    </>
  );
  return (
    <nav className="pagination" aria-label={label}>
      <div className="pagination-pages">
        {current > 1 ? go(current - 1, "btn btn-small btn-ghost", previous, { rel: "prev" }) : off(previous)}
        {pageItems(current, pages).map((item, i) =>
          item === "gap" ? (
            <span key={`gap-${i}`} className="pagination-gap" aria-hidden="true">
              …
            </span>
          ) : item === current ? (
            <span key={item} className="btn btn-small pagination-number pagination-current" aria-current="page">
              {item}
            </span>
          ) : (
            <Fragment key={item}>
              {go(item, "btn btn-small btn-ghost pagination-number", item, { "aria-label": `Page ${item}` })}
            </Fragment>
          ),
        )}
        {current < pages ? go(current + 1, "btn btn-small btn-ghost", next, { rel: "next" }) : off(next)}
      </div>
      <span className="small muted">{summary}</span>
    </nav>
  );
}

/**
 * Pagination of a server-paginated list. Other query parameters (filters)
 * are kept; `name` lets two lists on one page page separately.
 */
export function Pagination({
  page,
  total,
  path,
  params = {},
  name = "page",
  size = PAGE_SIZE,
  label = "Pagination",
  noun = "ligne",
}: {
  page: number;
  total: number;
  path: string;
  params?: Record<string, string | undefined>;
  name?: string;
  size?: number;
  label?: string;
  /** What is counted, in the singular ("ligne", "annonce"). */
  noun?: string;
}) {
  const pages = pageCount(total, size);
  if (pages <= 1) return null;
  const href = (p: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
    if (p > 1) query.set(name, String(p));
    const qs = query.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const current = Math.min(page, pages);
  return (
    <PageNav
      current={current}
      pages={pages}
      label={label}
      target={(p) => ({ href: href(p) })}
      summary={`Page ${current} sur ${pages} · ${total} ${noun}${total > 1 ? "s" : ""}`}
    />
  );
}
