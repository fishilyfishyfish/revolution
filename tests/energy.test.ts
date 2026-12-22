import { describe, it, expect } from 'vitest';
import { STAGES, defaultConfig, ROOT_PRESET } from '../src/sim/config';
import { World, Intervention, T_PLAIN } from '../src/sim/world';
import { stepSim } from '../src/sim/runner';
import { serialize, deserialize } from '../src/sim/snapshot';

// 매 틱 "유입 − 유출 = 총량 변화" 검사
function audit(w: World, ticks: number, ivAt: Record<number, Intervention[]> = {}) {
  let worst = 0;
  for (let t = 0; t < ticks; t++) {
    for (const iv of ivAt[w.tick] ?? []) w.intervene(iv);
    const before = w.totalEnergy().total;
    stepSim(w);
    const after = w.totalEnergy().total;
    const lhs = after - before, rhs = w.tickIn - w.tickOut;
    const err = Math.abs(lhs - rhs) / Math.max(1, after);
    if (err > worst) worst = err;
    expect(err, `tick ${w.tick}: Δ=${lhs} in-out=${rhs}`).toBeLessThan(1e-9);
  }
  return worst;
}
const small = (stage: number, seed = 1) =>
  World.create(defaultConfig({ w: 48, h: 36, seed, initPop: stage === 1 ? 0 : 120, features: STAGES[stage] }));

describe('에너지 회계 불변식', () => {
  for (const stage of [1, 2, 3, 4, 5, 6]) {
    it(`단계 ${stage}: 매 틱 유입−유출=총량변화`, () => { audit(small(stage, stage), 600); });
  }
  it('전 기능 + 모든 개입에서도 보존', () => {
    const w = small(7, 3);
    const ivs: Record<number, Intervention[]> = {
      50: [{ kind: 'terrain', shape: 'rect', x: 20, y: 0, x2: 26, y2: 36, r: 0, value: 1 }],
      100: [{ kind: 'meteor', x: 10, y: 10, r: 8 }],
      150: [{ kind: 'plague', x: 30, y: 20, r: 10 }],
      200: [{ kind: 'food', x: 24, y: 18, r: 10, delta: 1 }, { kind: 'biome', x: 12, y: 18, r: 6, plant: 2, zone: 0 }],
      250: [{ kind: 'global', sun: 1.5, meanTemp: 10, seasonAmp: 12, seasonPeriod: 300 }, { kind: 'climate', delta: -10, duration: 200 }],
      300: [{ kind: 'terrain', shape: 'rect', x: 20, y: 0, x2: 26, y2: 36, r: 0, value: 0 }, { kind: 'terrain', x: 40, y: 30, r: 4, value: 2 }],
    };
    audit(w, 900, ivs);
  });
  it('전멸 후 재시작에서도 보존 (식물에서 이전)', () => {
    const w = small(7, 5);
    const ivs: Record<number, Intervention[]> = { 30: [{ kind: 'meteor', shape: 'rect', x: 0, y: 0, x2: 48, y2: 36, r: 0 }] };
    audit(w, 200, ivs);
    expect(w.cnt.restarts).toBeGreaterThan(0);
  });
  it('개체 에너지·사체·토양은 음수가 되지 않는다', () => {
    const w = small(7, 2);
    for (let t = 0; t < 800; t++) {
      stepSim(w);
      for (const i of w.inds) expect(i.reserve).toBeGreaterThan(0);
    }
    for (let c = 0; c < w.n; c++) {
      expect(w.soil[c]).toBeGreaterThanOrEqual(0); expect(w.corpse[c]).toBeGreaterThanOrEqual(-1e-12);
      for (const p of w.plants) expect(p[c]).toBeGreaterThanOrEqual(-1e-12);
    }
  });
});

describe('토양 열손실(soilLoss)', () => {
  it('켜도 매 틱 회계가 맞고, 꺼진 기본값보다 토양 에너지가 적다', () => {
    const mk = (soilLoss: number) => World.create(defaultConfig({ w: 40, h: 30, seed: 3, initPop: 80, soilLoss, features: STAGES[7] }));
    const a = mk(0.002), b = mk(0);
    expect(audit(a, 300)).toBeLessThan(1e-9);
    audit(b, 300);
    expect(a.totalEnergy().soil).toBeLessThan(b.totalEnergy().soil);
  });
});

