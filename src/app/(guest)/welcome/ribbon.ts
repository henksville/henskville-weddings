// The gold ribbon on the Royal Burgundy envelope. Two strands, each running edge -> knot -> bow loop -> knot -> tail,
// drawn on a canvas. When the seal breaks they part in the middle and fall under gravity like rope (verlet integration).
// Everything is worked out on a 400 x 600 card and scaled to the real size, so it falls the same way on every screen.

type Point = { x: number; y: number; px: number; py: number };
type Strand = { pts: Point[]; knot: number; side: number; held: boolean; twist: number };
type XY = [number, number];

const W = 400, H = 600, WIDTH = 11, SPACING = 5, GRAVITY = 1500, STEP = 1 / 120, FALL_SECONDS = 3;
const DARK = [133, 98, 36], LIGHT = [236, 207, 136];

function curve(a: XY, b: XY, c: XY, d: XY, out: XY[]) {
  for (let i = 1; i <= 40; i++) {
    const t = i / 40, u = 1 - t;
    const at = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
    out.push([at(0), at(1)]);
  }
}

function makeStrand(side: number): Strand {
  const cx = W / 2, cy = H / 2, path: XY[] = [[side < 0 ? -14 : W + 14, cy], [cx, cy]];
  curve([cx, cy], [cx + side * 50, cy - 52], [cx + side * 104, cy - 12], [cx + side * 62, cy + 8], path);
  curve([cx + side * 62, cy + 8], [cx + side * 44, cy + 16], [cx + side * 20, cy + 8], [cx, cy], path);
  curve([cx, cy], [cx + side * 14, cy + 30], [cx + side * 34, cy + 48], [cx + side * 30, cy + 84], path);
  const pts: Point[] = [];
  let carry = 0, knot = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let d = carry;
    for (; d < len; d += SPACING) {
      const x = a[0] + ((b[0] - a[0]) * d) / len, y = a[1] + ((b[1] - a[1]) * d) / len;
      pts.push({ x, y, px: x, py: y });
    }
    carry = d - len;
    if (i === 0) knot = pts.length - 1;
  }
  return { pts, knot, side, held: true, twist: 0 };
}

function link(a: Point, b: Point, rest: number, stiff: number, aFixed: boolean) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001, f = ((d - rest) / d) * stiff;
  if (aFixed) { b.x -= dx * f; b.y -= dy * f; return; }
  a.x += (dx * f) / 2; a.y += (dy * f) / 2; b.x -= (dx * f) / 2; b.y -= (dy * f) / 2;
}

