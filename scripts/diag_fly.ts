// 진단: 새(날개 ≥ flyMin)·땅 초식·육식의 수와, 구간마다 잡아먹힌/굶어 죽은 개체가 어느 쪽인지(읽기 전용)
// 사용: npx tsx scripts/diag_fly.ts <founders> <seed> [ticks] [every]
import { STAGES, defaultConfig } from '../src/sim/config';
import { World } from '../src/sim/world';
import { stepSim } from '../src/sim/runner';
import { CAUSE } from '../src/sim/lineage';
const fnd = (process.argv[2] ?? 'herb:200,bird:200,predator:30').split(',').map((x) => { const [preset, n] = x.split(':'); return { preset, count: +n }; });
const seed = +(process.argv[3] ?? 1), ticks = +(process.argv[4] ?? 30000), every = +(process.argv[5] ?? 1000);
const w = World.create(defaultConfig({ seed, founders: fnd, features: { ...STAGES[7] } }));
const grp = new Map<number, number>(); // id → 0 땅 초식 / 1 새 / 2 육식
const g = (i: any) => (i.t.diet[3] > 0.5 ? 2 : i.t.wing >= w.cfg.flyMin ? 1 : 0);
const note = () => { for (const i of w.inds) if (!grp.has(i.id)) grp.set(i.id, g(i)); };
note(); let lastN = w.lineage.n; const eaten = [0, 0, 0], starved = [0, 0, 0]; let airT = 0, birdT = 0;
console.log(`${process.argv[2] ?? 'herb:200,bird:200,predator:30'} s${seed}`);
for (let t = 1; t <= ticks; t++) {
  const deadBefore = new Set(w.inds.map((i) => i.id));
  stepSim(w); note();
  for (const id of deadBefore) { if (w.lineage.death[id] === w.tick - 1 || (w.lineage.death[id] >= 0 && w.lineage.death[id] >= w.tick - 1)) { const c = w.lineage.cause[id], k = grp.get(id) ?? 0; if (c === CAUSE.EATEN) eaten[k]++; else if (c === CAUSE.STARVED) starved[k]++; } }
  for (const i of w.inds) if (g(i) === 1) { birdT++; if (i.air) airT++; }
  if (t % every === 0) {
    const n = [0, 0, 0]; for (const i of w.inds) n[g(i)]++;
    console.log(`t${t / 1000}k 땅초식${n[0]} 새${n[1]} 육식${n[2]} | 잡아먹힘[땅${eaten[0]} 새${eaten[1]} 육${eaten[2]}] 굶음[땅${starved[0]} 새${starved[1]} 육${starved[2]}] 새공중비율${(airT / Math.max(1, birdT)).toFixed(2)} 재시작${w.cnt.restarts}`);
    eaten.fill(0); starved.fill(0); airT = 0; birdT = 0;
  }
  void lastN;
}
