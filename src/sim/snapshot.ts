import { Config, defaultConfig } from './config';
import { G, NH, NIN, NOUT, NT, Traits } from './genome';
import { Lineage } from './lineage';
import { Ind, World, SpeciesRec } from './world';

// 구조화 복제 가능한 스냅샷 (타입드 배열 포함). 파일 저장 시 JSON 변환 함수 사용.
export interface Snapshot {
  version: 1;
  layout?: { G: number; NT: number; NIN: number; NH: number; NOUT: number }; // 게놈/뇌 구조 (호환성 검사용)
  cfg: Config; tick: number; rng: number[];
  terrain: Uint8Array; dom: Uint8Array; zone: Uint8Array; sunMul: Float32Array; devast: Uint16Array; pathogen: Float32Array;
  plants: Float64Array[]; soil: Float64Array; corpse: Float64Array;
  indNum: Float64Array; indGenome: Float32Array; indMem?: Float32Array; indLearn?: Float64Array; indWater?: Float64Array; indAir?: Uint8Array; insects?: Float64Array; cover?: Uint8Array; nInd: number;
  lineage: ReturnType<Lineage['pack']>;
  env: { strain: number; sunG: number; meanTempG: number; seasonAmpG: number; seasonPeriodG: number; climShift: number; climTarget: number; climRate: number };
  ledger: { cumIn: number; cumOut: number; cumCosts: number[]; cnt: World['cnt'] };
  spA: any[]; nextSpA: number; spB: any[]; nextSpB: number;
  log: World['log']; pending: World['pending']; events: World['events'];
  history: World['history']; spHist: World['spHist']; hists: World['hists']; dead: boolean;
}

const NF = 14;
const LL = NH * NOUT + NOUT, LS = 2 * LL + 5; // 수명 내 학습 상태(가중치 변화 + 적격 흔적 + 기준선·크기·직전 저장량·번식 지출·유무)
export function serialize(w: World): Snapshot {
  const n = w.inds.length;
  const num = new Float64Array(n * NF), gen = new Float32Array(n * G), mem = new Float32Array(n * NH);
  const learn = w.cfg.learnRate > 0 ? new Float64Array(n * LS) : null;
  const water = w.cfg.thirstRate > 0 ? new Float64Array(n) : null;
  const air = new Uint8Array(n); // 공중 상태(다음 틱 공격 판정에 쓰이므로 저장) // 갈증 옵션의 수분 // 학습을 켠 월드만 저장(Float64: 이어 돌려도 같은 결과)
  w.inds.forEach((i, k) => {
    const o = k * NF;
    num[o] = i.id; num[o + 1] = i.x; num[o + 2] = i.y; num[o + 3] = i.a; num[o + 4] = i.v; num[o + 5] = i.reserve;
    num[o + 6] = i.structE; num[o + 7] = i.age; num[o + 8] = i.species; num[o + 9] = i.speciesB; num[o + 10] = i.inf; num[o + 11] = i.birth; num[o + 12] = i.rec; num[o + 13] = i.hurt;
    gen.set(i.genome, k * G); mem.set(i.mem, k * NH); if (water) water[k] = i.water; air[k] = i.air ? 1 : 0;
    if (learn && i.lw && i.le) { const q = k * LS; learn.set(i.lw, q); learn.set(i.le, q + LL); learn[q + 2 * LL] = i.lbase; learn[q + 2 * LL + 1] = i.lscale; learn[q + 2 * LL + 2] = i.lastRes; learn[q + 2 * LL + 3] = i.birthSpent; learn[q + 2 * LL + 4] = 1; }
  });
  const packSp = (a: SpeciesRec[]) => a.map((s) => ({ ...s, centroid: s.centroid ? s.centroid.slice() : null }));
  return {
    version: 1, layout: { G, NT, NIN, NH, NOUT }, cfg: structuredClone(w.cfg), tick: w.tick, rng: w.rng.getState(),
    terrain: w.terrain.slice(), dom: w.dom.slice(), zone: w.zone.slice(), sunMul: w.sunMul.slice(),
    devast: w.devast.slice(), pathogen: w.pathogen.slice(),
    plants: w.plants.map((p) => p.slice()), soil: w.soil.slice(), corpse: w.corpse.slice(),
    indNum: num, indGenome: gen, indMem: mem, ...(learn ? { indLearn: learn } : {}), ...(water ? { indWater: water } : {}), indAir: air, ...(w.cfg.coverFrac > 0 ? { cover: w.cover.slice() } : {}), ...(w.cfg.insectRate > 0 || w.cfg.insectWater > 0 ? { insects: w.insects.slice() } : {}), nInd: n, lineage: w.lineage.pack(),
    env: { strain: w.strain, sunG: w.sunG, meanTempG: w.meanTempG, seasonAmpG: w.seasonAmpG, seasonPeriodG: w.seasonPeriodG, climShift: w.climShift, climTarget: w.climTarget, climRate: w.climRate },
    ledger: { cumIn: w.cumIn, cumOut: w.cumOut, cumCosts: Array.from(w.cumCosts), cnt: { ...w.cnt } },
    spA: packSp(w.spA), nextSpA: w.nextSpA, spB: packSp(w.spB), nextSpB: w.nextSpB,
    log: structuredClone(w.log), pending: structuredClone(w.pending), events: structuredClone(w.events),
    history: { cols: w.history.cols.slice(), rows: w.history.rows.map((r) => r.slice()) },
    spHist: w.spHist.map(([t, a]) => [t, a.slice()] as [number, number[]]),
    hists: structuredClone(w.hists), dead: w.dead,
  };
}