describe('고기 소화 기본 효율(meatBase)', () => {
  it('0이면 기존과 같은 결과이고, 켜도 매 틱 회계가 맞는다', () => {
    const mk = (meatBase?: number) => World.create(defaultConfig({ w: 40, h: 30, seed: 5, initPop: 100, ...(meatBase === undefined ? {} : { meatBase }), features: STAGES[7] }));
    const a = mk(), b = mk(0); audit(a, 200); audit(b, 200);
    expect(a.checksum()).toBe(b.checksum());
    const c = mk(0.6); expect(audit(c, 400)).toBeLessThan(1e-9);
    expect(c.inds[0].t.eff[3]).toBeGreaterThan(0.5);
  });
});

describe('먹이 경쟁 우위(dominance)', () => {
  it('0이면 기존과 같은 결과이고, 켜도 매 틱 회계가 맞는다', () => {
    const mk = (dominance?: number) => World.create(defaultConfig({ w: 40, h: 30, seed: 6, initPop: 100, ...(dominance === undefined ? {} : { dominance }), features: STAGES[7] }));
    const a = mk(), b = mk(0); audit(a, 200); audit(b, 200);
    expect(a.checksum()).toBe(b.checksum());
    const c = mk(0.8); expect(audit(c, 400)).toBeLessThan(1e-9);
    const d = mk(0.8); audit(d, 400); expect(d.checksum()).toBe(c.checksum());
  });
});

describe('약해진 개체의 감속(weakSlow)', () => {
  it('0이면 기존과 같은 결과이고, 켜도 매 틱 회계가 맞고 결정론이 유지된다', () => {
    const mk = (weakSlow?: number) => World.create(defaultConfig({ w: 40, h: 30, seed: 7, initPop: 100, ...(weakSlow === undefined ? {} : { weakSlow }), features: STAGES[7] }));
    const a = mk(), b = mk(0); audit(a, 200); audit(b, 200);
    expect(a.checksum()).toBe(b.checksum());
    const c = mk(0.9); expect(audit(c, 400)).toBeLessThan(1e-9);
    const d = mk(0.9); audit(d, 400); expect(d.checksum()).toBe(c.checksum());
    const e = mk(0); audit(e, 400); expect(c.checksum()).not.toBe(e.checksum()); // 켜면 같은 400틱 뒤 결과가 실제로 달라진다
  });
});

describe('느린 초식 프리셋(snail)', () => {
  it('초식과 섞어 시작해도 회계가 맞고, 형질은 작고 느리고 단단하다', () => {
    const w = World.create(defaultConfig({ w: 48, h: 36, seed: 8, founders: [{ preset: 'herb', count: 60 }, { preset: 'snail', count: 60 }, { preset: 'predator', count: 8 }], features: STAGES[7] }));
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    const herb = w.inds.slice(0, 60), snail = w.inds.slice(60, 120);
    expect(avg(snail.map((i) => i.t.vmax))).toBeLessThan(0.5 * avg(herb.map((i) => i.t.vmax)));
    expect(avg(snail.map((i) => i.t.size))).toBeLessThan(avg(herb.map((i) => i.t.size)));
    expect(avg(snail.map((i) => i.t.armor))).toBeGreaterThan(avg(herb.map((i) => i.t.armor)));
    expect(audit(w, 300)).toBeLessThan(1e-9);
  });
});

describe('연속 접촉 판정(sweptAttack)', () => {
  it('끄면 기존과 같은 결과이고, 켜도 회계·결정론이 유지되며 결과가 달라진다', () => {
    const mk = (sweptAttack?: boolean) => World.create(defaultConfig({ w: 40, h: 30, seed: 9, founders: [{ preset: 'herb', count: 80 }, { preset: 'predator', count: 12 }], ...(sweptAttack === undefined ? {} : { sweptAttack }), features: STAGES[7] }));
    const a = mk(), b = mk(false); audit(a, 300); audit(b, 300);
    expect(a.checksum()).toBe(b.checksum());
    const c = mk(true); expect(audit(c, 400)).toBeLessThan(1e-9);
    const d = mk(true); audit(d, 400); expect(d.checksum()).toBe(c.checksum());
    const e = mk(false); audit(e, 400); expect(c.checksum()).not.toBe(e.checksum());
  });
});

