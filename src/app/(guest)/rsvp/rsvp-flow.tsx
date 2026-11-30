"use client";
import { useActionState, useState } from "react";
import { choiceLines, courseRule, emptyChoice, menuError, type MenuChoice, type MenuConfig } from "@/lib/menu";
import { addressError, formatAddress, type MailAddress } from "@/lib/address";
import { submitRsvp } from "../actions";

type Person = { name: string; first: string };
type Step = "answer" | "card" | "address" | "menu" | "contact" | "review" | "decline";
/** What this client's site asks for. cards and sms depend on the package; contact is who guests ask for help. */
export type RsvpOptions = { couple: string; contact: string; adultsOnly: boolean; menu: MenuConfig; cards: boolean; sms: boolean; smsOk: boolean };

export function RsvpFlow({ people, phone, email, address, hasAddress, due, opts }: { people: Person[]; phone: string; email: string; address: MailAddress; hasAddress: boolean; due: string; opts: RsvpOptions }) {
  const two = people.length > 1;
  const menuOn = opts.menu.enabled && opts.menu.courses.length > 0;
  const [step, setStep] = useState<Step>("answer");
  const [card, setCard] = useState<boolean | null>(null);
  const [mail, setMail] = useState<MailAddress>(address);
  const [attending, setAttending] = useState<boolean | null>(null);
  const [by, setBy] = useState(people[0].name);
  const [menus, setMenus] = useState<MenuChoice[]>(people.map(() => emptyChoice(opts.menu)));
  const [pi, setPi] = useState(0);
  const [contact, setContact] = useState({ phone, email, note: "", smsOk: opts.smsOk });
  const [final, setFinal] = useState(false);
  const [err, setErr] = useState("");
  const [s, act, pending] = useActionState(submitRsvp, undefined);

  const go = (next: Step) => { setErr(""); setStep(next); window.scrollTo({ top: 0 }); };
  const afterCard = (): Step => (menuOn ? "menu" : "contact");
  const beforeContact = () => { if (menuOn) { setPi(people.length - 1); go("menu"); } else go(opts.cards ? (card ? "address" : "card") : "answer"); };
  const m = menus[pi];
  const toggle = (key: string, item: string, max: number) => {
    const cur = m[key] ?? [];
    let next: string[];
    if (cur.includes(item)) next = cur.filter((x) => x !== item);
    else if (max === 1) next = [item];
    else if (cur.length >= max) return setErr(`Up to ${max} here, please. Untick one to swap.`);
    else next = [...cur, item];
    setErr(""); setMenus(menus.map((x, i) => (i === pi ? { ...x, [key]: next } : x)));
  };
  const payload = JSON.stringify({ attending, by, menus: menuOn ? menus : [], ...contact, smsOk: opts.sms && contact.smsOk, card: opts.cards ? card : null, mail: card ? mail : null });
  const af = (k: keyof MailAddress, label: string, auto: string, extra: { required?: boolean; half?: boolean } = {}) => (
    <div className={`g-field${extra.half ? " half" : ""}`}><label htmlFor={`a-${k}`}>{label}{!extra.required && <small> (optional)</small>}</label>
      <input id={`a-${k}`} autoComplete={auto} value={mail[k]} onChange={(e) => setMail({ ...mail, [k]: e.target.value })} /></div>
  );
  const who = two ? (
    <div className="g-field"><label htmlFor="by">Who is replying?</label>
      <select id="by" value={by} onChange={(e) => setBy(e.target.value)}>{people.map((p) => <option key={p.name}>{p.name}</option>)}</select></div>
  ) : null;

  return (
    <div className="g-card">
      {step === "answer" && (
        <>
          <p className="eyebrow">You are invited</p>
          <h1>Welcome, {people.map((p) => p.first).join(" & ")}</h1>
          <p>Before you enter our website, please let us know if you will be joining us.{two && <> <b>This reply is for both of you.</b> Whoever confirms does so for you together.</>}</p>
          {due && <p className="g-due">Kindly reply by <b>{due}</b>.</p>}
          {opts.adultsOnly && <p className="g-adults"><b>Adults only.</b> Our celebration is for adults; we kindly ask that no children attend any of the events.</p>}
          <p className="g-small">You can reply once. If anything changes later, please contact {opts.contact} directly.</p>
          <div className="g-choice">
            <button type="button" className={attending === true ? "on" : ""} onClick={() => setAttending(true)}>Joyfully accept{two ? " for both of us" : ""}</button>
            <button type="button" className={attending === false ? "on" : ""} onClick={() => setAttending(false)}>Regretfully decline</button>
          </div>
          {err && <p className="g-err">{err}</p>}
          <button className="g-btn" onClick={() => attending === null ? setErr("Please choose one.") : go(attending ? (opts.cards ? "card" : afterCard()) : "decline")}>Continue</button>
        </>
      )}

      {step === "card" && (
        <>
          <p className="eyebrow">A keepsake</p>
          <h1>Would you like a printed invitation?</h1>
          <p>We would be happy to mail {two ? "you both" : "you"} a printed invitation card, for the fridge or a frame. It is entirely optional; everything you need is on this website.</p>
          <div className="g-choice">
            <button type="button" className={card === true ? "on" : ""} onClick={() => { setCard(true); setErr(""); }}>Yes, please mail me one</button>
            <button type="button" className={card === false ? "on" : ""} onClick={() => { setCard(false); setErr(""); }}>No thanks, digital is fine</button>
          </div>
          {err && <p className="g-err">{err}</p>}
          <div className="g-row"><button type="button" className="g-btn ghost" onClick={() => go("answer")}>Back</button>
            <button type="button" className="g-btn" onClick={() => card === null ? setErr("Please choose one.") : go(card ? "address" : afterCard())}>Continue</button></div>
        </>
      )}

      {step === "address" && (
        <>
          <p className="eyebrow">Your printed invitation</p>
          <h1>{hasAddress ? "Is this still your mailing address?" : "Where should we mail it?"}</h1>
          <p className="g-small">{hasAddress ? "This is the address we have for you. Please check it and correct anything that has changed." : "Please enter the address where you would like to receive your card."}</p>
          <div className="g-addr">
            {af("line1", "Street address", "address-line1", { required: true })}
            {af("line2", "Apartment, suite or unit", "address-line2")}
            {af("city", "City", "address-level2", { required: true })}
            {af("state", "State", "address-level1", { required: true, half: true })}
            {af("zip", "ZIP code", "postal-code", { required: true, half: true })}
            {af("country", "Country", "country-name", { required: true })}
          </div>
          {err && <p className="g-err" role="alert">{err}</p>}
          <div className="g-row"><button type="button" className="g-btn ghost" onClick={() => go("card")}>Back</button>
            <button type="button" className="g-btn" onClick={() => { const e = addressError(mail); if (e) return setErr(e); setPi(0); go(afterCard()); }}>Continue</button></div>
        </>
      )}

      {step === "decline" && (
        <form action={act}>
          <p className="eyebrow">We will miss you</p>
          <h1>Thank you for letting us know</h1>
          <p>You will be missed. You are still welcome to visit the With Love page.</p>
          {who}
          <div className="g-field"><label htmlFor="note">A note for {opts.couple} (optional)</label>
            <textarea id="note" rows={3} value={contact.note} onChange={(e) => setContact({ ...contact, note: e.target.value })} /></div>
          <input type="hidden" name="payload" value={payload} />
          {s?.error && <p className="g-err">{s.error}</p>}
          <div className="g-row"><button type="button" className="g-btn ghost" onClick={() => go("answer")}>Back</button>
            <button className="g-btn" disabled={pending}>{pending ? "Sending…" : "Confirm we cannot attend"}</button></div>
        </form>
      )}

      {step === "menu" && menuOn && (
        <>
          <p className="eyebrow">{opts.menu.title}</p>
          <h1>Menu for {people[pi].first}{two && <small> ({pi + 1} of {people.length})</small>}</h1>
          <p className="g-small">Choose once. Choices cannot be changed after you confirm.</p>
          {opts.menu.courses.map((c) => (
            <fieldset className="g-group" key={c.key}><legend>{c.label} <small>{courseRule(c).toLowerCase()}</small></legend>
              {c.options.map((x) => (
                <label key={x} className="g-opt">
                  <input type={c.max === 1 && c.min === 1 ? "radio" : "checkbox"} name={`${c.key}${pi}`} checked={(m[c.key] ?? []).includes(x)} onChange={() => toggle(c.key, x, c.max)} />{x}
                </label>
              ))}
            </fieldset>
          ))}
          {err && <p className="g-err" role="alert">{err}</p>}
          <div className="g-row">
            <button type="button" className="g-btn ghost" onClick={() => (pi > 0 ? (setPi(pi - 1), go("menu")) : go(opts.cards ? (card ? "address" : "card") : "answer"))}>Back</button>
            <button type="button" className="g-btn" onClick={() => {
              const e = menuError(opts.menu, m); if (e) return setErr(e);
              if (pi < people.length - 1) { setPi(pi + 1); go("menu"); } else go("contact");
            }}>Continue</button>
          </div>
        </>
      )}

      {step === "contact" && (
        <>
          <p className="eyebrow">Keeping in touch</p>
          <h1>Your contact details</h1>
          <p className="g-small">Please confirm or correct where we should send wedding updates.</p>
          <div className="g-field"><label htmlFor="ph">Mobile phone</label>
            <input id="ph" type="tel" autoComplete="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></div>
          {opts.sms && <label className="g-opt"><input type="checkbox" checked={contact.smsOk} onChange={(e) => setContact({ ...contact, smsOk: e.target.checked })} />
            Text me reminders and updates about the wedding. Msg &amp; data rates may apply; reply STOP to opt out.</label>}
          <div className="g-field"><label htmlFor="em">Email</label>
            <input id="em" type="email" autoComplete="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} /></div>
          <div className="g-field"><label htmlFor="nt">Allergies or a note for the couple (optional)</label>
            <textarea id="nt" rows={3} value={contact.note} onChange={(e) => setContact({ ...contact, note: e.target.value })} /></div>
          {err && <p className="g-err">{err}</p>}
          <div className="g-row"><button type="button" className="g-btn ghost" onClick={beforeContact}>Back</button>
            <button type="button" className="g-btn" onClick={() => (!contact.phone.trim() && !contact.email.trim() ? setErr("Please give a mobile number or an email.") : go("review"))}>Review</button></div>
        </>
      )}

      {step === "review" && (
        <form action={act}>
          <p className="eyebrow">Almost done</p>
          <h1>Please review your reply</h1>
          <p>Attending: <b>{two ? "both of you" : "yes"}</b></p>
          {menuOn && people.map((p, i) => (
            <div className="g-sum" key={p.name}><h3>{p.name}</h3>
              <p>{choiceLines(opts.menu, menus[i]).map(([label, v]) => <span key={label}>{label}: {v}<br /></span>)}</p></div>
          ))}
          <p className="g-small">{[contact.phone, contact.email].filter(Boolean).join(" · ")}{opts.sms && contact.phone && contact.smsOk ? " · texts on" : ""}</p>
          {opts.cards && <div className="g-sum"><h3>Printed invitation</h3>
            {card ? <p>Yes, mail it to:<br /><span className="g-pre">{formatAddress(mail)}</span></p> : <p>No thanks, digital only.</p>}</div>}
          {who}
          <label className="g-opt"><input type="checkbox" checked={final} onChange={(e) => setFinal(e.target.checked)} />
            I understand this reply{menuOn ? " and menu are" : " is"} final, and that only {opts.contact} can reopen it.</label>
          <input type="hidden" name="payload" value={payload} />
          {(err || s?.error) && <p className="g-err" role="alert">{err || s?.error}</p>}
          <div className="g-row"><button type="button" className="g-btn ghost" onClick={() => go("contact")}>Back</button>
            <button className="g-btn" disabled={pending} onClick={(e) => { if (!final) { e.preventDefault(); setErr("Please tick the box to confirm."); } }}>{pending ? "Confirming…" : "Confirm reservation"}</button></div>
        </form>
      )}
    </div>
  );
}
