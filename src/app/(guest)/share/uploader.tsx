"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { uploadError } from "@/lib/upload-rules";
import { devUpload, newUploadPath, recordUpload, removeMyUpload } from "./actions";

type Item = { name: string; pct: number; state: "waiting" | "uploading" | "done" | "error"; msg?: string };

export function Uploader({ couple }: { couple: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const set = (i: number, patch: Partial<Item>) => setItems((cur) => cur.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const send = async () => {
    setBusy(true);
    setItems(files.map((f) => ({ name: f.name, pct: 0, state: "waiting" })));
    for (const [i, f] of files.entries()) {
      const type = f.type || (/\.mov$/i.test(f.name) ? "video/quicktime" : /\.heic$/i.test(f.name) ? "image/heic" : "");
      const bad = uploadError(type, f.size);
      if (bad) { set(i, { state: "error", msg: bad }); continue; }
      set(i, { state: "uploading" });
      try {
        const r = await newUploadPath(type, f.size);
        if (r.error || !r.path) { set(i, { state: "error", msg: r.error }); continue; }
        if (r.direct) {
          const { uploadPresigned } = await import("@vercel/blob/client");
          await uploadPresigned(r.path, f, {
            access: "private", handleUploadUrl: "/api/uploads", contentType: type, multipart: f.size > 25 * 1024 * 1024,
            onUploadProgress: ({ percentage }) => set(i, { pct: Math.round(percentage) }),
          });
        } else {
          const fd = new FormData(); fd.append("path", r.path); fd.append("file", f);
          const d = await devUpload(fd);
          if (d.error) throw new Error(d.error);
        }
        const done = await recordUpload(r.path, caption);
        set(i, done.ok ? { state: "done", pct: 100 } : { state: "error", msg: done.error });
      } catch (e) {
        set(i, { state: "error", msg: (e as Error).message.includes("Only confirmed") || (e as Error).message.includes("share up to") ? (e as Error).message : "Upload failed. Please check your connection and try again." });
      }
    }
    setBusy(false); setFiles([]); setCaption("");
    router.refresh();
  };

  return (
    <div className="g-box g-upload">
      <h3>Add photos or videos</h3>
      <label className="g-drop">
        <input type="file" accept="image/*,video/*" multiple disabled={busy} onChange={(e) => { setFiles([...(e.target.files ?? [])]); setItems([]); }} />
        <span>{files.length ? `${files.length} file${files.length > 1 ? "s" : ""} chosen` : "Choose from your phone or computer"}</span>
        <small>On a phone you can also take a photo or record a video. Photos up to 30 MB, videos up to 500 MB.</small>
      </label>
      <div className="g-field"><label htmlFor="cap">Caption (optional)</label>
        <input id="cap" value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} placeholder="Where or when was this?" disabled={busy} /></div>
      <button className="g-btn" disabled={busy || !files.length} onClick={send}>{busy ? "Uploading…" : "Share"}</button>
      {items.length > 0 && (
        <ul className="g-progress">
          {items.map((it, i) => (
            <li key={i} className={it.state}>
              <span>{it.name}</span>
              {it.state === "error" ? <em>{it.msg}</em> : <span className="g-bar"><i style={{ width: `${it.state === "done" ? 100 : it.pct}%` }} /></span>}
              {it.state === "done" && <b>Sent for review</b>}
            </li>
          ))}
        </ul>
      )}
      <p className="g-small">{couple} see everything you share. Once they approve it, it also appears in the shared gallery for other guests.</p>
    </div>
  );
}

export function RemoveButton({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <button className="g-link" disabled={busy} onClick={async () => {
      if (!confirm("Remove this from the wedding website?")) return;
      setBusy(true); await removeMyUpload(id); router.refresh();
    }}>{busy ? "Removing…" : "Remove"}</button>
  );
}
