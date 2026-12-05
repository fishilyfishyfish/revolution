// 진단: 토양형 벌레 보정. 인자: 성장률 사망률 셀당한도 토양기준량 [수생곤충] (시드1, 30k틱, 6k마다 출력)
import { STAGES, defaultConfig } from '../src/sim/config';
import { World } from '../src/sim/world';
import { stepSim } from '../src/sim/runner';
const [rate, die, K, keep, iw] = [+process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5], +(process.argv[6] ?? 0)];
const w = World.create(defaultConfig({ seed: 1, founders: [{ preset: 'herb', count: 300 }], insectRate: rate, insectDie: die, insectMax: K, insectSoil: 1, insectSoilKeep: keep, insectWater: iw, features: { ...STAGES[7] } }));
let line = `r${rate} d${die} K${K} keep${keep} w${iw}:`; let pi = new Float64Array(3), pp = new Float64Array(3);
for (let t = 1; t <= 30000; t++) { stepSim(w); if (t % 6000 === 0) { const e = w.totalEnergy(); const ie = w.insectEat.map((x, k) => x - pi[k]), pe = w.plantEat.map((x, k) => x - pp[k]); pi = w.insectEat.slice(); pp = w.plantEat.slice(); const n = Math.max(1, w.inds.length); let dm = 0; for (const i of w.inds) dm += i.t.diet[3];
  line += ` [t${t / 1000}k 개체${w.inds.length} 식물${(e.plants / 1000).toFixed(0)}k 토양${(e.soil / 1000).toFixed(0)}k 벌레${(e.insects / 1000).toFixed(1)}k 벌레/식물${((ie[0] + ie[1] + ie[2]) / Math.max(1, pe[0] + pe[1] + pe[2]) * 100).toFixed(1)}% 고기${(dm / n).toFixed(2)} 재${w.cnt.restarts}]`; } }
console.log(line);
