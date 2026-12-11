import Link from "next/link";

export const PER_PAGE_OPTIONS = [25, 50, 100] as const;
export type PerPage = (typeof PER_PAGE_OPTIONS)[number];

export const clampPerPage = (v: unknown): PerPage => {
  const n = Number(v);
  return (PER_PAGE_OPTIONS as readonly number[]).includes(n) ? (n as PerPage) : 25;
};

export const clampPage = (v: unknown, pages: number) => Math.min(Math.max(1, Number(v) || 1), Math.max(1, pages));

/** Page-size choice and numbered page links, for a server-rendered, URL-driven list. */
export function Pager({ page, perPage, total, makeHref }: {
  page: number; perPage: number; total: number; makeHref: (patch: { page?: number | ""; perPage?: number }) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (total === 0) return null;
  const from = (page - 1) * perPage + 1, to = Math.min(total, page * perPage);
  return (
    <div className="a-row-actions a-pager">
      <span className="a-note">{total} matching &middot; showing {from}&ndash;{to}</span>
      <span className="a-note">Show</span>
      <span className="a-tabs">
        {PER_PAGE_OPTIONS.map((n) => (
          <Link key={n} href={makeHref({ perPage: n, page: "" })} className={perPage === n ? "on" : ""}>{n}</Link>
        ))}
      </span>
      {pages > 1 && (
        <span className="a-tabs">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <Link key={p} href={makeHref({ page: p })} className={p === page ? "on" : ""}>{p}</Link>
          ))}
        </span>
      )}
    </div>
  );
}
