"use client";
import { courseRule, type MenuChoice, type MenuConfig } from "@/lib/menu";

/** One person's menu: a group per course, with the course's own rule (choose one, exactly two, up to three...). */
export function MenuPicker({ menu, choice, onChange, onError, idSuffix }: {
  menu: MenuConfig; choice: MenuChoice; onChange: (next: MenuChoice) => void; onError: (msg: string) => void; idSuffix: string;
}) {
  const toggle = (key: string, item: string, max: number) => {
    const cur = choice[key] ?? [];
    let next: string[];
    if (cur.includes(item)) next = cur.filter((x) => x !== item);
    else if (max === 1) next = [item];
    else if (cur.length >= max) return onError(`Up to ${max} here, please. Untick one to swap.`);
    else next = [...cur, item];
    onError(""); onChange({ ...choice, [key]: next });
  };
  return (
    <>
      {menu.courses.map((c) => (
        <fieldset className="g-group" key={c.key}><legend>{c.label} <small>{courseRule(c).toLowerCase()}</small></legend>
          {c.options.map((x) => (
            <label key={x} className="g-opt">
              <input type={c.max === 1 && c.min === 1 ? "radio" : "checkbox"} name={`${c.key}${idSuffix}`} checked={(choice[c.key] ?? []).includes(x)} onChange={() => toggle(c.key, x, c.max)} />{x}
            </label>
          ))}
        </fieldset>
      ))}
    </>
  );
}
