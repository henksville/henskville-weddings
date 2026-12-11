export const PER_PAGE_OPTIONS = [25, 50, 100] as const;
export type PerPage = (typeof PER_PAGE_OPTIONS)[number];

export const clampPerPage = (v: unknown): PerPage => {
  const n = Number(v);
  return (PER_PAGE_OPTIONS as readonly number[]).includes(n) ? (n as PerPage) : 25;
};

export const clampPage = (v: unknown, pages: number) => Math.min(Math.max(1, Number(v) || 1), Math.max(1, pages));

export type PageItem = number | "…";

/** Page numbers to show around the current page, e.g. 1 … 4 5 6 … 12 — full run when short enough to need no gaps. */
export function pageItems(current: number, total: number, siblings = 1): PageItem[] {
  const edgeCount = siblings * 2 + 3;
  if (total <= edgeCount + 2) return Array.from({ length: total }, (_, i) => i + 1);
  const left = Math.max(current - siblings, 1);
  const right = Math.min(current + siblings, total);
  const showLeftGap = left > 2;
  const showRightGap = right < total - 1;
  if (!showLeftGap && showRightGap) return [...Array.from({ length: edgeCount }, (_, i) => i + 1), "…", total];
  if (showLeftGap && !showRightGap) return [1, "…", ...Array.from({ length: edgeCount }, (_, i) => total - edgeCount + 1 + i)];
  return [1, "…", ...Array.from({ length: right - left + 1 }, (_, i) => left + i), "…", total];
}
