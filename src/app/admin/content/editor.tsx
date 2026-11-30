"use client";
/* Admin previews of private uploads; next/image optimisation does not apply to these. */
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import type { SiteContent, PartyMember, Palette, Chapter } from "@/lib/content-defaults";
import { mapLink, roman } from "@/lib/content-defaults";
import { saveSiteContent, uploadContentImage } from "./actions";

const TABS = [
  ["party", "Bridal party"], ["story", "Our story"], ["venues", "Events & venues"], ["stay", "Hotels & travel"],
  ["todo", "Things to do"], ["attire", "Days, colors & dress code"], ["photos", "Photo galleries"], ["gifts", "Registry & gifts"],
] as const;
type Tab = (typeof TABS)[number][0];
const uid = () => Math.random().toString(36).slice(2, 10);
const paras = (s: string) => s.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
const joinParas = (a: string[]) => a.join("\n\n");

/** Shrinks a photo in the browser before upload, so phones' 10 MB pictures become ~300 KB. */
export function shrink(file: File, max: number): Promise<Blob> {
  return new Promise((ok, no) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob((b) => (b ? ok(b) : no(new Error("Could not read that image."))), "image/jpeg", 0.85);
    };
    img.onerror = () => no(new Error("That file could not be read as an image. Try a JPEG or PNG."));
    img.src = u;
  });
}

export function ContentEditor({ initial, isOwner, listName }: { initial: SiteContent; isOwner: boolean; listName: string | null }) {
  const [c, setC] = useState<SiteContent>(initial);
  const [tab, setTab] = useState<Tab>("party");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const up = (f: (d: SiteContent) => void) => { const d = structuredClone(c); f(d); setC(d); setDirty(true); setMsg({}); };
  const save = async () => {
    setBusy(true);
    const r = await saveSiteContent(JSON.stringify(c));
    setBusy(false);
    if (r.ok) { setDirty(false); setMsg({ ok: "Saved. Guests now see these changes." }); } else setMsg({ err: r.error });
  };
  const upload = async (file: File, max: number): Promise<string | null> => {
    setBusy(true); setMsg({});
    try {
      const fd = new FormData();
      fd.append("file", new File([await shrink(file, max)], "photo.jpg", { type: "image/jpeg" }));
      const r = await uploadContentImage(fd);
      if (r.error) { setMsg({ err: r.error }); return null; }
      return r.url!;
    } catch (e) { setMsg({ err: (e as Error).message }); return null; } finally { setBusy(false); }
  };

  return (
    <div className="a-panel">
      <div className="a-tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="c-body">
        {tab === "party" && <PartyTab c={c} up={up} upload={upload} />}
        {tab === "story" && <StoryTab c={c} up={up} />}
        {tab === "venues" && <VenuesTab c={c} up={up} listName={listName} />}
        {tab === "stay" && <StayTab c={c} up={up} />}
        {tab === "todo" && <TodoTab c={c} up={up} />}
        {tab === "attire" && <AttireTab c={c} up={up} upload={upload} />}
        {tab === "photos" && <PhotosTab c={c} up={up} upload={upload} />}
        {tab === "gifts" && <GiftsTab c={c} up={up} upload={upload} isOwner={isOwner} />}
      </div>
      <div className="c-save">
        <button className="a-btn" onClick={save} disabled={busy || !dirty}>{busy ? "Working…" : dirty ? "Save changes" : "All changes saved"}</button>
        {msg.ok && <span className="a-ok">{msg.ok}</span>}
        {msg.err && <span className="a-err" role="alert">{msg.err}</span>}
      </div>
    </div>
  );
}

type P = { c: SiteContent; up: (f: (d: SiteContent) => void) => void };
type U = { upload: (f: File, max: number) => Promise<string | null> };