/** Ties the ribbon. `halves` are the two broken pieces of the seal, which ride down on the strands. */
export function tieRibbon(canvas: HTMLCanvasElement, halves: [HTMLElement, HTMLElement]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { snap() {}, stop() {} };
  const strands = [makeStrand(-1), makeStrand(1)];
  let raf = 0, last = 0, acc = 0, time = 0, broken = false, cut = false, scale = 1;

  function step(s: Strand) {
    const p = s.pts, n = p.length;
    if (s.held && time > (s.side < 0 ? 0.62 : 0.74)) s.held = false; // the wrapped ends slip off the envelope
    for (let i = s.held ? 1 : 0; i < n; i++) {
      const q = p[i], vx = (q.x - q.px) * 0.994, vy = (q.y - q.py) * 0.996;
      q.px = q.x; q.py = q.y; q.x += vx; q.y += vy + GRAVITY * STEP * STEP;
    }
    for (let k = 0; k < 24; k++) {
      for (let i = 0; i < n - 1; i++) link(p[i], p[i + 1], SPACING, 1, i === 0 && s.held);
      for (let i = 0; i < n - 3; i++) { // satin resists sharp folds
        const a = p[i], b = p[i + 3];
        if (Math.hypot(b.x - a.x, b.y - a.y) < SPACING * 2.4) link(a, b, SPACING * 2.4, 0.04, i === 0 && s.held);
      }
    }
  }

  function drawStrand(c: CanvasRenderingContext2D, s: Strand) {
    const p = s.pts, n = p.length, L: [number, number, number][] = [], R: XY[] = [];
    for (let i = 0; i < n; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      const turn = Math.cos(s.twist * Math.sin(i * 0.16 + time * 5)), hw = (WIDTH / 2) * (0.35 + 0.65 * Math.abs(turn));
      L.push([p[i].x - (dy / d) * hw, p[i].y + (dx / d) * hw, turn]);
      R.push([p[i].x + (dy / d) * hw, p[i].y - (dx / d) * hw]);
    }
    c.save();
    c.shadowColor = "rgba(0,0,0,.45)"; c.shadowBlur = 5; c.shadowOffsetY = 3;
    c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
    c.strokeStyle = "#7d5d20"; c.lineWidth = WIDTH * 0.6; c.lineJoin = "round"; c.stroke();
    c.restore();
    c.lineWidth = 0.7;
    for (let i = 0; i < n - 1; i++) {
      const light = 0.5 + 0.5 * Math.cos(2 * Math.atan2(p[i + 1].y - p[i].y, p[i + 1].x - p[i].x) - 0.5) * L[i][2];
      c.fillStyle = c.strokeStyle = `rgb(${DARK.map((v, k) => Math.round(v + (LIGHT[k] - v) * light)).join(",")})`;
      c.beginPath(); c.moveTo(L[i][0], L[i][1]); c.lineTo(L[i + 1][0], L[i + 1][1]); c.lineTo(R[i + 1][0], R[i + 1][1]); c.lineTo(R[i][0], R[i][1]);
      c.closePath(); c.fill(); c.stroke();
    }
    c.strokeStyle = "rgba(92,64,16,.55)"; c.lineWidth = 0.8;
    for (const edge of [L, R]) { c.beginPath(); edge.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke(); }
  }

  function draw() {
    ctx!.clearRect(0, 0, W, H);
    if (cut) return;
    strands.forEach((s) => drawStrand(ctx!, s));
    if (!broken) return;
    strands.forEach((s, i) => {
      const k = s.pts[s.knot], a = s.pts[s.knot - 6], angle = Math.atan2(k.y - a.y, k.x - a.x) - (s.side > 0 ? Math.PI : 0);
      halves[i].style.transform = `translate(${k.x * scale}px, ${k.y * scale}px) rotate(${angle}rad)`;
    });
  }

  function fit() {
    const r = Math.min(window.devicePixelRatio || 1, 2);
    scale = canvas.clientWidth / W;
    canvas.width = Math.round(W * scale * r); canvas.height = Math.round(H * scale * r);
    ctx!.setTransform(scale * r, 0, 0, scale * r, 0, 0);
    draw();
  }

  function tick(now: number) {
    acc += Math.min((now - last) / 1000, 0.05); last = now;
    while (acc >= STEP) { acc -= STEP; time += STEP; strands.forEach((s) => { s.twist = Math.min(1.25, time * 2.2); step(s); }); }
    if (time >= FALL_SECONDS) { cut = true; halves.forEach((el) => { el.style.visibility = "hidden"; }); draw(); return; }
    draw();
    raf = requestAnimationFrame(tick);
  }

  const watch = new ResizeObserver(fit);
  watch.observe(canvas);
  fit();

  return {
    snap() {
      if (broken) return;
      broken = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { cut = true; draw(); return; }
      halves.forEach((el) => { el.style.visibility = "visible"; });
      // Tension released: both sides recoil away from the break.
      strands.forEach((s) => s.pts.forEach((p, i) => { const t = Math.max(0, 1 - Math.abs(i - s.knot) / 30); p.px = p.x - s.side * 1.6 * t; p.py = p.y + 1.3 * t; }));
      draw();
      last = performance.now(); raf = requestAnimationFrame(tick);
    },
    stop() { cancelAnimationFrame(raf); watch.disconnect(); },
  };
}