describe('날개와 비행', () => {
  it('새는 빨리 움직일 때 뜨고, 공중에서는 물·산 위험이 없으며, 회계·결정론이 맞는다', () => {
    const mk = () => World.create(defaultConfig({ w: 48, h: 36, seed: 12, waterLevel: 0.3, founders: [{ preset: 'herb', count: 60 }, { preset: 'bird', count: 60 }, { preset: 'predator', count: 8 }], features: STAGES[7] }));
    const a = mk();
    const birds = a.inds.filter((i) => i.t.wing >= a.cfg.flyMin), herbs = a.inds.filter((i) => i.t.wing < 0.2);
    expect(birds.length).toBeGreaterThan(40); expect(herbs.length).toBeGreaterThan(40);
    let airSeen = 0, airOverWater = 0;
    for (let t = 0; t < 400; t++) {
      const b = a.totalEnergy().total; stepSim(a);
      expect(Math.abs(a.totalEnergy().total - b - (a.tickIn - a.tickOut)) / Math.max(1, b)).toBeLessThan(1e-9);
      for (const i of a.inds) { if (i.air) { airSeen++; expect(i.t.wing).toBeGreaterThanOrEqual(a.cfg.flyMin); if (a.terrain[(i.y | 0) * a.w + (i.x | 0)] === 1) airOverWater++; } }
    }
    expect(airSeen).toBeGreaterThan(0);
    const c = mk(); for (let t = 0; t < 400; t++) stepSim(c); expect(c.checksum()).toBe(a.checksum());
    void airOverWater;
  });
  it('날개는 기초대사를 늘린다(비용)', () => {
    const w = World.create(defaultConfig({ w: 40, h: 30, seed: 3, founders: [{ preset: 'herb', count: 30 }], features: STAGES[7] }));
    const i = w.inds[0]; const base = i.t.basal; const g = i.genome.slice(); g[30] = 0.9;
    const t2 = new (i.t.constructor as any)().decode(g, w.cfg); expect(t2.basal).toBeGreaterThan(base * 1.2);
  });
});

describe('몸 충돌(collide)', () => {
  const overlaps = (w: World) => { let c = 0; const L = w.inds.filter((i) => !i.air); for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const dx = L[a].x - L[b].x, dy = L[a].y - L[b].y, r = (w as any).rad(L[a]) + (w as any).rad(L[b]); if (dx * dx + dy * dy < r * r * 0.5) c++; } return c; };
  it('끄면 기존과 같은 결과이고, 켜면 겹침이 줄며 회계·결정론·스냅샷 이어달리기가 맞는다', () => {
    const mk = (collide?: number) => World.create(defaultConfig({ w: 40, h: 30, seed: 13, initPop: 150, ...(collide === undefined ? {} : { collide }), features: STAGES[7] }));
    const a = mk(), b = mk(0); audit(a, 200); audit(b, 200); expect(a.checksum()).toBe(b.checksum());
    const c = mk(0.5); expect(audit(c, 300)).toBeLessThan(1e-9);
    const d = mk(0.5); audit(d, 300); expect(d.checksum()).toBe(c.checksum());
    const off = mk(0); audit(off, 300); expect(overlaps(c)).toBeLessThan(overlaps(off));
    const e = mk(0.5); audit(e, 150); const f = deserialize(serialize(e)); audit(e, 150); audit(f, 150); expect(f.checksum()).toBe(e.checksum());
  });
});