const Field = ({ label, value, onChange, area, type = "text", placeholder }: { label: string; value: string; onChange: (v: string) => void; area?: number; type?: string; placeholder?: string }) => (
  <label className="c-field"><span>{label}</span>
    {area ? <textarea rows={area} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      : <input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
  </label>
);
const Del = ({ onClick, what = "this" }: { onClick: () => void; what?: string }) => (
  <button className="a-link danger" onClick={() => { if (confirm(`Delete ${what}?`)) onClick(); }}>Delete</button>
);
function PhotoPick({ label, onFile }: { label: string; onFile: (f: File) => void }) {
  return <label className="a-btn ghost c-pick">{label}<input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} /></label>;
}
const MapCheck = ({ name, address }: { name: string; address: string }) => address ? <a className="g-map" href={mapLink(name, address)} target="_blank" rel="noopener noreferrer">Check on Google Maps</a> : null;

function PartyTab({ c, up, upload }: P & U) {
  const list = (k: "bridesmaids" | "groomsmen", label: string) => (
    <>
      <h3>{label} <small>({c.party[k].length})</small></h3>
      <div className="c-people">
        {c.party[k].map((m: PartyMember, i) => (
          <div className="c-person" key={m.id}>
            <div className="c-photo">{m.photo ? <img src={m.photo} alt="" /> : <span>No photo</span>}</div>
            <div className="c-person-f">
              <Field label="Name" value={m.name} onChange={(v) => up((d) => { d.party[k][i].name = v; })} />
              <Field label="Role" value={m.role} onChange={(v) => up((d) => { d.party[k][i].role = v; })} />
              <div className="a-row-actions">
                <PhotoPick label={m.photo ? "Replace photo" : "Upload photo"} onFile={async (f) => { const u = await upload(f, 900); if (u) up((d) => { d.party[k][i].photo = u; }); }} />
                {m.photo && <button className="a-link" onClick={() => up((d) => { d.party[k][i].photo = ""; })}>Remove photo</button>}
                <button className="a-link" disabled={i === 0} onClick={() => up((d) => { const a = d.party[k]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; })} aria-label="Move up">&uarr;</button>
                <button className="a-link" disabled={i === c.party[k].length - 1} onClick={() => up((d) => { const a = d.party[k]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; })} aria-label="Move down">&darr;</button>
                <Del what={m.name || "this person"} onClick={() => up((d) => { d.party[k].splice(i, 1); })} />
              </div>
            </div>
          </div>
        ))}
      </div>
      <button className="a-btn ghost" onClick={() => up((d) => { d.party[k].push({ id: uid(), name: "", role: k === "bridesmaids" ? "Bridesmaid" : "Groomsman", photo: "" }); })}>+ Add {k === "bridesmaids" ? "a bridesmaid" : "a groomsman"}</button>
    </>
  );
  return (
    <>
      <div className="c-grid">
        <Field label="First group heading" value={c.party.headings[0]} onChange={(v) => up((d) => { d.party.headings[0] = v; })} />
        <Field label="Second group heading" value={c.party.headings[1]} onChange={(v) => up((d) => { d.party.headings[1] = v; })} />
      </div>
      {list("bridesmaids", c.party.headings[0] || "First group")}<hr />{list("groomsmen", c.party.headings[1] || "Second group")}
    </>
  );
}

function StoryTab({ c, up }: P) {
  const s = c.story;
  return (
    <>
      <p className="a-note">Leave a blank line between paragraphs.</p>
      <Field label="Home page tagline (one line each)" area={2} value={c.home.tagline} onChange={(v) => up((d) => { d.home.tagline = v; })} />
      <Field label="Story title" value={s.title} onChange={(v) => up((d) => { d.story.title = v; })} />
      <Field label="Our story" area={14} value={joinParas(s.intro)} onChange={(v) => up((d) => { d.story.intro = paras(v); })} />
      <Field label="Proposal heading" value={s.proposalTitle} onChange={(v) => up((d) => { d.story.proposalTitle = v; })} />
      <Field label="The proposal" area={6} value={joinParas(s.proposal)} onChange={(v) => up((d) => { d.story.proposal = paras(v); })} />
      <Field label="Closing" area={6} value={joinParas(s.closing)} onChange={(v) => up((d) => { d.story.closing = paras(v); })} />
      <Field label="Customs heading" value={c.traditions.title} onChange={(v) => up((d) => { d.traditions.title = v; })} placeholder="e.g. Our cultural wedding customs" />
      <Field label="Wedding customs (shown on The Celebration when filled in)" area={6} value={joinParas(c.traditions.text)} onChange={(v) => up((d) => { d.traditions.text = paras(v); })} placeholder="Describe any traditions in your own words, with the spelling and pronunciation you prefer." />
    </>
  );
}

