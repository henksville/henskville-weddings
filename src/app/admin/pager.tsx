"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PER_PAGE_OPTIONS, pageItems } from "./pager-utils";

/**
 * Page-size dropdown and numbered page links, right-aligned above a URL-driven, server-paged list.
 * Hrefs are computed server-side and passed in as plain strings: a function prop can't cross from a
 * Server Component into this Client Component.
 */
export function Pager({ page, perPage, total, perPageHrefs, pageHrefs }: {
  page: number; perPage: number; total: number; perPageHrefs: Record<number, string>; pageHrefs: string[];
}) {
  const router = useRouter();
  if (total === 0) return null;
  const from = (page - 1) * perPage + 1, to = Math.min(total, page * perPage);
  const pages = pageHrefs.length;
  const atFirst = page <= 1, atLast = page >= pages;
  const step = (href: string, label: string, disabled: boolean, text: string) =>
    disabled ? <span className="a-pager-arrow disabled" aria-hidden="true">{text}</span>
      : <Link href={href} aria-label={label} className="a-pager-arrow">{text}</Link>;
  return (
    <div className="a-pager">
      <span className="a-note">{total} matching &middot; showing {from}&ndash;{to}</span>
      <div className="a-pager-controls">
        <select aria-label="Guests per page" value={perPage} onChange={(e) => router.push(perPageHrefs[Number(e.target.value)])}>
          {PER_PAGE_OPTIONS.map((n) => <option key={n} value={n}>{n} per page</option>)}
        </select>
        {pages > 1 && (
          <span className="a-tabs">
            {step(pageHrefs[0], "First page", atFirst, "«")}
            {step(pageHrefs[Math.max(0, page - 2)], "Previous page", atFirst, "‹")}
            {pageItems(page, pages).map((it, i) => it === "…"
              ? <span key={`e${i}`} className="a-pager-ellipsis">&hellip;</span>
              : <Link key={it} href={pageHrefs[it - 1]} className={it === page ? "on" : ""}>{it}</Link>)}
            {step(pageHrefs[Math.min(pages - 1, page)], "Next page", atLast, "›")}
            {step(pageHrefs[pages - 1], "Last page", atLast, "»")}
          </span>
        )}
      </div>
    </div>
  );
}
