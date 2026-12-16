# Tic Tac Tri

Tic-tac-toe on a triangle cut into 36 small triangles, 4 in a row wins, with a twist: you can't play in any triangle touching your opponent's last move (by an edge or a corner). Player 2 (O) has a one-time lifeline that waives the twist.

Sister game of [Tic Tac Hex](https://nascentsoftware.com/tictachex/) and [Tic Tac Revenge](https://nascentsoftware.com/tictacrevenge/).
Early preview: feedback welcome.

Play: https://nascentsoftware.com/tictactri/

## Run locally

Static site, no build. It must be served over HTTP (the computer player runs in a Web Worker):

```sh
python3 -m http.server 8793
```

Open http://localhost:8793 (`?size=7` for 49 triangles).

## Files

- `index.html`, `style.css` — UI and themes.
- `game.js` — game state, rendering, controls; talks to the engine worker.
- `rules.js` — board rules (single source of truth): triangle board, winning lines, twist, lifeline.
- `engine-worker.js`, `engines/` — the computer player; `engines/registry.js` names the champion.

© 2026 AB & SR · All rights reserved
