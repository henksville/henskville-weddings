"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { choiceLines, menuError, type MenuChoice, type MenuConfig } from "@/lib/menu";
import { MenuPicker } from "../../menu-picker";
import { changeMeals } from "../../actions";

/** The party's one meal change: each person's menu (starting from their current choices), then a review. */
export function MealForm({ people, current, menu, until }: { people: { name: string; first: string }[]; current: MenuChoice[]; menu: MenuConfig; until: string }) {
  const [menus, setMenus] = useState<MenuChoice[]>(current);
  const [pi, setPi] = useState(0);
  const [review, setReview] = useState(false);
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState("");
  const [s, act, pending] = useActionState(changeMeals, undefined);
  const two = people.length > 1;
  const go = (fn: () => void) => { setErr(""); fn(); window.scrollTo({ top: 0 }); };

  if (review) return (
    <form action={act} className="g-card">
      <p className="eyebrow">Your one change</p>
      <h1>Please review your new choices</h1>
      {people.map((p, i) => (
        <div className="g-sum" key={p.name}><h3>{p.name}</h3>
          <p>{choiceLines(menu, menus[i]).map(([label, v]) => <span key={label}>{label}: {v}<br /></span>)}</p></div>
      ))}
      <label className="g-opt"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
        I understand this is our one meal change{two ? " for all of us" : ""}. After this, our choices are final.</label>
      <input type="hidden" name="menus" value={JSON.stringify(menus)} />
      {(err || s?.error) && <p className="g-err" role="alert">{err || s?.error}</p>}
      <div className="g-row"><button type="button" className="g-btn ghost" onClick={() => go(() => { setReview(false); setPi(people.length - 1); })}>Back</button>
        <button className="g-btn" disabled={pending} onClick={(e) => { if (!sure) { e.preventDefault(); setErr("Please tick the box to confirm."); } }}>{pending ? "Saving…" : "Save our new choices"}</button></div>
    </form>
  );

  return (
    <div className="g-card">
      <p className="eyebrow">{menu.title}</p>
      <h1>Change the menu for {people[pi].first}{two && <small> ({pi + 1} of {people.length})</small>}</h1>
      <p className="g-small">You can change your choices once, until {until}. {two ? "This one change covers everyone in your party." : ""}</p>
      <MenuPicker menu={menu} choice={menus[pi]} idSuffix={String(pi)} onError={setErr} onChange={(next) => setMenus(menus.map((x, i) => (i === pi ? next : x)))} />
      {err && <p className="g-err" role="alert">{err}</p>}
      <div className="g-row">
        {pi > 0
          ? <button type="button" className="g-btn ghost" onClick={() => go(() => setPi(pi - 1))}>Back</button>
          : <Link className="g-btn ghost" href="/reservation">Cancel</Link>}
        <button type="button" className="g-btn" onClick={() => {
          const e = menuError(menu, menus[pi]); if (e) return setErr(e);
          go(() => (pi < people.length - 1 ? setPi(pi + 1) : setReview(true)));
        }}>Continue</button>
      </div>
    </div>
  );
}
