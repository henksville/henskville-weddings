"use client";
import { useTransition } from "react";
import { setCardGeneral, setMailed } from "./actions";

/** A plain GET form to the download route, so the browser saves the file directly. */
export function CardDownload({ id, all }: { id?: string; all?: boolean }) {
  return (
    <form action="/admin/cards/file" method="get" className="c-dl">
      {id && <input type="hidden" name="id" value={id} />}
      {all ? (
        <>
          <select name="set" aria-label="Which cards" defaultValue="to-mail">
            <option value="to-mail">Cards not mailed yet</option>
            <option value="requested">Every requested card</option>
          </select>
          <input type="hidden" name="format" value="pdf" />
        </>
      ) : (
        <select name="format" aria-label="File type" defaultValue="pdf">
          <option value="pdf">PDF (best for printing)</option>
          <option value="png">Image (PNG, 300 dpi)</option>
        </select>
      )}
      <label className="a-check"><input type="checkbox" name="pw" value="1" /> Print {all ? "each guest's" : "their"} password on the card</label>
      <button className="a-btn">{all ? "Download as one PDF" : "Download card"}</button>
    </form>
  );
}

export function MailedButton({ ids, mailed, label }: { ids: string[]; mailed: boolean; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className={mailed ? "a-btn ghost" : "a-btn"} disabled={pending || !ids.length}
      onClick={() => start(() => setMailed(ids, !mailed))}>
      {pending ? "Saving…" : label ?? (mailed ? "Mark as not mailed" : "Mark as mailed")}
    </button>
  );
}

/** Downloads the one general card: no name, repeated for a print run. */
export function GeneralDownload({ restrictedName }: { restrictedName?: string }) {
  return (
    <form action="/admin/cards/file" method="get" className="c-dl">
      <input type="hidden" name="general" value="1" />
      {restrictedName && (
        <select name="events" aria-label="Events on the card" defaultValue="main">
          <option value="main">Events for everyone (without {restrictedName})</option>
          <option value="all">Every event</option>
        </select>
      )}
      <select name="format" aria-label="File type" defaultValue="pdf">
        <option value="pdf">PDF (best for printing)</option>
        <option value="png">Image (PNG, 300 dpi)</option>
      </select>
      <label className="a-check">Copies (PDF) <input type="number" name="copies" min={1} max={500} defaultValue={1} style={{ width: "5rem" }} /></label>
      <button className="a-btn">Download general card</button>
    </form>
  );
}

export function CardTypeButton({ ids, general, label }: { ids: string[]; general: boolean; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="a-btn ghost" disabled={pending || !ids.length}
      onClick={() => start(() => setCardGeneral(ids, general))}>
      {pending ? "Saving…" : label ?? (general ? "Use general card" : "Use personalised card")}
    </button>
  );
}