function VenuesTab({ c, up, listName }: P & { listName: string | null }) {
  const days = Math.max(4, ...c.venues.map((v) => Number(v.chapter) || 1));
  return (
    <>
      {c.venues.map((v, i) => (
        <div className="c-row" key={v.id}>
          <div className="c-grid">
            <Field label="Event" value={v.title} onChange={(x) => up((d) => { d.venues[i].title = x; })} />
            <label className="c-field"><span>Chapter (day)</span>
              <select value={v.chapter} onChange={(e) => up((d) => { d.venues[i].chapter = Number(e.target.value) || 1; })}>
                {Array.from({ length: days }, (_, k) => <option key={k} value={k + 1}>Chapter {roman(k + 1)}</option>)}</select></label>
            <Field label="Date" value={v.date} onChange={(x) => up((d) => { d.venues[i].date = x; })} placeholder="Saturday, September 18, 2027" />
            <Field label="Time" value={v.time} onChange={(x) => up((d) => { d.venues[i].time = x; })} placeholder="5:00 PM" />
            <Field label="Venue" value={v.name} onChange={(x) => up((d) => { d.venues[i].name = x; })} />
            <Field label="Address" value={v.address} onChange={(x) => up((d) => { d.venues[i].address = x; })} />
          </div>
          {listName && <label className="a-check"><input type="checkbox" checked={!!v.restricted} onChange={(e) => up((d) => { d.venues[i].restricted = e.target.checked; })} />
            Only for guests invited to the {listName.toLowerCase()} (hidden from everyone else)</label>}
          <div className="a-row-actions"><MapCheck name={v.name} address={v.address} /><Del what="this event" onClick={() => up((d) => { d.venues.splice(i, 1); })} /></div>
        </div>
      ))}
      <p className="a-note">Events with the same chapter number are shown together as one day. Set the colors and dress code for each chapter under &ldquo;Days, colors &amp; dress code&rdquo;.</p>
      <button className="a-btn ghost" onClick={() => up((d) => { d.venues.push({ id: uid(), chapter: d.venues.at(-1)?.chapter ?? 1, title: "", date: "", time: "", name: "", address: "" }); })}>+ Add an event</button>
    </>
  );
}

function StayTab({ c, up }: P) {
  const t = c.travel;
  return (
    <>
      <h3>Air travel</h3>
      <div className="c-grid">
        <Field label="Airport" value={t.airport} onChange={(x) => up((d) => { d.travel.airport = x; })} />
        <Field label="Airport address" value={t.airportAddress} onChange={(x) => up((d) => { d.travel.airportAddress = x; })} />
      </div>
      <Field label="Travel notes (flights, parking, rides)" area={3} value={t.notes} onChange={(x) => up((d) => { d.travel.notes = x; })} />
      <hr /><h3>Hotel suggestions</h3>
      {c.hotels.map((h, i) => (
        <div className="c-row" key={h.id}>
          <div className="c-grid">
            <Field label="Hotel" value={h.name} onChange={(x) => up((d) => { d.hotels[i].name = x; })} />
            <Field label="Address" value={h.address} onChange={(x) => up((d) => { d.hotels[i].address = x; })} />
            <Field label="Booking link" type="url" value={h.link} onChange={(x) => up((d) => { d.hotels[i].link = x; })} placeholder="https://" />
            <Field label="Note (rate, group code, distance)" value={h.note} onChange={(x) => up((d) => { d.hotels[i].note = x; })} />
          </div>
          <div className="a-row-actions"><MapCheck name={h.name} address={h.address} /><Del what="this hotel" onClick={() => up((d) => { d.hotels.splice(i, 1); })} /></div>
        </div>
      ))}
      <button className="a-btn ghost" onClick={() => up((d) => { d.hotels.push({ id: uid(), name: "", address: "", link: "", note: "" }); })}>+ Add a hotel</button>
    </>
  );
}