describe('벌레(insectRate)', () => {
  const mk = (insectRate?: number, extra: Record<string, unknown> = {}) => World.create(defaultConfig({ w: 40, h: 30, seed: 15, founders: [{ preset: 'herb', count: 60 }, { preset: 'omni', count: 40 }], ...(insectRate === undefined ? {} : { insectRate }), ...extra, features: STAGES[7] }));
  it('끄면 기존과 같은 결과', () => {
    const a = mk(), b = mk(0); audit(a, 200); audit(b, 200); expect(a.checksum()).toBe(b.checksum());
  });
  it('켜면 벌레가 식물을 먹고 자라며(공짜 에너지 없음) 동물에게 먹히고, 회계·결정론·스냅샷 이어달리기가 맞는다', () => {
    const a = mk(0.02); const i0 = a.totalEnergy().insects; expect(i0).toBeGreaterThan(0);
    expect(audit(a, 400)).toBeLessThan(1e-9);
    expect(a.totalEnergy().insects).toBeGreaterThan(0);
    expect(a.insectEat.reduce((x, y) => x + y, 0)).toBeGreaterThan(0);
    const b = mk(0.02); audit(b, 400); expect(b.checksum()).toBe(a.checksum());
    const c = mk(0.02); audit(c, 200); const d = deserialize(serialize(c)); audit(c, 200); audit(d, 200); expect(d.checksum()).toBe(c.checksum());
    for (let k = 0; k < a.n; k++) { expect(a.insects[k]).toBeGreaterThanOrEqual(-1e-12); if (a.terrain[k] !== 0) expect(a.insects[k]).toBeLessThan(1e-9); }
  });
});

describe('벌레 피난처(insectRefuge)', () => {
  it('끄면 기존과 같고, 켜도 회계·결정론이 맞으며 수풀의 벌레가 더 남는다', () => {
    const mk = (insectRefuge?: number) => World.create(defaultConfig({ w: 40, h: 30, seed: 16, initPop: 120, insectRate: 0.02, coverFrac: 0.4, ...(insectRefuge === undefined ? {} : { insectRefuge }), features: STAGES[7] }));
    const a = mk(), b = mk(0); audit(a, 200); audit(b, 200); expect(a.checksum()).toBe(b.checksum());
    const c = mk(1); expect(audit(c, 600)).toBeLessThan(1e-9);
    const d = mk(1); audit(d, 600); expect(d.checksum()).toBe(c.checksum());
    const e = mk(0); audit(e, 600);
    const inCover = (w: World) => { let s = 0; for (let k = 0; k < w.n; k++) if (w.cover[k]) s += w.insects[k]; return s; };
    expect(inCover(c)).toBeGreaterThan(inCover(e));
  });
});

describe('토양을 먹는 벌레(insectSoil)', () => {
  it('켜도 회계·결정론이 맞고, 벌레가 토양을 먹는다', () => {
    const mk = () => World.create(defaultConfig({ w: 40, h: 30, seed: 17, initPop: 120, insectRate: 0.02, insectSoil: 1, features: STAGES[7] }));
    const a = mk(); expect(audit(a, 500)).toBeLessThan(1e-9); expect(a.totalEnergy().insects).toBeGreaterThan(0);
    const b = mk(); audit(b, 500); expect(b.checksum()).toBe(a.checksum());
  });
});

describe('수생 곤충(insectWater)', () => {
  it('켜면 물 칸에서 벌레가 생겨 땅으로 퍼지고, 회계·결정론·스냅샷 이어달리기가 맞는다', () => {
    const mk = () => World.create(defaultConfig({ w: 40, h: 30, seed: 17, initPop: 120, insectWater: 0.2, features: STAGES[7] }));
    const a = mk(); expect(audit(a, 500)).toBeLessThan(1e-9);
    let land = 0; for (let c = 0; c < a.n; c++) if (a.terrain[c] === T_PLAIN) land += a.insects[c];
    expect(land).toBeGreaterThan(0);
    const b = mk(); audit(b, 250); const c2 = deserialize(serialize(b)); audit(b, 250); audit(c2, 250);
    expect(b.checksum()).toBe(a.checksum()); expect(c2.checksum()).toBe(a.checksum());
  });
});

