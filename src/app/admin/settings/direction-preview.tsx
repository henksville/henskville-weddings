import { DIRECTIONS, hasCrest, type Direction, type DirectionId } from "@/lib/directions";
import { DEFAULT_SETTINGS, THEME_PRESETS, themeVars, type Settings } from "@/lib/settings-core";

type Theme = Settings["theme"];
import { Crest } from "@/app/(guest)/crest";

/** A small sample invitation drawn in one design direction, using that direction's own suggested colours and fonts. */
export function DirectionPreview({ id, names, monogram, theme }: { id: DirectionId; names: string; monogram: string; theme: Theme }) {
  const dir: Direction = DIRECTIONS[id];
  const p = dir.preset ? THEME_PRESETS[dir.preset] : null;
  // Classic has no suggested palette: show it in the client's current colours.
  const sample: Theme = { ...DEFAULT_SETTINGS.theme, ...theme, direction: id, ...(p ? { colors: p.colors, fonts: p.fonts } : {}) };
  return (
    <div className="dp" style={themeVars(sample) as React.CSSProperties} aria-hidden>
      <div className="dp-band" />
      <div className="dp-body">
        {hasCrest(id) && <Crest monogram={monogram} size={26} />}
        <div className="dp-eyebrow">You are invited</div>
        <div className="dp-names">{names}</div>
        <div className="dp-rule"><i /></div>
        <div className="dp-row">
          <span className="dp-pic" />
          <span className="dp-card">Details</span>
        </div>
        <span className="dp-btn">Open my invitation</span>
      </div>
    </div>
  );
}
