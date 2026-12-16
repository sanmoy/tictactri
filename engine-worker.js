// Tic Tac Tri — computer player Web Worker.
// Loads the champion engine (+ its opening book, if any) from engines/registry.js, or the version
// named by ?engine=vN (testing). Process: docs/ENGINE_VERSIONING.md.
// Message in:  { id, board, lastMove, turn, lifelineSpent, lifelineEnabled }
// Message out: { id, move, lifelineUsed, value, depth, ms, source, engine }
// The page passes its asset version (?v=), board size (?size=) and engine (?engine=) in the URL.
const params = new URLSearchParams(self.location.search);
const V = params.has('v') ? '?v=' + params.get('v') : '';
importScripts('rules.js' + self.location.search, 'engines/registry.js' + V);
const ENGINE_VERSION = TRI_ENGINES.versions[params.get('engine')] ? params.get('engine') : TRI_ENGINES.CHAMPION;
const ENGINE_INFO = TRI_ENGINES.versions[ENGINE_VERSION];
importScripts('engines/' + ENGINE_INFO.engine + V);
if (ENGINE_INFO.book && TriRules.SIDE === 6) importScripts('engines/' + ENGINE_INFO.book + V); // books are for 36 cells

const TIME_MS = 1500;   // per-move search budget
const engine = HexEngine.createEngine(TriRules); // v1.js is a byte-for-byte copy of Tic Tac Hex v1 (board-agnostic)

self.onmessage = function (e) {
    const { id, board, lastMove, turn, lifelineSpent, lifelineEnabled } = e.data;
    const r = engine.chooseMove({ board, lastMove, turn, lifelineSpent, lifelineEnabled },
        { timeMs: TIME_MS, noise: 3, book: self.TRI_BOOK });
    console.log(`AI ${ENGINE_VERSION} ${turn}: move ${r.move} via ${r.source || 'search'}, depth ${r.depth}, value ${r.value}, ${r.ms} ms`);
    self.postMessage({ id, move: r.move, lifelineUsed: r.lifelineUsed, value: r.value, depth: r.depth, ms: r.ms, source: r.source, engine: ENGINE_VERSION });
};
