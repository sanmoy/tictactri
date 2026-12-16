// Tic Tac Tri — board rules (single source of truth).
// A big triangle cut into small triangles, SIDE per side (6 → 36 cells; 7 → 49). Row r (0 = top)
// has 2r+1 cells, alternating up (even col) and down (odd col) triangles.
// Lines: K triangles in a row along a straight band, in any of the 3 directions; consecutive
// cells in a band share an edge. Twist: a player may not play in a cell touching the opponent's
// last move (sharing an edge or a corner: up to 12 cells). Lifeline (O only): one move that
// ignores the twist.
// Lattice points (i, j), 0 ≤ j ≤ i ≤ SIDE; an up cell (r, k = col/2) has corners (r,k), (r+1,k),
// (r+1,k+1); a down cell (r, k = (col-1)/2) has (r,k), (r,k+1), (r+1,k+1).
// ?size=7 on the page URL (or TriRules.create(7) in Node) picks another size.
// Shared by game.js (<script>), engine-worker.js (importScripts) and Node tools (require).
(function (root) {
    'use strict';

    function create(SIDE = 6, K = 4) {
        const S3 = Math.sqrt(3);
        const pt = (i, j) => ({ x: j - i / 2, y: i * S3 / 2 });   // lattice point → plane

        const COORDS = [];                       // index -> { row, col, up, corners, cx, cy, bands }
        for (let r = 0; r < SIDE; r++) {
            for (let c = 0; c <= 2 * r; c++) {
                const up = c % 2 === 0, k = up ? c / 2 : (c - 1) / 2;
                const corners = up ? [[r, k], [r + 1, k], [r + 1, k + 1]] : [[r, k], [r, k + 1], [r + 1, k + 1]];
                const ps = corners.map(([i, j]) => pt(i, j));
                const cx = (ps[0].x + ps[1].x + ps[2].x) / 3, cy = (ps[0].y + ps[1].y + ps[2].y) / 3;
                // Band index in each of the 3 directions: horizontal (row), along j, along i - j.
                const bands = [r, k, up ? r - k : r - k - 1];
                COORDS.push({ row: r, col: c, up, corners, cx, cy, bands });
            }
        }
        const CELLS = COORDS.length;

        // Touching = sharing at least one corner.
        const byCorner = new Map();
        COORDS.forEach((cell, i) => cell.corners.forEach(([a, b]) => {
            const key = a + ',' + b;
            if (!byCorner.has(key)) byCorner.set(key, []);
            byCorner.get(key).push(i);
        }));
        const NEIGHBOURS = COORDS.map((cell, i) => {
            const s = new Set();
            cell.corners.forEach(([a, b]) => byCorner.get(a + ',' + b).forEach(n => { if (n !== i) s.add(n); }));
            return [...s].sort((a, b) => a - b);
        });
        const ADJ = Array.from({ length: CELLS }, () => new Array(CELLS).fill(false));
        NEIGHBOURS.forEach((ns, a) => ns.forEach(b => { ADJ[a][b] = true; }));

        // Bands: cells sorted along the band's direction; every K consecutive cells form a line.
        const DIRS = [[1, 0], [-0.5, S3 / 2], [0.5, S3 / 2]];
        const sharesEdge = (a, b) => COORDS[a].corners.filter(([i, j]) =>
            COORDS[b].corners.some(([p, q]) => p === i && q === j)).length === 2;
        const WINNING_LINES = [];
        for (let d = 0; d < 3; d++) {
            const bands = new Map();
            COORDS.forEach((cell, i) => {
                if (!bands.has(cell.bands[d])) bands.set(cell.bands[d], []);
                bands.get(cell.bands[d]).push(i);
            });
            const [dx, dy] = DIRS[d];
            for (const cells of bands.values()) {
                cells.sort((a, b) => (COORDS[a].cx * dx + COORDS[a].cy * dy) - (COORDS[b].cx * dx + COORDS[b].cy * dy));
                for (let s = 1; s < cells.length; s++) {
                    if (!sharesEdge(cells[s - 1], cells[s])) throw new Error('band is not edge-connected');
                }
                for (let s = 0; s + K <= cells.length; s++) WINNING_LINES.push(cells.slice(s, s + K));
            }
        }

        function isAdjacent(a, b) {
            return a !== -1 && b !== -1 && a !== b && ADJ[a][b];
        }

        // Legal moves for `turn` ('X'/'O') given the opponent's last move. O may ignore the twist
        // while its lifeline is enabled and unspent.
        function getValidMoves(board, opponentLastMove, turn, lifelineSpent, lifelineEnabled = true) {
            const canBypass = lifelineEnabled && turn === 'O' && !lifelineSpent;
            const moves = [];
            for (let i = 0; i < CELLS; i++) {
                if (board[i] !== null) continue;
                if (opponentLastMove === -1 || !ADJ[i][opponentLastMove] || canBypass) moves.push(i);
            }
            return moves;
        }

        // Does this move spend O's lifeline?
        function usesLifeline(move, opponentLastMove, turn) {
            return turn === 'O' && isAdjacent(move, opponentLastMove);
        }

        // { winner: 'X'|'O', line: [cells] } or null.
        function findWin(board) {
            for (const line of WINNING_LINES) {
                const p = board[line[0]];
                if (p && line.every(i => board[i] === p)) return { winner: p, line };
            }
            return null;
        }

        return { SIDE, K, CELLS, COORDS, NEIGHBOURS, WINNING_LINES, isAdjacent, getValidMoves, usesLifeline, findWin, create };
    }

    let side = 6;
    try {
        const s = typeof location !== 'undefined' && Number(new URLSearchParams(location.search).get('size'));
        if (s >= 4 && s <= 9) side = s;
    } catch (e) { /* Node or no location */ }
    const api = create(side);
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.TriRules = api;
})(typeof self !== 'undefined' ? self : this);