function TodoTab({ c, up }: P) {
  return (
    <>
      {c.todo.map((t, i) => (
        <div className="c-row" key={t.id}>
          <div className="c-grid">
            <Field label="Activity or event" value={t.title} onChange={(x) => up((d) => { d.todo[i].title = x; })} />
            <Field label="When" value={t.when} onChange={(x) => up((d) => { d.todo[i].when = x; })} placeholder="e.g. Friday morning" />
            <Field label="Address" value={t.address} onChange={(x) => up((d) => { d.todo[i].address = x; })} />
            <Field label="Website or tickets" type="url" value={t.link} onChange={(x) => up((d) => { d.todo[i].link = x; })} placeholder="https://" />
          </div>
          <Field label="Description" area={2} value={t.note} onChange={(x) => up((d) => { d.todo[i].note = x; })} />
          <div className="a-row-actions"><MapCheck name={t.title} address={t.address} /><Del what="this suggestion" onClick={() => up((d) => { d.todo.splice(i, 1); })} /></div>
        </div>
      ))}
      <button className="a-btn ghost" onClick={() => up((d) => { d.todo.push({ id: uid(), title: "", when: "", address: "", link: "", note: "" }); })}>+ Add a suggestion</button>
    </>
  );
}

function AttireTab({ c, up, upload }: P & U) {
  const used = [...new Set(c.venues.map((v) => Number(v.chapter) || 1))].sort((a, b) => a - b);
  const idx = (d: SiteContent, n: number) => {
    let k = d.chapters.findIndex((x) => x.n === n);
    if (k < 0) { d.chapters.push({ n, dress: "", groups: [], board: "", image: "" }); k = d.chapters.length - 1; }
    return k;
  };
  const ch = (n: number): Chapter => c.chapters.find((x) => x.n === n) ?? { n, dress: "", groups: [], board: "", image: "" };
  const event = (n: number) => {
    const a = ch(n);
    const titles = c.venues.filter((v) => (Number(v.chapter) || 1) === n).map((v) => v.title).join(", ");
    return (
      <div key={n}>
        <h3>Chapter {roman(n)} <small>{titles}</small></h3>
        <Field label="Dress code" area={2} value={a.dress} onChange={(x) => up((d) => { d.chapters[idx(d, n)].dress = x; })} />
        {a.groups.map((g: Palette, gi: number) => (
          <div className="c-row" key={gi}>
            <Field label="Palette name" value={g.title} onChange={(x) => up((d) => { d.chapters[idx(d, n)].groups[gi].title = x; })} />
            <div className="c-colors">
              {g.colors.map(([nm, h], ci) => (
                <span className="c-color" key={ci}>
                  <input type="color" value={h} aria-label={`Color for ${nm}`} onChange={(e) => up((d) => { d.chapters[idx(d, n)].groups[gi].colors[ci][1] = e.target.value; })} />
                  <input value={nm} aria-label="Color name" onChange={(e) => up((d) => { d.chapters[idx(d, n)].groups[gi].colors[ci][0] = e.target.value; })} />
                  <button className="a-link danger" aria-label={`Remove ${nm}`} onClick={() => up((d) => { d.chapters[idx(d, n)].groups[gi].colors.splice(ci, 1); })}>&times;</button>
                </span>
              ))}
              <button className="a-link" onClick={() => up((d) => { d.chapters[idx(d, n)].groups[gi].colors.push(["New color", "#888888"]); })}>+ Color</button>
            </div>
            <Del what="this palette" onClick={() => up((d) => { d.chapters[idx(d, n)].groups.splice(gi, 1); })} />
          </div>
        ))}
        <div className="a-row-actions">
          <button className="a-btn ghost" onClick={() => up((d) => { d.chapters[idx(d, n)].groups.push({ title: "New palette", colors: [] }); })}>+ Add a palette</button>
          <PhotoPick label={a.board ? "Replace color board image" : "Upload a color board image"} onFile={async (f) => { const u = await upload(f, 1600); if (u) up((d) => { d.chapters[idx(d, n)].board = u; }); }} />
          {a.board && <button className="a-link" onClick={() => up((d) => { d.chapters[idx(d, n)].board = ""; })}>Remove board</button>}
          <PhotoPick label={a.image ? "Replace home page photo" : "Home page photo for this day"} onFile={async (f) => { const u = await upload(f, 1400); if (u) up((d) => { d.chapters[idx(d, n)].image = u; }); }} />
          {a.image && <button className="a-link" onClick={() => up((d) => { d.chapters[idx(d, n)].image = ""; })}>Remove photo</button>}
        </div>
      </div>
    );
  };
  return <>{used.map((n, i) => <div key={n}>{i > 0 && <hr />}{event(n)}</div>)}</>;
}