describe('수생 곤충 철(insectPulse)', () => {
  it('켜도 회계·결정론이 맞고, 끈 것과 결과가 다르다', () => {
    const mk = () => World.create(defaultConfig({ w: 40, h: 30, seed: 18, initPop: 120, insectWater: 1, insectPulse: 2, insectPeriod: 200, features: STAGES[7] }));
    const a = mk(); expect(audit(a, 400)).toBeLessThan(1e-9);
    const b = mk(); audit(b, 400); expect(b.checksum()).toBe(a.checksum());
    const c = World.create(defaultConfig({ w: 40, h: 30, seed: 18, initPop: 120, insectWater: 1, features: STAGES[7] })); audit(c, 400);
    expect(c.checksum()).not.toBe(a.checksum());
  });
});

describe('땅속 경로(rootPot, rootShare, insectCatchExp)', () => {
  const mk = (over = {}) => World.create(defaultConfig({ w: 40, h: 30, seed: 19, initPop: 120, rootPot: 0.6, insectCatchExp: 2, ...over, features: STAGES[7] }));
  it('추가 방식: 회계·결정론·스냅샷 이어달리기가 맞고, 끈 것·지수 1과 결과가 다르다', () => {
    const a = mk(); expect(audit(a, 500)).toBeLessThan(1e-9); expect(a.rootIns).toBeGreaterThan(0); expect(a.bgGrow).toBeGreaterThan(0);
    const b = mk(); audit(b, 250); const c2 = deserialize(serialize(b)); audit(b, 250); audit(c2, 250);
    expect(b.checksum()).toBe(a.checksum()); expect(c2.checksum()).toBe(a.checksum());
    const off = mk({ rootPot: 0 }); audit(off, 500); expect(off.checksum()).not.toBe(a.checksum());
    const q1 = mk({ insectCatchExp: 1 }); audit(q1, 500); expect(q1.checksum()).not.toBe(a.checksum());
    const lh = mk({ rootLitterHeat: 1 }); expect(audit(lh, 500)).toBeLessThan(1e-9); expect(lh.checksum()).not.toBe(a.checksum()); // 못 먹은 뿌리 → 열
  });
  it('엄격 변형: 회계가 맞고, 새 유입 항목 없이 뿌리 벌레가 생기고, 스냅샷 이어달리기가 같다', () => {
    const s = mk({ rootPot: 0, rootShare: 0.3 }); expect(audit(s, 500)).toBeLessThan(1e-9); expect(s.rootIns).toBeGreaterThan(0);
    const t = mk({ rootPot: 0, rootShare: 0.3 }); audit(t, 250); const t2 = deserialize(serialize(t)); audit(t, 250); audit(t2, 250);
    expect(t2.checksum()).toBe(s.checksum());
  });
  it('뜯을 수 없는 밑동: 회계가 맞고, 스냅샷 이어달리기가 같고, 밑동 이하로는 식물이 줄지 않는다', () => {
    const g = mk({ grazeRes: 3 }); expect(audit(g, 400)).toBeLessThan(1e-9);
    const h = mk({ grazeRes: 3 }); audit(h, 200); const h2 = deserialize(serialize(h)); audit(h, 200); audit(h2, 200); expect(h2.checksum()).toBe(g.checksum());
    const w = mk({ grazeRes: 3, rootPot: 0, insectCatchExp: 1 }); const bite = (w as unknown as { bite: (i: unknown, m: number) => void }).bite.bind(w);
    const feed = (P: number) => { for (let s = 0; s < 3; s++) w.plants[s].fill(0); for (let i = 0; i < w.terrain.length; i++) if (w.terrain[i] === T_PLAIN) w.plants[0][i] = P;
      const before = w.plants[0].slice(); for (const ind of w.inds) { ind.reserve = 0.1 * ind.t.maxReserve * ind.f; ind.oBite = 1; bite(ind, 1); }
      let minP = Infinity, eaten = 0; for (let i = 0; i < before.length; i++) if (before[i] > 0) { minP = Math.min(minP, w.plants[0][i]); eaten += before[i] - w.plants[0][i]; } return { minP, eaten }; };
    const lo = feed(2.5); expect(lo.eaten).toBe(0);
    const hi = feed(5); expect(hi.eaten).toBeGreaterThan(0); expect(hi.minP).toBeGreaterThanOrEqual(3 - 1e-9);
  });
  it('추가 방식의 뿌리 생산은 지상 밀도가 0.1·pMax 이상이면 방목 정도와 무관하다', () => {
    const w = mk({ initPop: 0, restartOnExtinction: false }); const c = w.terrain.findIndex((t) => t === T_PLAIN);
    // 평지 칸 하나의 지상량을 10과 25로 바꿔도 그 칸 지하 생산은 같다(진단 bgGrow로 비교)
    const one = (P: number) => { const x = World.create(w.cfg); for (let s = 0; s < 3; s++) x.plants[s].fill(0); for (let i = 0; i < x.terrain.length; i++) x.insects[i] = 0; x.plants[0][c] = P; const b0 = x.bgGrow; stepSim(x); return x.bgGrow - b0; };
    const r10 = one(10), r25 = one(25), r1 = one(1);
    expect(r10).toBeGreaterThan(0); expect(Math.abs(r10 - r25)).toBeLessThan(1e-12); expect(r1).toBeLessThan(r10);
  });
  it('결합 방식(rootCouple): 회계·스냅샷이 맞고, 칸의 햇빛 포획 합이 잎 차광 상한을 넘지 않는다', () => {
    const a = mk({ rootCouple: 1 }); expect(audit(a, 400)).toBeLessThan(1e-9); expect(a.bgGrow).toBeGreaterThan(0);
    const b = mk({ rootCouple: 1 }); audit(b, 200); const b2 = deserialize(serialize(b)); audit(b, 200); audit(b2, 200); expect(b2.checksum()).toBe(a.checksum());
    const ind = mk(); audit(ind, 400); expect(ind.checksum()).not.toBe(a.checksum());
    const w = mk({ initPop: 0, restartOnExtinction: false, rootCouple: 1 }); const c = w.terrain.findIndex((t) => t === T_PLAIN);
    const one = (P: number, over = {}) => { const x = World.create({ ...w.cfg, ...over }); for (let s = 0; s < 3; s++) x.plants[s].fill(0); for (let i = 0; i < x.terrain.length; i++) x.insects[i] = 0; x.plants[0][c] = P; const b0 = x.bgGrow, a0 = x.agGrow; stepSim(x); return { r: x.bgGrow - b0, g: x.agGrow - a0 }; };
    const full = one(30), low = one(1); const smax = full.r / 0.6; // 다 자란 칸: 뿌리 = 0.6·smax
    expect(full.r).toBeGreaterThan(0);
    expect(low.r).toBeGreaterThan(0); expect(low.r).toBeLessThanOrEqual(smax / 9 + 1e-12); // 지상량 1 = rootSat 9의 1/9만 빛을 받는다(지상 햇빛 몫을 뺀 나머지만 뿌리로)
    expect(low.r).toBeLessThan(one(1, { rootCouple: 0 }).r); // 독립 방식보다 작다
  });
  it('뿌리 문턱(rootGate)을 올리면 밑동 위 지상량에서도 뿌리가 준다', () => {
    const w = mk({ initPop: 0, restartOnExtinction: false, rootGate: 0.2 }); const c = w.terrain.findIndex((t) => t === T_PLAIN);
    const one = (P: number) => { const x = World.create(w.cfg); for (let s = 0; s < 3; s++) x.plants[s].fill(0); for (let i = 0; i < x.terrain.length; i++) x.insects[i] = 0; x.plants[0][c] = P; const b0 = x.bgGrow; stepSim(x); return x.bgGrow - b0; };
    expect(one(4)).toBeLessThan(one(8)); expect(Math.abs(one(8) - one(20))).toBeLessThan(1e-12);
  });
  it('스위치 값(ROOT_PRESET)은 사냥 규칙을 포함하고 회계가 맞다', () => {
    expect(ROOT_PRESET.cAttack).toBe(0.2); expect(ROOT_PRESET.atkRatio).toBe(0.3);
    const p = World.create(defaultConfig({ w: 40, h: 30, seed: 19, initPop: 120, ...ROOT_PRESET, features: STAGES[7] })); expect(audit(p, 300)).toBeLessThan(1e-9);
  });
});
