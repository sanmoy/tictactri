// Balance analysis for Tic Tac Tri: the value of every opening, per symmetry class.
// Usage: node tools/analyse.js [side=6] [timeMs=5000] [lifeline 1|0|both] [K=4] [twist corner|edge|none] [maxD=6] [proofMs=20000 per opening]
// For each opening class (6 symmetries of the triangle, from tools/variant.js):
//  (a) engine alpha-beta for O after X's opening (timeMs): proved O win / X win, or eval;
//  (b) independent exact bounded proof with winsWithin: "O wins within d O moves", or
//      "after every O reply, X wins within d more X moves", d = 1..maxD, all checks for one opening within proofMs in total.
// env ONLY=4,5,10 restricts to those opening classes (representative cells).
// Proven = either (a) or (b) gave a forced win. "unclear" = neither found one (not a proof of a draw).
const V = require('./variant'), E = require('./engines').load().E; // ENGINE=vN, default champion
const a = process.argv.slice(2);
const SIDE = +(a[0] || 6), TIME = +(a[1] || 5000), LLARG = a[2] || 'both', K = +(a[3] || 4), TW = a[4] || 'corner', MAXD = +(a[5] || 6), PMS = +(a[6] || 20000);
const R = V.build(SIDE, K, TW), cls = V.classes(R), W = 100000;
console.log(`Tic Tac Tri side ${SIDE}, K ${K}, twist ${TW}: ${R.CELLS} cells, ${R.WINNING_LINES.length} lines, ${cls.size} opening classes; engine ${TIME} ms, proofs d<=${MAXD} @${PMS} ms`);
const lls = TW === 'none' ? [false] : LLARG === 'both' ? [true, false] : [LLARG === '1'];
for (const LL of lls) {
  console.log(`\n== lifeline ${LL ? 'ON' : 'OFF'} ==`);
  let xw = 0, ow = 0, un = 0;
  for (const [rep, cells] of cls) {
    if (process.env.ONLY && !process.env.ONLY.split(',').map(Number).includes(rep)) continue;
    const board = Array(R.CELLS).fill(null); board[rep] = 'X';
    const st = { board, lastMove: rep, turn: 'O', lifelineSpent: false, lifelineEnabled: LL };
    const r = E.createEngine(R).chooseMove(st, { timeMs: TIME });
    const eng = r.value > W - 1000 ? `O wins` : r.value < -(W - 1000) ? `X wins` : `eval ${r.value}`;
    // (b) bounded proofs
    const pe = E.createEngine(R), dl = Date.now() + PMS, left = () => Math.max(1, dl - Date.now()); let proof = '', timedOut = false;
    for (let d = 1; d <= MAXD && !proof; d++) {
      const t0 = Date.now(), o = pe.winsWithin(st, d, left());
      if (o === null) { timedOut = true; proof = `timeout at d${d}`; break; }
      if (o) { proof = `O wins within ${d} (${Date.now() - t0} ms)`; break; }
      let all = true, to = false;
      for (const m of R.getValidMoves(board, rep, 'O', false, LL)) {
        const b = board.slice(); b[m] = 'O';
        if (R.findWin(b)) { all = false; break; }
        const w = pe.winsWithin({ board: b, lastMove: m, turn: 'X', lifelineSpent: LL && R.usesLifeline(m, rep, 'O'), lifelineEnabled: LL }, d, left());
        if (w === null) { to = true; all = false; break; }
        if (!w) { all = false; break; }
      }
      if (to) { timedOut = true; proof = `timeout at d${d} (X side)`; break; }
      if (all) proof = `X wins within ${d} more X moves (${Date.now() - t0} ms)`;
    }
    const xWin = r.value < -(W - 1000) || proof.startsWith('X'), oWin = r.value > W - 1000 || proof.startsWith('O');
    if (xWin) xw += cells.length; else if (oWin) ow += cells.length; else un += cells.length;
    console.log(`X opens ${V.label(R, rep)} ×${cells.length}: O best ${r.move} depth ${r.depth} ${r.ms} ms: ${eng} | ${proof || `no win within ${MAXD}`}${xWin && oWin ? ' !!CONFLICT' : ''}`);
  }
  console.log(`summary lifeline ${LL ? 'on' : 'off'}: X-winning openings ${xw}/${R.CELLS}, O-winning ${ow}, unclear ${un} -> ${xw ? 'X (first player) wins by force' : un ? 'not solved' : 'O wins after every opening'}`);
}