function PhotosTab({ c, up, upload }: P & U) {
  const gallery = (k: "story" | "celebration", label: string) => (
    <>
      <h3>{label} <small>({c.galleries[k].length})</small></h3>
      <div className="c-people">
        {c.galleries[k].map((src, i) => (
          <div className="c-person" key={src + i}>
            <div className="c-photo"><img src={src} alt="" /></div>
            <div className="a-row-actions">
              <button className="a-link" disabled={i === 0} onClick={() => up((d) => { const a = d.galleries[k]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; })} aria-label="Move up">&uarr;</button>
              <button className="a-link" disabled={i === c.galleries[k].length - 1} onClick={() => up((d) => { const a = d.galleries[k]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; })} aria-label="Move down">&darr;</button>
              <Del what="this photo" onClick={() => up((d) => { d.galleries[k].splice(i, 1); })} />
            </div>
          </div>
        ))}
      </div>
      <label className="a-btn ghost c-pick">+ Add photos<input type="file" accept="image/*" multiple hidden onChange={async (e) => {
        const files = [...(e.target.files ?? [])]; e.target.value = "";
        // Upload them all first, then add them in one change (each change starts from the same saved state).
        const urls: string[] = [];
        for (const f of files.slice(0, 40)) { const u = await upload(f, 1800); if (u) urls.push(u); }
        if (urls.length) up((d) => { d.galleries[k].push(...urls); });
      }} /></label>
    </>
  );
  return <>{gallery("story", "Our story gallery")}<hr />{gallery("celebration", "Celebration gallery")}</>;
}

function GiftsTab({ c, up, upload, isOwner }: P & U & { isOwner: boolean }) {
  const g = c.gifts;
  const pay = (k: "zelle" | "venmo" | "cashapp", name: string) => (
    <div className="c-person" key={k}>
      <div className="c-photo square">{g[k].qr ? <img src={g[k].qr} alt="" /> : <span>No QR</span>}</div>
      <div className="c-person-f">
        <h3>{name}</h3>
        <Field label="Handle, phone or email shown to guests" value={g[k].handle} onChange={(x) => up((d) => { d.gifts[k].handle = x; })} placeholder={k === "cashapp" ? "$cashtag" : ""} />
        {isOwner && <div className="a-row-actions">
          <PhotoPick label={g[k].qr ? "Replace QR code" : "Upload QR code"} onFile={async (f) => { const u = await upload(f, 800); if (u) up((d) => { d.gifts[k].qr = u; }); }} />
          {g[k].qr && <button className="a-link" onClick={() => up((d) => { d.gifts[k].qr = ""; })}>Remove QR</button>}
        </div>}
      </div>
    </div>
  );
  return (
    <fieldset disabled={!isOwner} className="c-fieldset">
      {!isOwner && <p className="a-warn">Only Owners can change where gifts are sent. You can view these details.</p>}
      <Field label="Message at the top of With Love" area={3} value={g.message} onChange={(x) => up((d) => { d.gifts.message = x; })} />
      <Field label="Amazon registry link" type="url" value={g.amazon} onChange={(x) => up((d) => { d.gifts.amazon = x; })} placeholder="https://www.amazon.com/wedding/..." />
      <hr />
      <div className="c-people">{pay("zelle", "Zelle")}{pay("venmo", "Venmo")}{pay("cashapp", "Cash App")}</div>
      <p className="a-note">Card gifts through Stripe will be added here once your Stripe account is ready.</p>
    </fieldset>
  );
}
