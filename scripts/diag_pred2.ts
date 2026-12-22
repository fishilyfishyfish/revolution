// 진단: 육식형 사냥 몫(소화 뒤 전체 대비), 희생자 구성, 1차 생산(지상/지하), 장부 오차. --cond 조건이름 또는 --cfg JSON
import { STAGES, defaultConfig } from '../src/sim/config';
import { World } from '../src/sim/world';
import { stepSim } from '../src/sim/runner';
const arg = (k: string, d: string) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
// 조건 이름으로 설정을 고른다(JSON 따옴표 문제 회피). 사냥 규칙은 모든 조건에 켠다
const H = { cAttack: 0.2, atkRatio: 0.3 };
const W = { ...H, insectWater: 2, insectMax: 10 };
const C9 = { ...H, rootPot: 0.6, rootCouple: 1, rootSat: 9, grazeRes: 9, insectCatchExp: 2 };
const COND: Record<string, object> = { C1: H, W, C9, C9s12: { ...C9, rootSat: 12 }, C9g6: { ...C9, grazeRes: 6 }, We7: { ...W, effPlant: 0.7 }, C9e7: { ...C9, effPlant: 0.7 }, G: { ...H, rootPot: 0.6, grazeRes: 3, insectCatchExp: 2 } };
const cond = arg('cond', ''); const over: any = cond ? COND[cond] : JSON.parse(arg('cfg', '{}')); if (!over) throw new Error('unknown cond ' + cond); const seed = +arg('seed', '1'), ticks = +arg('ticks', '40000'), every = +arg('every', '10000');
const w = World.create(defaultConfig({ seed, founders: [{ preset: 'herb', count: 300 }], ...over, features: { ...STAGES[7] } }));
let E0 = w.totalEnergy().total, c0 = w.cumIn - w.cumOut, maxErr = 0;
let dg0 = [0,0,0,0], kb0 = new Float64Array(9), dm0 = new Float64Array(9), ic0 = 0, pe0 = 0, ie0 = 0, ri0 = 0, ag0g = 0, bg0g = 0, hI0 = 0, hP0 = 0, ec0 = 0, ag0 = new Float64Array(3), inn = 0;
let line = `${JSON.stringify(over)} s${seed}:`;
for (let t = 1; t <= ticks; t++) {
  stepSim(w); inn += w.tickIn;
  if (t % 50 === 0) { const E = w.totalEnergy().total; const err = Math.abs((E - E0) - (w.cumIn - w.cumOut - c0)) / Math.max(1, E); if (err > maxErr) maxErr = err; }
  if (t % every === 0) {
    const pe = w.plantEat.reduce((a, b) => a + b, 0), ie = w.insectEat.reduce((a, b) => a + b, 0);
    const ag = w.atkGain.map((x, k) => x - ag0[k]); ag0 = w.atkGain.slice();
    let carn = 0, omn = 0, dm = 0; for (const i of w.inds) { dm += i.t.diet[3]; if (i.t.diet[3] > 0.5) carn++; else if (i.t.diet[3] > 0.2) omn++; }
    const insCarn = w.insectEat[2] - ic0; ic0 = w.insectEat[2]; const hs = ag[2] / Math.max(1e-9, ag[2] + insCarn); let herb = 0; for (const i of w.inds) if (i.t.diet[3] < 0.2) herb++;
    const E = w.totalEnergy(); const agg = (w.agGrow - ag0g) / every, bgg = (w.bgGrow - bg0g) / every; ag0g = w.agGrow; bg0g = w.bgGrow; const hI = w.insectEat[0] - hI0, hP = w.plantEat[0] - hP0; hI0 = w.insectEat[0]; hP0 = w.plantEat[0]; const ecn = (w as any).eatenByCarn ?? 0; const dEc = ecn - ec0; ec0 = ecn;
    line += ` [t${t / 1000}k 개체${w.inds.length} 잡식${omn} 육식${carn} 고기${(dm / Math.max(1, w.inds.length)).toFixed(2)} 유입${(inn / every).toFixed(0)} 식물섭취${((pe - pe0) / every).toFixed(0)} 뿌리벌레생산${((w.rootIns - ri0) / every).toFixed(1)} 벌레섭취${((ie - ie0) / every).toFixed(1)} 육식형사냥${(ag[2] / every).toFixed(1)} 육식형벌레${(insCarn / every).toFixed(1)} 사냥비율${(100 * hs).toFixed(0)}% 초식${herb} 잡식형사냥${(ag[1] / every).toFixed(1)} 식물${(E.plants / 1e3).toFixed(0)}k 벌레${(E.insects / 1e3).toFixed(1)}k 지상${agg.toFixed(1)} 지하${bgg.toFixed(1)} 지하/지상${(bgg / Math.max(1e-9, agg)).toFixed(2)} 초식섭취/지상${((pe - pe0) / every / Math.max(1e-9, agg) * 100).toFixed(0)}% 초식벌레몫${(100 * hI / Math.max(1e-9, hI + hP)).toFixed(1)}% 육식킬${dEc} 재시작${w.cnt.restarts} 피식${w.cnt.eaten}]`;
    { const W = w as any; const dP = W.dgP[2] - dg0[0], dC = W.dgC[2] - dg0[1], dI = W.dgI[2] - dg0[2]; dg0 = [W.dgP[2], W.dgC[2], W.dgI[2], 0]; const tot = ag[2] + dP + dC + dI; const kb = W.killByClass.map((x: number, k: number) => x - kb0[k]); kb0 = W.killByClass.slice(); const dmb = W.dmgByClass.map((x: number, k: number) => x - dm0[k]); dm0 = W.dmgByClass.slice(); const kc = kb[6] + kb[7] + kb[8], dc = dmb[6] + dmb[7] + dmb[8]; line = line.slice(0, -1) + ` 소화합${(tot / every).toFixed(1)} 소화사냥${(100 * ag[2] / Math.max(1e-9, tot)).toFixed(0)}% 소화벌레${(100 * dI / Math.max(1e-9, tot)).toFixed(0)}% 소화사체${(100 * dC / Math.max(1e-9, tot)).toFixed(0)}% 소화식물${(100 * dP / Math.max(1e-9, tot)).toFixed(0)}% 킬초/잡/육${kb[6]}/${kb[7]}/${kb[8]} 킬초몫${(100 * kb[6] / Math.max(1, kc)).toFixed(0)}% 피해초몫${(100 * dmb[6] / Math.max(1e-9, dc)).toFixed(0)}%]`; } pe0 = pe; ie0 = ie; ri0 = w.rootIns; inn = 0; console.error(line.slice(-400));
  }
}
console.log(line + ` 에너지오차최대${maxErr.toExponential(1)}`);
