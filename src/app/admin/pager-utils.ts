export const PER_PAGE_OPTIONS = [25, 50, 100] as const;
export type PerPage = (typeof PER_PAGE_OPTIONS)[number];

export const clampPerPage = (v: unknown): PerPage => {
  const n = Number(v);
  return (PER_PAGE_OPTIONS as readonly number[]).includes(n) ? (n as PerPage) : 25;
};

export const clampPage = (v: unknown, pages: number) => Math.min(Math.max(1, Number(v) || 1), Math.max(1, pages));
