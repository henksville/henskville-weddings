import { fmtDue, mealChangeWindow } from "./deadline";
import type { Settings } from "./settings-core";

/** This site's meal-change window: only when the menu is on (Signature) and the couple allows changes. */
export function mealWindow(s: Settings, today?: string) {
  const days = s.menu.enabled && s.menu.courses.length ? s.mealChange.days : 0;
  const w = mealChangeWindow(days, s.firstEvent.slice(0, 10), today);
  return { ...w, untilText: w.until ? fmtDue(w.until) : "" };
}
