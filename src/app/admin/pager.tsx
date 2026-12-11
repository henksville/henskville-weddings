"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PER_PAGE_OPTIONS } from "./pager-utils";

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
  return (
    <div className="a-pager">
      <span className="a-note">{total} matching &middot; showing {from}&ndash;{to}</span>
      <div className="a-pager-controls">
        <select aria-label="Guests per page" value={perPage} onChange={(e) => router.push(perPageHrefs[Number(e.target.value)])}>
          {PER_PAGE_OPTIONS.map((n) => <option key={n} value={n}>{n} per page</option>)}
        </select>
        {pageHrefs.length > 1 && (
          <span className="a-tabs">
            {pageHrefs.map((href, i) => <Link key={i} href={href} className={i + 1 === page ? "on" : ""}>{i + 1}</Link>)}
          </span>
        )}
      </div>
    </div>
  );
}