// 저장 파일이 이 버전과 호환되는지 검사한다. 호환되지 않으면 이유를 돌려준다 (null이면 정상).
export function validateSnapshot(s: any): string | null {
  if (!s || typeof s !== 'object' || s.version !== 1 || !s.cfg || !s.indGenome || !s.lineage) return '이 시뮬레이터가 저장한 파일이 아니에요.';
  const L = s.layout;
  if (L) {
    if (L.G !== G || L.NIN !== NIN || L.NH !== NH || L.NOUT !== NOUT || L.NT !== NT)
      return `다른 버전에서 저장한 파일이에요. 게놈·뇌 구조가 달라서 불러올 수 없어요 (파일 ${L.G} / 현재 ${G}).`;
  } else if (s.nInd > 0 && s.indGenome.length !== s.nInd * G) {
    return `옛 버전에서 저장한 파일이에요. 그 뒤로 형질과 뇌 구조가 늘어나서 불러올 수 없어요 (게놈 길이 ${Math.round(s.indGenome.length / s.nInd)} / 현재 ${G}).`;
  }
  if (!s.terrain || s.terrain.length !== s.cfg.w * s.cfg.h) return '저장 파일의 지도 크기가 맞지 않아요.';
  return null;
}

export function deserialize(s: Snapshot): World {
  // 저장 뒤에 추가된 설정 항목은 현재 기본값으로 채운다 (없으면 undefined → NaN이 퍼진다)
  const saved = structuredClone(s.cfg) as Config;
  const cfg = { ...defaultConfig(), ...saved, features: { ...defaultConfig().features, ...(saved.features ?? {}) } } as Config;
  const w = new World(cfg);
  w.tick = s.tick; w.rng.setState(s.rng);
  w.terrain.set(s.terrain); if (s.cover && s.cover.length === w.n) w.cover.set(s.cover); if (s.insects && s.insects.length === w.n) w.insects.set(s.insects); w.dom.set(s.dom); w.zone.set(s.zone); w.sunMul.set(s.sunMul);
  w.devast.set(s.devast); w.pathogen.set(s.pathogen);
  s.plants.forEach((p, k) => w.plants[k].set(p)); w.soil.set(s.soil); w.corpse.set(s.corpse);
  w.lineage = Lineage.unpack(s.lineage);
  Object.assign(w, s.env);
  w.cumIn = s.ledger.cumIn; w.cumOut = s.ledger.cumOut; w.cumCosts.set(s.ledger.cumCosts); w.cnt = { ...w.cnt, ...s.ledger.cnt };
  const unSp = (a: any[]): SpeciesRec[] => a.map((x) => ({ ...x, centroid: x.centroid ? new Float32Array(x.centroid) : null }));
  w.spA = unSp(s.spA); w.nextSpA = s.nextSpA; w.spB = unSp(s.spB); w.nextSpB = s.nextSpB;
  w.log = structuredClone(s.log); w.pending = structuredClone(s.pending); w.events = structuredClone(s.events);
  w.history = { cols: s.history.cols.slice(), rows: s.history.rows.map((r) => r.slice()) };
  w.spHist = s.spHist.map(([t, a]) => [t, a.slice()] as [number, number[]]);
  w.hists = structuredClone(s.hists); w.dead = s.dead;
  for (let k = 0; k < s.nInd; k++) {
    const o = k * NF; const i = new Ind();
    i.id = s.indNum[o]; i.x = s.indNum[o + 1]; i.y = s.indNum[o + 2]; i.a = s.indNum[o + 3]; i.v = s.indNum[o + 4];
    i.reserve = s.indNum[o + 5]; i.structE = s.indNum[o + 6]; i.age = s.indNum[o + 7];
    i.species = s.indNum[o + 8]; i.speciesB = s.indNum[o + 9]; i.inf = s.indNum[o + 10]; i.birth = s.indNum[o + 11]; i.rec = s.indNum[o + 12]; i.hurt = s.indNum[o + 13];
    i.genome = s.indGenome.slice(k * G, (k + 1) * G);
    if (s.indMem && s.indMem.length === s.nInd * NH) i.mem.set(s.indMem.subarray(k * NH, (k + 1) * NH));
    if (s.indWater && s.indWater.length === s.nInd) i.water = s.indWater[k];
    if (s.indAir && s.indAir.length === s.nInd) i.air = s.indAir[k] === 1;
    if (s.indLearn && s.indLearn.length === s.nInd * LS && s.indLearn[k * LS + 2 * LL + 4] === 1) { const q = k * LS; i.lw = Float32Array.from(s.indLearn.subarray(q, q + LL)); i.le = Float32Array.from(s.indLearn.subarray(q + LL, q + 2 * LL)); i.lbase = s.indLearn[q + 2 * LL]; i.lscale = s.indLearn[q + 2 * LL + 1]; i.lastRes = s.indLearn[q + 2 * LL + 2]; i.birthSpent = s.indLearn[q + 2 * LL + 3]; }
    i.t = new Traits().decode(i.genome, w.cfg);
    i.f = i.structE >= i.t.structE - 1e-9 ? 1 : i.structE / i.t.structE; i.f075 = Math.pow(i.f, 0.75); // 실행 중의 성장 규칙과 똑같이 정리해야 이어 돌린 결과가 같다
    w.inds.push(i);
  }
  return w;
}

// ── JSON 저장/불러오기 (타입드 배열은 base64) ──
function b64(buf: ArrayBufferView): string {
  const u = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  let s = ''; const CH = 0x8000;
  for (let i = 0; i < u.length; i += CH) s += String.fromCharCode(...u.subarray(i, i + CH));
  return btoa(s);
}
function unb64(s: string): ArrayBuffer {
  const bin = atob(s); const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
const TYPES: Record<string, any> = { u8: Uint8Array, u16: Uint16Array, i32: Int32Array, f32: Float32Array, f64: Float64Array };
export function snapshotToJSON(s: Snapshot): string {
  return JSON.stringify(s, (_k, v) => {
    if (ArrayBuffer.isView(v)) {
      const t = Object.entries(TYPES).find(([, C]) => v instanceof C)![0];
      return { __ta: t, b: b64(v) };
    }
    return v;
  });
}
export function snapshotFromJSON(txt: string): Snapshot {
  return JSON.parse(txt, (_k, v) => (v && typeof v === 'object' && v.__ta ? new TYPES[v.__ta](unb64(v.b)) : v));
}
