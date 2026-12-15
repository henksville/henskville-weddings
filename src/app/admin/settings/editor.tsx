"use client";
import { addDays, fmtDue } from "@/lib/deadline";
import { useEffect, useState } from "react";
import {
  COLOR_LABELS, FONT_PAIRS, GUEST_PAGES, IMAGE_LABELS, THEME_PRESETS, cleanMealDays, photoBg, themeVars,
  type Colors, type FontPair, type Settings, type ThemeImages,
} from "@/lib/settings-core";
import { DIRECTIONS, DIRECTION_IDS, type Direction } from "@/lib/directions";
import { DirectionPreview } from "./direction-preview";
import { MENU_PRESETS, courseRule, type Course } from "@/lib/menu";
import { shrink } from "../content/editor";
import { uploadContentImage } from "../content/actions";
import { saveSiteSettings } from "./actions";

const TABS = [["couple", "Couple & dates"], ["pages", "Website pages"], ["menu", "Menu"], ["theme", "Look & feel"]] as const;
type Tab = (typeof TABS)[number][0];

const Field = ({ label, value, onChange, type = "text", placeholder, hint }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string; hint?: string }) => (
  <label className="c-field"><span>{label}</span>
    <input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    {hint && <small className="a-note">{hint}</small>}
  </label>
);

