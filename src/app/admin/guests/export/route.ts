import { q } from "@/lib/db";
import { audit, currentAdmin } from "@/lib/auth";
import { revealPw } from "@/lib/guests";

// CSV of every party with its password, for printing invitation cards. Owners and Admins only.
export async function GET() {
  const me = await currentAdmin("full");
  if (!me || me.role === "planner") return new Response("Not allowed", { status: 403 });
  const rows = await q<{ label: string; names: string; email: string | null; phone: string | null; address: string | null; status: string; pw_enc: string }>(
    `SELECT p.label, string_agg(trim(m.title || ' ' || m.first_name || ' ' || m.last_name), '; ' ORDER BY m.position) AS names,
            p.email, p.phone, p.address, p.status, p.pw_enc
       FROM parties p LEFT JOIN party_members m ON m.party_id=p.id GROUP BY p.id ORDER BY p.label`);
  const cell = (v: string | null) => {
    const s = (v ?? "").replace(/"/g, '""');
    return /^[=+\-@]/.test(s) ? `"'${s}"` : `"${s}"`; // stop spreadsheet formula injection
  };
  const lines = [["Party", "People", "Email", "Phone", "Address", "Status", "Password"].join(",")];
  for (const r of rows) lines.push([r.label, r.names, r.email, r.phone, r.address, r.status, revealPw(r.pw_enc)].map(cell).join(","));
  await audit(me, "guests.exported", { count: rows.length });
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="guest-passwords.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
