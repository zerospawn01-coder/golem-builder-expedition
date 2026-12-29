/** Reads a sigil out of the player's own strokes. Forgiving about size, place, direction and starting point. */
export type SigilKind = 'break' | 'guard' | 'haste' | 'bear' | 'float' | 'mend';
export type Point = readonly [number, number];

export const SIGIL_NAME: Record<SigilKind, string> = { break: '砕', guard: '守', haste: '疾', bear: '担', float: '浮', mend: '癒' };
/** Known from the start; the others are only ever seen carved in the ruins. */
export const KNOWN: SigilKind[] = ['break', 'guard', 'haste', 'bear'];
export const HIDDEN: SigilKind[] = ['float', 'mend'];

const TAU = Math.PI * 2;
const polygon = (corners: number, step = 1, turn = -Math.PI / 2): Point[] => Array.from({ length: corners + 1 }, (_, i) => [Math.cos(turn + (i * step * TAU) / corners), Math.sin(turn + (i * step * TAU) / corners)]);
/** Each figure in a −1…1 box, y down, as one unbroken line. */
export const FIGURE: Record<SigilKind, { closed: boolean; path: Point[] }> = {
  break: { closed: true, path: polygon(3) },
  guard: { closed: true, path: polygon(40) },
  haste: { closed: false, path: [[0.55, -1], [-0.6, 0.12], [0.55, -0.12], [-0.55, 1]] },
  bear: { closed: true, path: [[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85], [-0.85, -0.85]] },
  float: { closed: false, path: Array.from({ length: 60 }, (_, i) => { const t = i / 59; return [Math.cos(t * TAU * 2.25) * (0.08 + 0.92 * t), Math.sin(t * TAU * 2.25) * (0.08 + 0.92 * t)] as const; }) },
  mend: { closed: true, path: polygon(5, 2) },
};

const N = 48;
function resample(points: readonly Point[], closed: boolean): Point[] {
  const line = closed ? [...points, points[0]] : [...points];
  const at = [0];
  for (let i = 1; i < line.length; i += 1) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = at[at.length - 1] || 1; const count = closed ? N : N - 1; const out: Point[] = [];
  for (let k = 0, i = 1; k < N; k += 1) {
    const goal = (total * k) / count;
    while (i < line.length - 1 && at[i] < goal) i += 1;
    const span = at[i] - at[i - 1] || 1; const t = Math.max(0, Math.min(1, (goal - at[i - 1]) / span));
    out.push([line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t]);
  }
  return out;
}
/** Centred, and stretched part of the way to a square so a tall circle is still a circle. */
function normal(points: Point[]): Point[] {
  const xs = points.map((p) => p[0]); const ys = points.map((p) => p[1]);
  const left = Math.min(...xs); const top = Math.min(...ys); const w = Math.max(...xs) - left || 1; const h = Math.max(...ys) - top || 1; const size = Math.max(w, h);
  const sx = 2 / Math.max(w, size * 0.45); const sy = 2 / Math.max(h, size * 0.45);
  return points.map((p) => [(p[0] - left - w / 2) * sx, (p[1] - top - h / 2) * sy]);
}
const turned = (points: Point[], a: number): Point[] => { const c = Math.cos(a); const s = Math.sin(a); return points.map((p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c]); };

function gap(drawn: Point[], figure: Point[], closed: boolean) {
  let best = Infinity;
  for (const dir of [1, -1]) for (let shift = 0; shift < (closed ? N : 1); shift += 1) {
    let sum = 0;
    for (let i = 0; i < N && sum < best; i += 1) { const j = dir === 1 ? (i + shift) % N : (N * 2 - 1 - i - shift) % N; sum += Math.hypot(drawn[i][0] - figure[j][0], drawn[i][1] - figure[j][1]); }
    best = Math.min(best, sum);
  }
  return best / N;
}

export interface Reading { kind: SigilKind; score: number }
/** `points` is one gesture, y down. Returns nothing when it is not clearly any sigil. */
export function read(points: readonly Point[]): Reading | undefined {
  if (points.length < 6) return undefined;
  let length = 0; for (let i = 1; i < points.length; i += 1) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  const ends = Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]);
  if (length < 1e-6) return undefined;
  const found: Array<{ kind: SigilKind; distance: number }> = [];
  for (const kind of Object.keys(FIGURE) as SigilKind[]) {
    const { closed, path } = FIGURE[kind];
    if (closed && ends / length > 0.2) continue;
    const drawn = resample(points, closed); const figure = resample(path, closed);
    // Spirals may start anywhere and turn either way; everything else is meant to be upright.
    const mirrors = kind === 'float' ? [1, -1] : kind === 'haste' ? [1, -1] : [1];
    const angles = kind === 'float' ? Array.from({ length: 16 }, (_, i) => (i * TAU) / 16) : [-0.3, -0.15, 0, 0.15, 0.3];
    let best = Infinity;
    for (const mirror of mirrors) for (const angle of angles) best = Math.min(best, gap(normal(turned(drawn, angle)), normal(figure.map((p) => [p[0] * mirror, p[1]] as const)), closed));
    found.push({ kind, distance: best });
  }
  found.sort((a, b) => a.distance - b.distance);
  const [first, second] = found;
  if (!first || first.distance > 0.36 || (second && second.distance - first.distance < 0.008)) return undefined;
  return { kind: first.kind, score: Math.max(0.35, Math.min(1, 1.12 - first.distance * 2.4)) };
}
