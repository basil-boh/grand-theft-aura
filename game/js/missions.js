// Story missions, the endless odd jobs that follow, and the kiasu list of side challenges.
// A mission: t title, chat, obj (text or function), p target, time (seconds), go(), ok(), and optionally use(), late(), clean().
const A = 'Auntie Mei (RC Chairlady)';

export function buildMissions(X) {
  const { G, V, OZ, SZ, STORES, TUBE, tubeW, CAST, crewSpots, mogSpots, spawnCrew, spawnMogger, spawn, kill, star, aura, toast, play, burst, hold, nodes, nearest, moveTo, bags, prop, scene, pick, rand } = X;
  const shop = (n, x) => STORES.filter(s => s.name === n).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0], spot = (S, X, Z) => { const [x, z] = S.W(X, Z); return V(x, .15, z); }, off = p => Math.hypot(G.hero.pos.x - p.x, G.hero.pos.z - p.z), lowDown = () => G.hero.pos.y < 3;
  const dropCrew = c => { if (!c?.live) return; for (const m of c.m) kill(m); scene.remove(c.rig); c.live = false; G.crews = G.crews.filter(o => o !== c); };
  const nearCrew = l => l.filter(c => c.live).map(c => V(c.s.x, 0, c.s.z)).sort((a, b) => off(a) - off(b))[0];

  const order = { t: 'Auntie Thirsty', chat: [[A, 'Boy, all this shouting make me thirsty. Get me one Chageh and one Yo-Chio.'], [A, 'I pay already. Less sugar. Faster, later the yogurt melt.']],
    obj() { return ['Collect Auntie\'s milk tea from Chageh', 'Collect Auntie\'s froyo from Yo-Chio', 'Bring both to Auntie before the froyo melts'][this.i]; },
    go() { this.i = 0; this.time = 0; this.tea = shop('CHAGEH', 0); this.yo = shop('YO-CHIO', 40); },
    use() { if (!lowDown()) return; if (this.i === 2) return off(G.auntie.pos) < 2.6 ? ['Give Auntie her order', () => { this.i = 3; this.time = 0; hold(null); G.say(G.auntie, 'Wah, so fast. Good boy.', 4); play('perfect'); }] : null;
      const S = this.i ? this.yo : this.tea; return off(spot(S, ...S.till)) < 1.8 ? [this.i ? 'Collect froyo (Auntie paid)' : 'Collect milk tea (Auntie paid)', () => { play('perfect'); G.say(S.who, this.i ? 'This one 1.2 kg ah. Your auntie serious.' : 'Order for Auntie Mei! Less sugar!', 3); this.i++; hold(this.i === 2 ? 'both' : 'tea'); if (this.i === 2) this.time = this.left = 75; }] : null; },
    ok() { if (this.i > 2) return true; const S = this.i ? this.yo : this.tea; this.p = this.i === 2 ? G.auntie.pos : spot(S, ...S.till); return false; },
    late() { this.i = 1; this.time = 0; hold('tea'); play('fail'); toast('It melted. Go back for another cup, Auntie is watching the chat.'); } };

  const chope = { t: 'Chope King', chat: [[A, 'RC gathering at 7pm. Need four tables. Every table must chope.'], [A, 'I put tissue packets in your pocket already. Don\'t ask when.']], time: 150,
    obj() { return `Put a tissue packet on each table (${this.done ?? 0} of 4)`; },
    go() { this.done = 0; const c = (n, x) => { const S = shop(n, x); return spot(S, -S.w / 2 + .95, -2.4); }; this.l = [spot(shop('CHAGEH', 0), 2.1, -3), c('KOI PLA TEA', 2), spot(shop('YO-CHIO', 40), 3.6, -3.55), c('LIHO LEH', 56)].map(p => ({ p })); this.l[2].at = spot(shop('YO-CHIO', 40), 4.25, -2.5); },
    use() { const s = lowDown() && this.l.find(s => !s.o && off(s.p) < 1.9); return s ? ['Chope this table', () => { const q = s.at || s.p; s.o = prop('tissue', q.x, .15 + .8, q.z); this.done++; play('chime'); toast(pick(['Table choped. This is legally binding.', 'One tissue packet. Zero questions.', 'Nobody will dare touch it.'])); burst(s.p.clone().setY(1.2), 20, 3); }] : null; },
    ok() { this.p = this.l.filter(s => !s.o).map(s => s.p).sort((a, b) => off(a) - off(b))[0]; return this.done > 3; }, clean() { this.l?.forEach(s => s.o && scene.remove(s.o)); this.l = null; } };

  const bandit = { t: 'Blind Box Bandit', chat: [['Pop Maht staff', 'HELP! Someone take the last secret edition and run!!'], [A, 'That one is for my grandson. Catch him. Smack or slipper, up to you.']], obj: 'Chase the bandit and smack him, or throw your slipper', time: 120,
    go() { const S = shop('POP MAHT', 71), [x, z] = S.W(0, 2.2), c = this.c = spawn('Male_Adult_08', x, z, 'bandit'); c.state = 'dash'; c.wait = 25; c.puff = rand(9, 12); bags(c); c.play('m_idle_nervous_02', 0);
      c.brain = dt => { const h = G.hero.pos; if (!c.run) { c.face(h.x, h.z, dt * 5); if (off(c.pos) < 11 || (c.wait -= dt) < 0) { c.run = true; G.say(c, 'Finders keepers!', 3); c.at = nearest(c.pos); c.to = null; } return; }
        if ((c.puff -= dt) < 0) { if (!c.rest) { c.rest = true; c.play('m_idle_nervous_02', .2, 1.4); G.say(c, pick(['Wait… stitch…', 'Time out! Time out!', 'I only got 2.4 fail…']), 1.6); } if (c.puff < -1.7) { c.puff = rand(8, 12); c.rest = false; c.play('m_run_fast_01', .2, 1.1); } return; }
        if (c.to == null) { let b = -1e9; for (const k of nodes[c.at].n) { const q = nodes[k]; if (q.k) continue; const s = Math.hypot(q.x - h.x, q.z - h.z) - (k === c.prev ? 14 : 0) + rand(0, 5); if (s > b) { b = s; c.to = k; } } c.to ??= c.at; c.stuck = 0; c.play('m_run_fast_01', .2, 1.1); }
        const q = nodes[c.to]; if (moveTo(c, q.x, q.z, 5.3, dt) || (c.stuck += dt) > 9) { c.prev = c.at; c.at = c.to; c.to = null; } }; },
    ok() { this.p = this.c.pos; if (this.c.fall || this.c.state === 'flee') { toast('Secret edition recovered. Box slightly dented.'); return true; } return false; }, clean() { if (this.c && G.chars.includes(this.c)) kill(this.c); this.c = null; } };

  const durian = { t: 'Smuggle the Durian', chat: [['Uncle Durian', 'Boss, one Mao Shan Wang for my friend at Somerset MRT. Very discreet.'], ['Uncle Durian', 'Officers can smell from 200 metres. If kena chase, go up the Toob.']],
    obj() { return this.i ? 'Get the durian to the MRT entrance without getting caught' : 'Pick up the durian at Emerald Hill'; },
    go() { this.i = 0; this.from = V(3, .15, -36); this.to = V(10.5, .15, SZ(10.5) - 9.3); this.o = prop('crate', 3, .15, -37.2); this.b = G.busts; this.sniff = 0; },
    use() { return !this.i && lowDown() && off(this.from) < 2.6 ? ['Pick up the durian', () => { this.i = 1; this.b = G.busts; this.calm = 0; this.far = false; hold('durian'); play('chime'); toast('Walk normally. Nobody knows. Yet.'); }] : null; },
    ok() { this.p = this.i ? this.to : this.from; if (!this.i) return false; if (G.busts !== this.b) { this.i = 0; hold(null); toast('Durian confiscated. Uncle has one more.'); return false; }
      if ((this.sniff -= .016) < 0) { this.sniff = 1.6; const c = G.chars.filter(c => c.role === 'civ' && c.pos.distanceTo(G.hero.pos) < 7).sort(() => Math.random() - .5)[0]; if (c) G.say(c, pick(['Who brought DURIAN?!', 'Eh, shiok smell.', 'Is it gas leak?', 'Mao Shan Wang! Which stall?', 'I calling town council.'])); }
      if (!this.far && off(this.from) > 17) { this.far = true; star(2, this.from); toast('Officers smell it! They are behind you. Run!'); }
      if (G.stars || !this.far) this.calm = 0; else if ((this.calm += .016) > 16) { this.calm = 0; star(1); toast('Somebody complained about the smell.'); }
      if (off(this.to) < 2.6 && lowDown()) { hold(null); toast('Delivered. This conversation never happened.'); return true; } return false; }, clean() { if (this.o) scene.remove(this.o); this.o = null; hold(null); } };

  const toob = { t: 'Toob Boss', chat: [[A, 'One podcast fellow blocking the whole Toob. People cannot cross the road.'], [A, 'Take the escalator up. Stand still, it will bring you. Then mog him.']],
    obj() { return G.hero.pos.y > 6 ? 'Mog the podcaster blocking the Toob' : 'Ride the escalator up to the Toob'; },
    go() { this.m = G.chars.find(c => c.role === 'mogger' && !c.beaten && !c.fall && c.state !== 'flee' && c.pos.y > 6); if (!this.m) { this.m = spawnMogger(2, tubeW(0, 2), 1); this.m.pos.y = TUBE.y; } }, ok() { this.p = this.m.pos; return !!this.m.beaten; } };

  const curry = { t: 'Curry Puff Express', chat: [[A, 'Good boy. Now help me deliver curry puff. Still hot ah.'], ['Uncle Kopi', 'Take any car lah. I never see anything.']], time: 130,
    obj() { return X.car() ? `Drive through the curry puff drops (${this.i ?? 0} of 3)` : 'Get in a car: walk up to one and press E'; },
    go() { this.i = 0; this.d = [V(150, 0, OZ(150)), V(193.6, 0, 42.4), V(-40, 0, SZ(-40))]; },
    ok() { const car = X.car(), q = this.d[this.i]; if (car) { this.p = q; this.r = 4; if (q && Math.hypot(car.g.position.x - q.x, car.g.position.z - q.z) < 6) { this.i++; play('chime'); toast(`Curry puff ${this.i} of 3 delivered`); burst(car.g.position.clone().setY(1.5), 40, 7); } } else { const c = G.cars.filter(c => !c.ai && Math.abs(c.speed || 0) < 1).sort((a, b) => off(a.g.position) - off(b.g.position))[0]; this.p = c?.g.position; this.r = 2.6; } return this.i > 2; } };

  const story = [
    { t: 'Siam Lah', chat: [[A, 'Boy ah, the TokTok people dancing outside 313 again. Shoppers cannot walk!!'], [A, 'You take my slipper. You know what to do.']], obj: 'Smack the TokTok crew outside 313', go() { this.c = spawnCrew(0); this.p = V(-20, 0, 12.6); }, ok() { return !this.c.live; } },
    { t: 'Jaw War', chat: [[A, 'Now got one boy at the 313 linkway stand there touch his jaw 40 minutes already.'], [A, 'Customers scared. Go and out-mog him.']], obj: 'Find Jawline Jayden in the 313 linkway and mog him', go() { this.m = spawnMogger(0, [-48, 57], 0); this.p = V(-48, 0, 57); }, ok() { return !!this.m.beaten; } },
    order,
    { t: 'Livestream Panic', chat: [[A, 'ALAMAK two crews going LIVE at Triple Wan Somerset and skate park!!'], [A, 'Stop them before 10k viewers or MP will call me.']], time: 150, obj() { return `Clear both crews before they go viral (${this.a ? 2 - [this.a, this.b].filter(c => c.live).length : 0} of 2)`; }, go() { this.a = spawnCrew(3); this.b = spawnCrew(2); }, ok() { this.p = nearCrew([this.a, this.b]); return !this.a.live && !this.b.live; }, clean() { dropCrew(this.a); dropCrew(this.b); } },
    chope, toob, curry, bandit, durian,
    { t: 'The Final Mog', chat: [[A, 'Boy. This is the big one. Whole flash mob at skate park.'], [A, 'And their leader is there… Sigma Kelvin. He never blink before.']], obj() { return this.c?.live ? 'Break up the flash mob at the skate park' : 'Walk up to Sigma Kelvin and press E to mog him'; }, go() { this.c = spawnCrew(2, 8); this.b = spawn(CAST.boss, 20, 138, 'mogger'); Object.assign(this.b, { label: 'Sigma Kelvin', taunt: 'I have not blinked since 2019.', bye: 'He… blinked me.', lvl: 3, boss: true, state: 'pose', locked: true, yaw: Math.PI }); this.b.play('m_idle_neutral_01', 0); }, ok() { if (!this.c.live && this.b.locked) { this.b.locked = false; G.say(this.b, 'So. The slipper guy.', 4); toast('Sigma Kelvin is waiting. Walk up and press E.'); } this.p = this.c.live ? V(9, 0, 131) : this.b.pos; return !!this.b.beaten; }, end: true },
  ];

  let lastK = -1; const again = (m, line) => ({ ...m, boot: false, chat: [[A, line]] });
  const odd = () => { // endless jobs, never the same kind twice in a row
    let k; do k = Math.random() * 7 | 0; while (k === lastK); lastK = k;
    if (k === 0) { const i = pick(crewSpots.map((_, i) => i).filter(i => !G.crews.some(c => c.i === i))), s = crewSpots[i]; return { t: 'Encore', chat: [[A, `They are back. ${s.n}. Bring slipper.`]], obj: `Clear the crew at ${s.n}`, go() { this.c = spawnCrew(i, 4 + Math.random() * 4 | 0) || G.crews.find(c => c.i === i); this.p = V(s.x, 0, s.z); }, ok() { return !this.c.live; } }; }
    if (k === 1) { const s = pick(mogSpots); return { t: 'Aura Dispute', chat: [[A, 'One more face problem. Go and settle.']], obj: 'Find the mogger and out-mog him', go() { this.m = spawnMogger(Math.random() * 4 | 0, s, 1 + Math.random() * 3 | 0); }, ok() { this.p = this.m.pos; return !!this.m.beaten; } }; }
    return [again(order, 'Same order. This time don\'t shake it.'), again(chope, 'Another gathering. Same four tables.'), again(bandit, 'New blind box drop. New bandit.'), again(durian, 'Uncle Durian got repeat customer.'), again(curry, 'Curry puff batch two. Faster.')][k - 2];
  };
  return { story, odd };
}

export const DARES = [ // side challenges, checked a few times a second
  ['piak', 'Smack 3 dancers in one streak', G => G.combo >= 3], ['snipe', 'Hit someone with your slipper from 15 m away', G => G.f.snipe], ['ride', 'Ride an escalator up to the Toob', G => G.f.top], ['hop', 'Jump on a moving escalator', G => G.f.hop], ['shops', 'Buy something from 5 different shops', G => G.f.shops.size >= 5, G => `${Math.min(5, G.f.shops.size)} of 5`],
  ['fit', 'Wear fresh drip and new running shoes', G => G.drip && G.shoes], ['bus', 'Drive bus 65', G => G.f.bus], ['fast', 'Hit 110 km/h on wet roads', G => G.f.kmh >= 110], ['ghost', 'Lose the officers from 3 stars', G => G.f.ghost], ['tissue', 'Collect all 10 tissue packets', G => G.tissue >= 10, G => `${G.tissue} of 10`], ['box', 'Open 3 blind boxes', G => G.f.boxes >= 3, G => `${Math.min(3, G.f.boxes)} of 3`], ['rich', 'Hold $2,000 at once', G => G.cash >= 2000],
];
