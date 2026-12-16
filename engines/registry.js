// Engine registry — process: ../tictachex/docs/ENGINE_VERSIONING.md (same as Tic Tac Hex / Revenge).
// Every AI change ships as a new engines/vN.js (+ optional book). Frozen versions are never edited.
// The game plays CHAMPION; ?engine=vN on the page URL loads another registered version (testing).
(function (root) {
    'use strict';
    const REGISTRY = {
        CHAMPION: 'v1',
        versions: {
            v1: {
                description: 'Tic Tac Hex v1 copied unchanged (board-agnostic): iterative-deepening alpha-beta, exact immediate tactics, line-count evaluation, 1.5 s per move; no book. Not tuned for the triangle board.',
                status: 'champion',
                engine: 'v1.js', book: null, bookData: null,
                sha256: { 'v1.js': '6181e6be4db4ebe2e208cfc7375fd5b5eb7b79cee4693417c4a03ceb6adcdfa6' },
            },
        },
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = REGISTRY;
    else root.TRI_ENGINES = REGISTRY;
})(typeof self !== 'undefined' ? self : this);
