// The couple's monogram inside a crest (Royal Crest design direction). Colours come from the theme.
export function Crest({ monogram, size = 64 }: { monogram: string; size?: number }) {
  const text = monogram.replace(/\s+/g, "");
  const fs = text.length <= 3 ? 24 : text.length <= 5 ? 19 : 14;
  return (
    <svg className="g-crest" viewBox="0 0 70 84" width={size} height={size * 1.2} role="img" aria-label={`Crest of ${monogram}`}>
      <path d="M35 3 L65 12 V42 C65 62 50 75 35 81 C20 75 5 62 5 42 V12 Z" fill="var(--c-primary)" stroke="var(--c-accent)" strokeWidth="3" />
      <path d="M35 9 L59 16 V42 C59 58 47 69 35 74 C23 69 11 58 11 42 V16 Z" fill="none" stroke="var(--c-accent)" strokeWidth="1" />
      <text x="35" y="49" textAnchor="middle" fontSize={fs} fill="var(--c-accent)" style={{ fontFamily: "var(--font-display), serif", letterSpacing: ".04em" }}>{text}</text>
    </svg>
  );
}
