// Variant rules for balance studies (rules.js itself is never changed).
//   build(side, K, twist): twist 'corner' (the game: up to 12 neighbours), 'edge' (3 edge
//   neighbours) or 'none' (no twist, so no lifeline either). The engine only reads NEIGHBOURS,
//   so swapping NEIGHBOURS (plus getValidMoves/usesLifeline for the tools' own game loops) is enough.
//   classes(R): opening symmetry classes under the triangle's 6 symmetries (3 rotations × reflection),
//   computed from cell centroids about the board centre. Map rep -> [cells].
const T = require('../rules.js');
function build(side = 6, K = 4, twist = 'corner') {
  const base = T.create(side, K);
  if (twist === 'corner') return { ...base, twist };
  const shared = (a, b) => base.COORDS[a].corners.filter(([i, j]) => base.COORDS[b].corners.some(([p, q]) => p === i && q === j)).length;
  const NEIGHBOURS = twist === 'none' ? base.NEIGHBOURS.map(() => [])
    : twist === 'edge' ? base.NEIGHBOURS.map((ns, a) => ns.filter(b => shared(a, b) === 2))
    : (() => { throw new Error(`unknown twist ${twist}`); })();
  const ADJ = NEIGHBOURS.map(ns => new Set(ns));
  const isAdjacent = (a, b) => a !== -1 && b !== -1 && a !== b && ADJ[a].has(b);
  function getValidMoves(board, last, turn, spent, lifelineEnabled = true) {
    const bypass = lifelineEnabled && turn === 'O' && !spent, out = [];
    for (let i = 0; i < base.CELLS; i++) if (board[i] === null && (last === -1 || bypass || !ADJ[last].has(i))) out.push(i);
    return out;
  }
  return { ...base, twist, NEIGHBOURS, isAdjacent, getValidMoves, usesLifeline: (m, last, turn) => turn === 'O' && isAdjacent(m, last) };
}
function classes(R) {
  const n = R.CELLS, cx = R.COORDS.reduce((s, c) => s + c.cx, 0) / n, cy = R.COORDS.reduce((s, c) => s + c.cy, 0) / n;
  const find = (x, y) => { let best = -1, bd = Infinity; R.COORDS.forEach((c, i) => { const d = (c.cx - x) ** 2 + (c.cy - y) ** 2; if (d < bd) { bd = d; best = i; } }); if (bd > 1e-6) throw new Error('symmetry image is not a cell'); return best; };
  const cls = new Map();
  for (let i = 0; i < n; i++) {
    const imgs = [];
    for (let refl = 0; refl < 2; refl++) for (let k = 0; k < 3; k++) {
      let x = R.COORDS[i].cx - cx, y = R.COORDS[i].cy - cy; if (refl) x = -x;
      const a = 2 * Math.PI * k / 3, xr = x * Math.cos(a) - y * Math.sin(a), yr = x * Math.sin(a) + y * Math.cos(a);
      imgs.push(find(xr + cx, yr + cy));
    }
    const rep = Math.min(...imgs); if (!cls.has(rep)) cls.set(rep, new Set()); cls.get(rep).add(i);
  }
  return new Map([...cls].map(([r, s]) => [r, [...s].sort((a, b) => a - b)]));
}
// distance of a cell's centroid from the board centre, in cell side lengths (for labelling)
function dist(R, i) {
  const n = R.CELLS, cx = R.COORDS.reduce((s, c) => s + c.cx, 0) / n, cy = R.COORDS.reduce((s, c) => s + c.cy, 0) / n;
  return Math.hypot(R.COORDS[i].cx - cx, R.COORDS[i].cy - cy);
}
const label = (R, i) => `${i} (r${R.COORDS[i].row}c${R.COORDS[i].col} ${R.COORDS[i].up ? 'up' : 'dn'}, d${dist(R, i).toFixed(2)})`;
module.exports = { build, classes, dist, label };