export function SettingsEditor({ initial, canTheme, menuLocked, chosen, menuFeature, sharePage }: { initial: Settings; canTheme: boolean; menuLocked: boolean; chosen: number; menuFeature: boolean; sharePage: boolean }) {
  const [s, setS] = useState<Settings>(initial);
  const [tab, setTab] = useState<Tab>("couple");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Each change builds on the latest settings, so quick edits never overwrite each other.
  const up = (f: (d: Settings) => void) => { setS((prev) => { const d = structuredClone(prev); f(d); return d; }); setDirty(true); setMsg({}); };
  const save = async () => {
    setBusy(true);
    const r = await saveSiteSettings(JSON.stringify(s));
    setBusy(false);
    if (r.ok) { setDirty(false); setMsg({ ok: "Saved." }); } else setMsg({ err: r.error });
  };

  return (
    <div className="a-panel">
      <div className="a-tabs">{TABS.filter(([k]) => k !== "menu" || menuFeature).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="c-body">
        {tab === "couple" && <CoupleTab s={s} up={up} />}
        {tab === "pages" && <PagesTab s={s} up={up} sharePage={sharePage} />}
        {tab === "menu" && menuFeature && <MenuTab s={s} up={up} locked={menuLocked} chosen={chosen} />}
        {tab === "theme" && <ThemeTab s={s} up={up} canTheme={canTheme} setMsg={setMsg} setBusy={setBusy} />}
      </div>
      <div className="c-save">
        <button className="a-btn" onClick={save} disabled={busy || !dirty}>{busy ? "Working…" : dirty ? "Save changes" : "All changes saved"}</button>
        {msg.ok && <span className="a-ok">{msg.ok}</span>}
        {msg.err && <span className="a-err" role="alert">{msg.err}</span>}
      </div>
    </div>
  );
}

type P = { s: Settings; up: (f: (d: Settings) => void) => void };

function CoupleTab({ s, up }: P) {
  return (
    <>
      <h3>The couple</h3>
      <div className="c-grid">
        <Field label="Names as shown" value={s.couple.names} onChange={(v) => up((d) => { d.couple.names = v; })} placeholder="Ada & Tobi" />
        <Field label="Monogram" value={s.couple.monogram} onChange={(v) => up((d) => { d.couple.monogram = v; })} placeholder="A & T" />
        <Field label="First full name (printed card)" value={s.couple.partner1} onChange={(v) => up((d) => { d.couple.partner1 = v; })} />
        <Field label="Second full name (printed card)" value={s.couple.partner2} onChange={(v) => up((d) => { d.couple.partner2 = v; })} />
        <Field label="Who guests should contact" value={s.couple.contact} onChange={(v) => up((d) => { d.couple.contact = v; })} placeholder="Ada or Tobi" hint="Used in sentences like “please contact Ada or Tobi”." />
        <Field label="Contact email" type="email" value={s.contactEmail} onChange={(v) => up((d) => { d.contactEmail = v; })} />
      </div>
      <hr /><h3>Dates and place</h3>
      <div className="c-grid">
        <Field label="Dates as shown" value={s.when} onChange={(v) => up((d) => { d.when = v; })} placeholder="September 18–19, 2027" />
        <Field label="City as shown" value={s.where} onChange={(v) => up((d) => { d.where = v; })} placeholder="Kansas City" />
        <Field label="City and state (printed card)" value={s.cityState} onChange={(v) => up((d) => { d.cityState = v; })} placeholder="Kansas City, MO" />
        <Field label="First event starts (countdown)" type="datetime-local" value={s.firstEvent.slice(0, 16)}
          onChange={(v) => up((d) => { d.firstEvent = v ? `${v}:00${s.firstEvent.slice(19) || "-05:00"}` : d.firstEvent; })} hint="Local time of the wedding." />
        <Field label="Guests can sign in until" type="date" value={s.accessEnds} onChange={(v) => up((d) => { d.accessEnds = v; })} hint="Usually a week after the wedding." />
        <Field label="Website address" value={s.domain} onChange={(v) => up((d) => { d.domain = v; })} placeholder="ournames.com" />
      </div>
      <hr /><h3>Guests</h3>
      <label className="a-check"><input type="checkbox" checked={s.adultsOnly} onChange={(e) => up((d) => { d.adultsOnly = e.target.checked; })} /> Adults-only celebration (said on invitations, the RSVP and the printed card)</label>
      <label className="a-check"><input type="checkbox" checked={s.restricted.enabled} onChange={(e) => up((d) => { d.restricted.enabled = e.target.checked; })} /> One event is only for some guests (for example the church ceremony)</label>
      {s.restricted.enabled && (
        <div className="c-grid">
          <Field label="Name of that event" value={s.restricted.name} onChange={(v) => up((d) => { d.restricted.name = v; })} placeholder="Church ceremony" />
          <Field label="Seats (0 = no limit)" type="number" value={String(s.restricted.limit)} onChange={(v) => up((d) => { d.restricted.limit = Number(v) || 0; })} />
        </div>
      )}
      <p className="a-note">Mark which events are restricted under Site content &rarr; Events &amp; venues, and which guests are invited on Guests &amp; RSVPs.</p>
      <hr /><h3>Text messages</h3>
      <Field label="Text program name" value={s.smsProgram} onChange={(v) => up((d) => { d.smsProgram = v; })} hint="Shown on the SMS terms page." />
    </>
  );
}

/** The guest website's menu: rename any item, hide optional pages. */
function PagesTab({ s, up, sharePage }: P & { sharePage: boolean }) {
  return (
    <>
      <h3>Your website&rsquo;s menu</h3>
      <p className="a-note">Rename the pages in your guests&rsquo; menu, or hide ones you don&rsquo;t need. Leave a name blank to use the standard one. Home, The Celebration, With Love and Your Reservation are always shown because guests need them.</p>
      <div className="c-pages">
        {GUEST_PAGES.filter((p) => p.path !== "/share" || sharePage).map((p) => {
          const hidden = s.nav.hidden.includes(p.path);
          return (
            <div key={p.path} className="c-page-row">
              <Field label={p.label} value={s.nav.labels[p.path] ?? ""} placeholder={p.label}
                onChange={(v) => up((d) => { if (v.trim()) d.nav.labels[p.path] = v.slice(0, 40); else delete d.nav.labels[p.path]; })} />
              {p.fixed ? <small className="a-note">Always shown</small> : (
                <label className="a-check"><input type="checkbox" checked={!hidden}
                  onChange={(e) => up((d) => { d.nav.hidden = e.target.checked ? d.nav.hidden.filter((h) => h !== p.path) : [...d.nav.hidden, p.path]; })} /> Show in the menu</label>
              )}
            </div>
          );
        })}
      </div>
      <p className="a-note">A hidden page is only left out of the menu. To change what a page says, use Site content.</p>
    </>
  );
}

function MenuTab({ s, up, locked, chosen }: P & { locked: boolean; chosen: number }) {
  const m = s.menu;
  const setCourse = (i: number, f: (c: Course) => void) => up((d) => { f(d.menu.courses[i]); });
  const wedding = s.firstEvent.slice(0, 10);
  const cut = (days: number) => (/^\d{4}-\d{2}-\d{2}$/.test(wedding) ? fmtDue(addDays(wedding, -days)) : "");
  return (
    <>
    <fieldset disabled={locked} className="c-fieldset">
      {locked && <p className="a-warn">{chosen} guest{chosen === 1 ? " has" : "s have"} already chosen from this menu, so it is locked. Contact Henskville support if it must change.</p>}
      <label className="a-check"><input type="checkbox" checked={m.enabled} onChange={(e) => up((d) => { d.menu.enabled = e.target.checked; })} /> Guests choose their meal when they reply</label>
      {m.enabled && <>
        <div className="a-row-actions">
          <span className="a-note">Start from:</span>
          {Object.entries(MENU_PRESETS).filter(([k]) => k !== "none").map(([k, p]) => (
            <button key={k} className="a-link" onClick={() => { if (confirm(`Replace the menu with “${p.label}”?`)) up((d) => { d.menu = structuredClone(p.menu); }); }}>{p.label}</button>
          ))}
        </div>
        <Field label="Menu title" value={m.title} onChange={(v) => up((d) => { d.menu.title = v; })} placeholder="Reception menu" />
        {m.courses.map((c, i) => (
          <div className="c-row" key={i}>
            <div className="c-grid">
              <Field label="Course" value={c.label} onChange={(v) => setCourse(i, (x) => { x.label = v; })} />
              <Field label="Least choices" type="number" value={String(c.min)} onChange={(v) => setCourse(i, (x) => { x.min = Math.max(0, Number(v) || 0); })} />
              <Field label="Most choices" type="number" value={String(c.max)} onChange={(v) => setCourse(i, (x) => { x.max = Math.max(1, Number(v) || 1); })} />
            </div>
            <label className="c-field"><span>Options, one per line</span>
              <textarea rows={Math.max(3, c.options.length + 1)} value={c.options.join("\n")} onChange={(e) => setCourse(i, (x) => { x.options = e.target.value.split("\n"); })} /></label>
            <p className="a-note">Guests see: {courseRule({ ...c, options: c.options.filter((o) => o.trim()) })}</p>
            <div className="a-row-actions">
              <button className="a-link" disabled={i === 0} onClick={() => up((d) => { const a = d.menu.courses; [a[i - 1], a[i]] = [a[i], a[i - 1]]; })}>&uarr;</button>
              <button className="a-link" disabled={i === m.courses.length - 1} onClick={() => up((d) => { const a = d.menu.courses; [a[i + 1], a[i]] = [a[i], a[i + 1]]; })}>&darr;</button>
              <button className="a-link danger" onClick={() => { if (confirm(`Delete ${c.label || "this course"}?`)) up((d) => { d.menu.courses.splice(i, 1); }); }}>Delete</button>
            </div>
          </div>
        ))}
        {m.courses.length < 8 && <button className="a-btn ghost" onClick={() => up((d) => { d.menu.courses.push({ key: "", label: "New course", options: [], min: 1, max: 1 }); })}>+ Add a course</button>}
      </>}
    </fieldset>
    {m.enabled && (
      <div className="c-row">
        <label className="c-field"><span>Changing a meal after replying</span>
          <select value={s.mealChange.days} onChange={(e) => up((d) => { d.mealChange.days = cleanMealDays(e.target.value); })}>
            <option value={120}>Guests can change their meals once, until 120 days before the wedding{cut(120) ? ` (${cut(120)})` : ""}</option>
            <option value={90}>Guests can change their meals once, until 90 days before the wedding{cut(90) ? ` (${cut(90)})` : ""}</option>
            <option value={0}>No changes: choices are final once they reply</option>
          </select></label>
        <p className="a-note">Counted from the first event&rsquo;s date on the Couple tab. Each party gets one change for everyone in it. You can still reopen anyone&rsquo;s reply from Guests.</p>
      </div>
    )}
    </>
  );
}

function ThemeTab({ s, up, canTheme, setMsg, setBusy }: P & { canTheme: boolean; setMsg: (m: { ok?: string; err?: string }) => void; setBusy: (b: boolean) => void }) {
  const t = s.theme;
  const upload = async (k: keyof ThemeImages, file: File) => {
    setBusy(true); setMsg({});
    try {
      const fd = new FormData();
      fd.append("file", new File([await shrink(file, k === "card" ? 2000 : 2200)], "photo.jpg", { type: "image/jpeg" }));
      const r = await uploadContentImage(fd);
      if (r.error) setMsg({ err: r.error }); else up((d) => { d.theme.images[k] = r.url!; });
    } catch (e) { setMsg({ err: (e as Error).message }); } finally { setBusy(false); }
  };
  return (
    <fieldset disabled={!canTheme} className="c-fieldset">
      {!canTheme && <p className="a-warn">Henskville sets up the look from your inspiration board. Ask us for any change; you can see the current choices here.</p>}
      <div className="t-preview" style={themeVars(t) as React.CSSProperties}>
        <div className="t-preview-mono">{s.couple.monogram}</div>
        <div className="t-preview-names">{s.couple.names}</div>
        <div className="t-preview-date">{s.when} &middot; {s.where}</div>
        <span className="t-preview-btn">Open my invitation</span>
      </div>
      <h3>Design direction</h3>
      <div className="dp-grid" role="group" aria-label="Design direction">
        {DIRECTION_IDS.map((k) => (
          <button key={k} type="button" className="dp-choice" aria-pressed={t.direction === k} onClick={() => up((d) => { d.theme.direction = k; })}>
            <DirectionPreview id={k} names={s.couple.names} monogram={s.couple.monogram} theme={t} />
            <span className="dp-name">{DIRECTIONS[k].label}{t.direction === k ? " (chosen)" : ""}</span>
          </button>
        ))}
      </div>
      <p className="a-note">Each preview uses that direction&rsquo;s suggested colours and fonts. Your own colours stay until you choose to use the suggested ones.</p>
      <p className="a-note">{DIRECTIONS[t.direction].about}</p>
      {(() => { const dir: Direction = DIRECTIONS[t.direction]; const p = dir.preset ? THEME_PRESETS[dir.preset] : null; return p && dir.preset ? (
        <div className="a-row-actions"><button className="a-btn ghost" onClick={() => up((d) => { d.theme.preset = dir.preset!; d.theme.colors = { ...p.colors }; d.theme.fonts = p.fonts; })}>Use this direction&rsquo;s suggested colours and fonts</button></div>
      ) : null; })()}
      <h3>Home page layout</h3>
      <div className="a-row-actions">
        <button type="button" className={t.homeLayout !== "full-bleed" ? "a-btn" : "a-btn ghost"} aria-pressed={t.homeLayout !== "full-bleed"} onClick={() => up((d) => { d.theme.homeLayout = "split"; })}>Split &mdash; photo beside your names</button>
        <button type="button" className={t.homeLayout === "full-bleed" ? "a-btn" : "a-btn ghost"} aria-pressed={t.homeLayout === "full-bleed"} onClick={() => up((d) => { d.theme.homeLayout = "full-bleed"; })}>Full-bleed &mdash; photo fills the screen</button>
      </div>
      <p className="a-note">Full-bleed only changes the top of the home page; the Chapters section below it is never covered by the photo, in either layout.</p>
      <h3>Home page photo</h3>
      <div className="a-row-actions">
        <button type="button" className={t.homePhotoStyle !== "grayscale" ? "a-btn" : "a-btn ghost"} aria-pressed={t.homePhotoStyle !== "grayscale"} onClick={() => up((d) => { d.theme.homePhotoStyle = "color"; })}>Colour</button>
        <button type="button" className={t.homePhotoStyle === "grayscale" ? "a-btn" : "a-btn ghost"} aria-pressed={t.homePhotoStyle === "grayscale"} onClick={() => up((d) => { d.theme.homePhotoStyle = "grayscale"; })}>Black &amp; white</button>
      </div>
      <h3>Theme</h3>
      <div className="a-row-actions">
        {Object.entries(THEME_PRESETS).map(([k, p]) => (
          <button key={k} className={t.preset === k ? "a-btn" : "a-btn ghost"} onClick={() => up((d) => { d.theme.preset = k; d.theme.colors = { ...p.colors }; d.theme.fonts = p.fonts; })}>{p.label}</button>
        ))}
      </div>
      <h3>Colours</h3>
      <div className="c-colors">
        {(Object.keys(COLOR_LABELS) as (keyof Colors)[]).map((k) => (
          <span className="c-color" key={k}>
            <input type="color" value={t.colors[k]} aria-label={COLOR_LABELS[k]} onChange={(e) => up((d) => { d.theme.colors[k] = e.target.value; d.theme.preset = "custom"; })} />
            <small>{COLOR_LABELS[k]}</small>
          </span>
        ))}
      </div>
      <h3>Fonts</h3>
      <select value={t.fonts} onChange={(e) => up((d) => { d.theme.fonts = e.target.value as FontPair; })}>
        {(Object.keys(FONT_PAIRS) as FontPair[]).map((k) => <option key={k} value={k}>{FONT_PAIRS[k].label}</option>)}
      </select>
      <h3>Photos</h3>
      <p className="a-note">Leave a slot empty to show a soft panel in the theme colours. The password page background can be seen before guests sign in.</p>
      <div className="c-people">
        {(Object.keys(IMAGE_LABELS) as (keyof ThemeImages)[]).map((k) => (
          <div className="c-person" key={k}>
            <div className="c-photo" style={{ backgroundImage: photoBg(t.images[k]), backgroundSize: "cover", backgroundPosition: "center" }} />
            <div className="c-person-f">
              <b>{IMAGE_LABELS[k]}</b>
              <div className="a-row-actions">
                <label className="a-btn ghost c-pick">{t.images[k] ? "Replace" : "Upload"}<input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(k, f); }} /></label>
                {t.images[k] && <button className="a-link" onClick={() => up((d) => { d.theme.images[k] = ""; })}>Remove</button>}
              </div>
            </div>
          </div>
        ))}
      </div>
      <h3>Videos</h3>
      <p className="a-note">A link to an .mp4 file (for example in Vercel Blob storage). Leave empty to hide the video button.</p>
      <div className="c-grid">
        <Field label="Save-the-date video" value={s.media.saveTheDate} onChange={(v) => up((d) => { d.media.saveTheDate = v; })} placeholder="https://…/save-the-date.mp4" />
        <Field label="Engagement video" value={s.media.engagement} onChange={(v) => up((d) => { d.media.engagement = v; })} placeholder="https://…/engagement.mp4" />
      </div>
    </fieldset>
  );
}
