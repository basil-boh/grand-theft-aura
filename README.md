# Grand Theft Aura: Somerset
Play it: https://basil-boh.github.io/grand-theft-aura/

Run `python3 game/serve.py`, then open http://localhost:8323 (it must be served, not opened as a file).

- `game/js/world.js`: the map, shop names, signs, LED ads, wet-ground and shop-interior shaders
- `game/js/osm.js`: real building footprints and street centrelines, in metres
- `game/js/game.js`: controls, AI, police, routes, dialogue (`LINES`, `MOG`)
- `game/js/missions.js`: story missions, odd jobs, kiasu list; `guide.js`: ground arrows, beam and target marker
- `game/js/stores.js`: walk-in shops, including Yo-Chio and Chageh
- `game/js/mog.js`: mog battle; `chars.js`: people and slapping; `vehicles.js`; `audio.js`

Credits: characters and mocap, Microsoft Rocketbox (MIT). Textures and sky, Poly Haven (CC0). three.js (MIT). Building footprints and streets: © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright).
