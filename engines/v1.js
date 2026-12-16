// Tic Tac Hex — computer player (first version, heuristic).
// Iterative-deepening negamax with alpha-beta, a transposition table and a line-count evaluation,
// within a time budget. Exact tactics: a move that completes a line wins; a move after which the
// opponent has a legal completing hole loses (the twist matters: the opponent can't play next to
// our last move, so a threat can be "blocked" by playing next to it).
// Also winsWithin(state, d): exact "can the side to move force a win within d of its own moves"
// (used by tools/analyse.js).
// Shared by engine-worker.js (importScripts) and Node tools (require).
(function (root) {
    'use strict';

    function createEngine(rules) {
        const C = rules.CELLS, LINES = rules.WINNING_LINES, NL = LINES.length, K = rules.K, K1 = K - 1;
        const LINES_OF = Array.from({ length: C }, () => []);
        LINES.forEach((l, i) => l.forEach(c => LINES_OF[c].push(i)));
        const ADJ = Array.from({ length: C }, (_, a) => { const s = new Uint8Array(C); rules.NEIGHBOURS[a].forEach(b => { s[b] = 1; }); return s; });

        // Zobrist keys (two 21-bit halves → one exact JS number key)
        let seed = 12345;
        const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) & 0x1FFFFF);
        const Z = [[], [], []]; for (let p = 1; p <= 2; p++) for (let c = 0; c < C; c++) Z[p][c] = [rnd(), rnd()];
        const ZL = Array.from({ length: C + 1 }, () => [rnd(), rnd()]);

        // ---- position (mutable) ----
        const b = new Int8Array(C);              // 0 empty, 1 X, 2 O
        const cnt = [null, new Int8Array(NL), new Int8Array(NL)];
        let last = -1, turn = 1, ll = false, h1 = 0, h2 = 0, filled = 0;
        const stack = [];

        function load(st) {
            b.fill(0); cnt[1].fill(0); cnt[2].fill(0); h1 = 0; h2 = 0; filled = 0; stack.length = 0;
            st.board.forEach((v, c) => { if (v) put(c, v === 'X' ? 1 : 2); });
            last = st.lastMove == null ? -1 : st.lastMove;
            turn = st.turn === 'X' ? 1 : 2;
            ll = st.lifelineEnabled === false || !!st.lifelineSpent;
        }
        function put(c, p) {
            b[c] = p; filled++; h1 ^= Z[p][c][0]; h2 ^= Z[p][c][1];
            const ls = LINES_OF[c]; for (let i = 0; i < ls.length; i++) cnt[p][ls[i]]++;
        }
        function take(c) {
            const p = b[c]; b[c] = 0; filled--; h1 ^= Z[p][c][0]; h2 ^= Z[p][c][1];
            const ls = LINES_OF[c]; for (let i = 0; i < ls.length; i++) cnt[p][ls[i]]--;
        }
        const key = () => ((h1 ^ ZL[last < 0 ? C : last][0]) * 2097152 + (h2 ^ ZL[last < 0 ? C : last][1])) * 4 + turn * 2 + (ll ? 1 : 0);
        function make(m) {
            stack.push(last, ll ? 1 : 0);
            if (turn === 2 && !ll && last >= 0 && ADJ[last][m]) ll = true;
            put(m, turn); last = m; turn = 3 - turn;
        }
        function unmake(m) {
            take(m); turn = 3 - turn; ll = stack.pop() === 1; last = stack.pop();
        }
        function legal() {
            const out = [], bypass = turn === 2 && !ll;
            for (let c = 0; c < C; c++) if (b[c] === 0 && (last < 0 || bypass || !ADJ[last][c])) out.push(c);
            return out;
        }
        // Does p complete a line by playing empty hole c?
        function completes(p, c) {
            const o = 3 - p, ls = LINES_OF[c];
            for (let i = 0; i < ls.length; i++) if (cnt[p][ls[i]] === K1 && cnt[o][ls[i]] === 0) return true;
            return false;
        }
        // Empty holes where p would complete a line.
        function threatCells(p) {
            const o = 3 - p, out = [];
            for (let i = 0; i < NL; i++) if (cnt[p][i] === K1 && cnt[o][i] === 0) {
                const l = LINES[i]; for (let k = 0; k < K; k++) if (b[l[k]] === 0 && !out.includes(l[k])) out.push(l[k]);
            }
            return out;
        }
        // After the side to move plays m, can the opponent complete a line at once?
        function losesAtOnce(m, oppThreats) {
            const oppBypass = turn === 1 && !ll; // opponent is O with its lifeline
            for (const t of oppThreats) if (t !== m && (oppBypass || !ADJ[m][t])) return true;
            return false;
        }
        // Line-count evaluation for the side to move.
        const W = K === 4 ? [0, 1, 6, 40] : Array.from({ length: K }, (_, i) => i === 0 ? 0 : Math.round(Math.pow(4.5, i - 1)));
        function evaluate() {
            let s = 0;
            for (let i = 0; i < NL; i++) {
                const x = cnt[1][i], o = cnt[2][i];
                if (o === 0 && x) s += W[x]; else if (x === 0 && o) s -= W[o];
            }
            return turn === 1 ? s : -s;
        }
        function gain(m) {
            const me = turn, op = 3 - turn, ls = LINES_OF[m]; let g = 0;
            for (let i = 0; i < ls.length; i++) {
                const a = cnt[me][ls[i]], o = cnt[op][ls[i]];
                if (o === 0) g += W[a + 1] - W[a]; if (a === 0 && o) g += W[o];
            }
            return g;
        }

        // ---- search ----
        const WIN = 100000;
        let tt = new Map(), nodes = 0, deadline = Infinity, aborted = false;
        function search(depth, alpha, beta, ply) {
            if ((++nodes & 2047) === 0 && Date.now() > deadline) aborted = true;
            if (aborted) return 0;
            const ms = legal();
            if (!ms.length) return 0;                                   // stalemate / full: draw
            for (const m of ms) if (completes(turn, m)) return WIN - ply;
            const oppT = threatCells(3 - turn);
            const safe = oppT.length ? ms.filter(m => !losesAtOnce(m, oppT)) : ms;
            if (!safe.length) return -(WIN - ply - 1);
            if (depth <= 0) return evaluate();
            const k = key(), e = tt.get(k);
            let best = -Infinity, bestMove = -1;
            if (e && e.d >= depth) {
                if (e.f === 0) return e.v;
                if (e.f === 1 && e.v >= beta) return e.v;
                if (e.f === 2 && e.v <= alpha) return e.v;
            }
            const order = safe.map(m => [m, (e && e.m === m ? 1e6 : 0) + gain(m)]).sort((a, b2) => b2[1] - a[1]);
            const a0 = alpha;
            for (const [m] of order) {
                make(m);
                const v = -search(depth - 1, -beta, -alpha, ply + 1);
                unmake(m);
                if (aborted) return 0;
                if (v > best) { best = v; bestMove = m; }
                if (v > alpha) alpha = v;
                if (alpha >= beta) break;
            }
            tt.set(k, { d: depth, v: best, f: best <= a0 ? 2 : best >= beta ? 1 : 0, m: bestMove });
            return best;
        }

        // Choose a move. opts: { timeMs, maxDepth, noise }. Returns { move, value, depth, ms, nodes }.
        function chooseMove(st, opts = {}) {
            const t0 = Date.now(); load(st);
            deadline = t0 + (opts.timeMs || 1000); aborted = false; nodes = 0;
            if (tt.size > 2e6) tt = new Map();
            const ms = legal();
            if (!ms.length) return { move: -1, value: 0, depth: 0, ms: 0 };
            const w = ms.find(m => completes(turn, m));
            if (w !== undefined) return { move: w, value: WIN, depth: 1, ms: Date.now() - t0 };
            const oppT = threatCells(3 - turn);
            let rootMoves = oppT.length ? ms.filter(m => !losesAtOnce(m, oppT)) : ms.slice();
            if (!rootMoves.length) rootMoves = ms.slice();
            const noise = opts.noise || 0;
            let scored = rootMoves.map(m => [m, gain(m) + Math.random() * noise]).sort((a, b2) => b2[1] - a[1]);
            let bestMove = scored[0][0], bestVal = 0, doneDepth = 0;
            for (let d = 1; d <= (opts.maxDepth || 64) && d <= C - filled; d++) {
                let alpha = -Infinity, cur = -1, curV = -Infinity;
                const res = [];
                for (const [m] of scored) {
                    make(m);
                    const v = -search(d - 1, -Infinity, -alpha, 1);
                    unmake(m);
                    if (aborted) break;
                    res.push([m, v]);
                    if (v > curV) { curV = v; cur = m; }
                    if (v > alpha) alpha = v;
                }
                if (aborted) break;
                bestMove = cur; bestVal = curV; doneDepth = d;
                scored = res.sort((a, b2) => b2[1] - a[1]).map(([m, v]) => [m, v]);
                if (Math.abs(curV) > WIN - 100) break;                    // proven win or loss
            }
            return { move: bestMove, value: bestVal, depth: doneDepth, ms: Date.now() - t0, nodes,
                lifelineUsed: turn === 2 && !ll && last >= 0 && ADJ[last][bestMove] === 1 };
        }

        // ---- exact bounded proof: side to move wins within d own moves? (analysis) ----
        let memo = null;
        function within(d) {
            if ((++nodes & 4095) === 0 && Date.now() > deadline) aborted = true;
            if (aborted) return false;
            const ms = legal();
            for (const m of ms) if (completes(turn, m)) return true;
            if (d <= 1 || !ms.length) return false;
            const k = key() * 16 + d, c = memo.get(k); if (c !== undefined) return c;
            const oppT = threatCells(3 - turn);
            const cand = (oppT.length ? ms.filter(m => !losesAtOnce(m, oppT)) : ms).sort((a, b2) => gain(b2) - gain(a));
            let res = false;
            for (const m of cand) {
                make(m);
                // with one move left after the reply we need at least one completing hole
                let ok = !(d === 2 && threatCells(3 - turn).length === 0);
                if (ok) {
                    const rs = legal();
                    if (!rs.length) ok = false;                           // stalemate: draw
                    for (let i = 0; ok && i < rs.length; i++) {
                        const r = rs[i];
                        if (completes(turn, r)) { ok = false; break; }
                        make(r); const w = within(d - 1); unmake(r);
                        if (!w) ok = false;
                    }
                }
                unmake(m);
                if (aborted) return false;
                if (ok) { res = true; break; }
            }
            memo.set(k, res);
            return res;
        }
        function winsWithin(st, d, timeMs = Infinity) {
            load(st); memo = new Map(); nodes = 0; aborted = false; deadline = Date.now() + timeMs;
            const r = within(d); memo = null;
            return aborted ? null : r;
        }

        return { chooseMove, winsWithin, nodes: () => nodes };
    }

    const api = { createEngine };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.HexEngine = api;
})(typeof self !== 'undefined' ? self : this);
