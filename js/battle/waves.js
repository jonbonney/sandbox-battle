const FIRST_DELAY = 3;
const BREAK_TIME = 7;

// Which insects make up wave n. Ants first; beetles join on wave 2, fire ants
// and roly polies on wave 3, and soldier ants on wave 5.
export function waveSpawns(n) {
  const total = 10 + n * 2 + Math.floor(n * n * 0.3);
  const beetles = n >= 2 ? Math.floor(n / 2) : 0;
  const soldiers = n >= 5 ? Math.floor((n - 3) / 2) : 0;
  const rolyPolies = n >= 3 ? Math.floor((n - 1) / 2) : 0;
  const fire = n >= 3 ? Math.min(total - soldiers - beetles - rolyPolies, Math.floor((n - 2) * 1.5) + 1) : 0;
  const list = [];
  for (let i = 0; i < rolyPolies; i++) list.push("rolyPoly");
  for (let i = 0; i < beetles; i++) list.push("beetle");
  for (let i = 0; i < soldiers; i++) list.push("soldierAnt");
  for (let i = 0; i < fire; i++) list.push("fireAnt");
  while (list.length < total) list.push("ant");
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = list[i];
    list[i] = list[j];
    list[j] = t;
  }
  return list;
}

export function createWaves(options) {
  const insects = options.insects;
  const onWave = options.onWave || function () {};
  const onCleared = options.onCleared || function () {};
  const onChange = options.onChange || function () {};

  let wave = 0;
  let phase = "waiting";
  let timer = FIRST_DELAY;
  let queue = [];
  let total = 0;
  let spawnTimer = 0;
  let lastReport = "";
  let firstBug = null;

  function remaining() {
    return queue.length + insects.aliveCount();
  }

  function report() {
    const info = { wave: wave, phase: phase, remaining: remaining(), total: total, countdown: Math.ceil(timer) };
    const key = info.wave + info.phase + info.remaining + (phase === "fighting" ? "" : info.countdown);
    if (key === lastReport) return;
    lastReport = key;
    onChange(info);
  }

  function startWave() {
    wave += 1;
    queue = waveSpawns(wave);
    total = queue.length;
    spawnTimer = 0;
    firstBug = null;
    phase = "fighting";
    onWave(wave, queue.slice());
  }

  function update(dt) {
    if (phase === "waiting" || phase === "break") {
      timer -= dt;
      if (timer <= 0) startWave();
    } else if (phase === "fighting") {
      spawnTimer -= dt;
      if (queue.length && spawnTimer <= 0 && insects.canSpawn()) {
        const bug = insects.spawn(queue.pop());
        if (queue.length === total - 1) firstBug = bug;
        spawnTimer = Math.max(0.35, 1.5 - wave * 0.1) * (0.6 + Math.random() * 0.8);
      }
      if (!queue.length && insects.aliveCount() === 0) {
        phase = "break";
        timer = BREAK_TIME;
        onCleared(wave);
      }
    }
    report();
  }

  return {
    update: update,
    wave: function () { return wave; },
    // True once every bug in the wave is out and only the stragglers are left.
    allSpawned: function () { return phase === "fighting" && queue.length === 0; },
    // The wave's first bug, so the player can see where the wave is coming from.
    firstBug: function () { return phase === "fighting" ? firstBug : null; }
  };
}
