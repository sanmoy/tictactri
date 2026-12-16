// Engine vs engine self-play stats for Tic Tac Tri.
// Usage: node tools/selfplay.js [side=6] [K=4] [games=20] [timeMs=300] [lifeline 1|0] [twist corner|edge|none] [opening engine|random] [noise=8]
// Each side adds random noise to root move ordering so games differ. opening=random: X's first move
// is uniformly random (shows how the game goes from arbitrary openings, not just the engine's pick).
const V = require('./variant'), E = require('./engines').load().E; // ENGINE=vN, default champion
const a = process.argv.slice(2);
const SIDE = +(a[0] || 6), K = +(a[1] || 4), G = +(a[2] || 20), T = +(a[3] || 300), TW = a[5] || 'corner';
const LL = a[4] !== '0' && TW !== 'none', OPEN = a[6] || 'engine', NOISE = +(a[7] || 8);
const R = V.build(SIDE, K, TW), eng = E.createEngine(R), cls = V.classes(R);
const clsOf = new Map(); for (const [rep, cs] of cls) cs.forEach(c => clsOf.set(c, rep));
const res = { X: 0, O: 0, full: 0, stalemate: 0 }, lens = [], firsts = {}, byOpen = {}, llUsed = { X: 0, O: 0, D: 0 };
for (let g = 0; g < G; g++) {
  const board = Array(R.CELLS).fill(null); let last = -1, turn = 'X', spent = false, n = 0, out, first = -1;
  for (;;) {
    const ms = R.getValidMoves(board, last, turn, spent, LL);
    if (!ms.length) { out = board.every(Boolean) ? 'full' : 'stalemate'; break; }
    const mv = n === 0 && OPEN === 'random' ? ms[Math.floor(Math.random() * ms.length)]
      : eng.chooseMove({ board, lastMove: last, turn, lifelineSpent: spent, lifelineEnabled: LL }, { timeMs: T, noise: NOISE }).move;
    if (LL && R.usesLifeline(mv, last, turn)) spent = true;
    board[mv] = turn; last = mv; n++;
    if (n === 1) { first = clsOf.get(mv); firsts[first] = (firsts[first] || 0) + 1; }
    if (R.findWin(board)) { out = turn; break; }
    turn = turn === 'X' ? 'O' : 'X';
  }
  res[out]++; lens.push(n); if (spent) llUsed[out === 'X' || out === 'O' ? out : 'D']++;
  const o = byOpen[first] || (byOpen[first] = { X: 0, O: 0, D: 0 }); o[out === 'X' || out === 'O' ? out : 'D']++;
}
const avg = (lens.reduce((x, y) => x + y, 0) / G).toFixed(1);
console.log(`side ${SIDE} (${R.CELLS} cells), K ${K}, twist ${TW}, lifeline ${LL ? 'on' : 'off'}, ${G} games @${T} ms, opening ${OPEN}: X ${res.X}, O ${res.O}, draws (full ${res.full}, stalemate ${res.stalemate}); plies avg ${avg}, min ${Math.min(...lens)}, max ${Math.max(...lens)}; by X opening class (X/O/draw) ${Object.entries(byOpen).map(([c, o]) => `${c}:${o.X}/${o.O}/${o.D}`).join(' ')}${LL ? `; lifeline used in games won by X ${llUsed.X}, O ${llUsed.O}, drawn ${llUsed.D}` : ''}`);
