"use client";
/* Private uploads served through a signed redirect; next/image optimisation does not apply. */
/* eslint-disable @next/next/no-img-element */
import { useState, useTransition } from "react";
import { deleteUpload, setUploadStatus } from "./actions";
import { TZ } from "@/lib/tz";

export type Up = { id: string; pathname: string; content_type: string; size: number; caption: string | null; from_label: string | null; status: string; created_at: string };
const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;
const when = (d: string) => new Date(d).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function Review({ rows, tab }: { rows: Up[]; tab: string }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const toggle = (id: string) => { const n = new Set(sel); if (n.has(id)) n.delete(id); else n.add(id); setSel(n); };
  const act = (ids: string[], s: "approved" | "hidden" | "review") => start(async () => { await setUploadStatus(ids, s); setSel(new Set()); });
  if (!rows.length) return <p className="a-note">Nothing here.</p>;
  return (
    <>
      <div className="a-row-actions u-bulk">
        <label className="a-check"><input type="checkbox" checked={sel.size === rows.length} onChange={() => setSel(sel.size === rows.length ? new Set() : new Set(rows.map((r) => r.id)))} /> Select all</label>
        {sel.size > 0 && <>
          {tab !== "approved" && <button className="a-btn" disabled={pending} onClick={() => act([...sel], "approved")}>Approve {sel.size}</button>}
          {tab !== "hidden" && <button className="a-btn ghost" disabled={pending} onClick={() => act([...sel], "hidden")}>Hide {sel.size}</button>}
        </>}
        {pending && <span className="a-note">Saving…</span>}
      </div>
      <div className="u-grid">
        {rows.map((u) => (
          <figure key={u.id} className={sel.has(u.id) ? "on" : ""}>
            <label className="u-pick"><input type="checkbox" checked={sel.has(u.id)} onChange={() => toggle(u.id)} aria-label="Select" /></label>
            {u.content_type.startsWith("video/")
              ? <video src={`/files/${u.pathname}`} controls playsInline preload="metadata" />
              : <img src={`/files/${u.pathname}`} alt={u.caption ?? ""} loading="lazy" />}
            <figcaption>
              <b>{u.from_label ?? "Guest"}</b>{u.caption && <> &middot; {u.caption}</>}
              <small>{when(u.created_at)} &middot; {mb(u.size)}</small>
              <span className="a-row-actions">
                {tab !== "approved" && <button className="a-link" disabled={pending} onClick={() => act([u.id], "approved")}>Approve</button>}
                {tab !== "hidden" && <button className="a-link" disabled={pending} onClick={() => act([u.id], "hidden")}>Hide</button>}
                {tab !== "review" && <button className="a-link" disabled={pending} onClick={() => act([u.id], "review")}>Back to review</button>}
                <a className="a-link" href={`/files/${u.pathname}`} target="_blank" rel="noopener" download>Download</a>
                <button className="a-link danger" disabled={pending} onClick={() => { if (confirm("Delete this file permanently? The guest will no longer see it either.")) start(() => deleteUpload(u.id)); }}>Delete</button>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}
