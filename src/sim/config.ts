// 모든 계수는 여기 모은다. 스냅샷에 포함되므로 같은 설정이면 같은 결과.
export interface Features {
  brain: boolean;     // false: 출력이 순수 난수 (단계 2~3의 귀무 모형)
  reproduce: boolean; // false: 번식 없음 (단계 2)
  attack: boolean;    // 개체 공격 가능
  biomes: boolean;    // 바이옴(식물 종 편향, 기온대)
  seasons: boolean;   // 계절 변동
  sexual: boolean;    // 유성생식
  splitAttack?: boolean; // true: 먹기와 공격이 별개의 뇌 출력 (먹기로는 개체를 해칠 수 없다)
  memory?: boolean;   // 되먹임 기억: 직전 틱 은닉 노드 값을 입력으로 다시 쓴다 (옵션)
  neat?: boolean;     // 뇌 구조 변이(NEAT식): 연결·노드 추가/제거 (옵션)
}

export interface CustomMap { terrain: number[]; dom: number[]; zone: number[] } // 월드를 만들 때만 쓰는 초기 지도(지형·바이옴). 만든 뒤에는 저장되지 않는다

export interface Config {
  w: number; h: number; seed: number; initPop: number; features: Features; customMap?: CustomMap | null;
  // 식물/토양
  pMax: number; sunRate: number; soilInit: number; soilHalf: number; soilShare: number;
  insectRate: number; insectEff: number; insectHalf: number; insectDie: number; insectDiff: number; insectInit: number; insectSeed: number; insectMax: number; insectCatchK: number; insectRefuge: number; insectSoil: number; insectSoilKeep: number; insectWater: number; insectPulse: number; insectPeriod: number; // insectPulse > 0: 수생 곤충 성장에 max(0, 1 + insectPulse × sin(2π·틱/insectPeriod))를 곱한다(곤충이 많은 철과 적은 철, 기본 0) // insectWater > 0: 물 칸에서 벌레 유충이 햇빛(조류)으로 자라 이웃 칸으로 퍼진다(수생 곤충, 성장 = insectWater × 햇빛 × (1 − 양/한도), 기본 0) // 토양형 벌레는 칸의 토양 중 insectSoilKeep을 넘는 여분만 먹는다(식물이 쓸 토양은 남긴다) // insectSoil > 0: 벌레가 살아있는 식물 대신 토양의 죽은 유기물(부식질)을 먹는다(분해자, 기본 0) // insectRefuge > 0: 수풀 칸의 벌레는 잡기 비율에 고기 식성을 한 번 더 곱한다(숨을 곳, 기본 0) // insectCatchK: 한 입에 잡히는 벌레 비율 = min(1, insectCatchK × 고기 식성)(벌레는 숨거나 날아서 잡는 데 특화된 개체만 잘 먹는다) // 벌레(0=없음): 칸마다 있는 고기 먹이. 같은 칸 식물을 먹고 자란다(전환 효율 insectEff, 나머지는 열), 죽으면 토양, 이웃으로 퍼진다
  collide: number; // 몸 충돌(0=없음): 움직인 뒤 다른 개체와 겹친 깊이의 이 비율만큼 밀려난다(공중 개체는 제외)
  cWing: number; flyMin: number; flyCostMul: number; flySpeed: number; // 날개: 기초대사 +cWing·날개 / 날개 ≥ flyMin이고 가속 출력 > 0.5면 공중 / 공중 이동 비용 배수 / 공중 속도 배수
  coverFrac: number; coverSee: number; // 수풀(숨을 곳): 평지 중 이 비율을 수풀로 덮는다(0=없음). 수풀 안 개체는 coverSee칸보다 멀면 안 보인다
  thirstRate: number; thirstCost: number; // 갈증(0=없음): 수분이 틱마다 줄고 물가에서 먹기 출력으로 마신다. 수분 0이면 기초대사×thirstCost만큼 추가 비용. 켜지면 13번 입력(노이즈)이 목마름이 된다
  learnRate: number; learnNoise: number; learnTrace: number; cLearn: number; // 수명 내 학습(0=없음): 출력층 가중치를 에너지 변화로 조정(자식에게 물려주지 않음). 탐색 잡음·흔적 감쇠·유지비
  sweptAttack: boolean; // 연속 접촉 판정(기본 꺼짐): 공격을 한 틱 동안 입이 지나간 경로(선분) 위에서 판정한다. 꺼져 있으면 틱 끝 입 앞 한 지점만 본다
  weakSlow: number; // 약해진(굶은·다친) 개체의 속도 감소 강도(0=없음). 속도 한도 = vmax·(1−weakSlow·굶음)·(1−0.5·weakSlow·최근부상)
  dominance: number; // 먹이 경쟁 우위(0=없음): 근처에 질량 1.5배 이상의 배고픈 개체가 있으면 한 입 한도가 (1−dominance)배로 준다
  rootPot: number; // 지하(뿌리) 생산: 평지 칸마다 rootPot × 그 칸 최대 광합성 속도(sunRate·계절·지역) × min(1, 지상량/(0.1·pMax)). 지상 밀도·토양과 무관하고 잎이 거의 없는 칸(심한 방목)에서만 준다. 에너지는 햇빛 유입. 뿌리는 개체가 못 먹고, 회전분을 토양 벌레가 rootEff로 먹는다(0=없음)
  rootCouple: number; // 1이면 뿌리 생산을 잎이 받은 빛에서 떼어 간다: r = min(rootPot·smax, smax·min(1, 지상량/rootSat) − 이번 틱 지상 성장의 햇빛 몫). 칸의 햇빛 포획 합(지상+지하)이 smax·잎 차광률을 넘지 않는다(0=독립 생산)
  rootSat: number; // rootCouple에서 잎이 빛을 다 받는 지상량(기본 9 = 0.3·pMax)
  rootGate: number; // 독립 생산(rootCouple 0)에서 뿌리가 줄기 시작하는 지상량(pMax 비율, 기본 0.1)
  rootShare: number; // 엄격 변형: 평지 지상 성장 g 중 이 비율을 뿌리 회전분으로 돌린다(1차 생산 총량 고정, 새 유입 없음)(0=없음)
  rootEff: number; // 토양 벌레가 먹은 뿌리 중 벌레 몸이 되는 비율(나머지 열). 다른 벌레 모드의 insectEff와 따로
  rootMax: number; // 뿌리 먹기의 칸당 벌레 한도(로지스틱). insectMax와 따로
  rootLitterHeat: number; // 1이면 토양 벌레가 못 먹은 뿌리 회전분이 토양 대신 열(분해자 호흡)로 나간다. 토양 에너지가 식물 성장을 미는 기존 고리를 뿌리 쪽으로 넓히지 않는다(0=토양으로)
  grazeRes: number; // 뜯을 수 없는 밑동: 칸의 식물 중 이 양(칸당, 세 종 합)은 개체가 먹을 수 없다. 풀의 생장점·밑동이 땅에 붙어 있어 초식동물이 못 뜯는 몫(0=없음)
  insectCatchExp: number; // 벌레 잡기 = min(1, insectCatchK × 고기식성^insectCatchExp). 1=기존. 칸의 모든 벌레(수생·식물형 포함)에 걸린다
  meatBase: number; // 고기 소화 기본 효율(0=기존: 식성 0이면 효율 0). 효율 = effMax·(meatBase + (1−meatBase)·식성^dietCurve)
  soilLoss: number; // 분해자 열손실: 토양 에너지가 틱마다 이 비율만큼 시스템 밖으로 나간다 (0=없음, 기존 동작)
  senescence: number; corpseDecay: number; plantTempOpt: number[]; plantTempWidth: number;
  plantMin: number; corpseMin: number; offProfile: number;
  // 기후
  meanTemp: number; seasonAmp: number; seasonPeriod: number; seasonGrowthAmp: number;
  zoneOffset: number[]; sun: number;
  // 몸
  kStruct: number; kStore: number; effMax: number; effPlant: number; biteK: number; attackK: number; turnK: number;
  // 비용 (전부 열손실로 나가는 대사 비용)
  cBasal: number; cMove: number; cVision: number; cTherm: number; cBrain: number; cBrainW: number; cBrainStruct: number;
  cRes: number; cRepair: number; cAct: number; cAttack: number; cAttempt: number; cSignal: number;
  // 지형
  speedMul: number[]; costMul: number[];
  // 질병
  infDuration: number; infImmune: number; infMetaMul: number; contactR: number; infBeta: number;
  pathogenDecay: number; pathogenDose: number;
  // 종
  dmax: number; dcluster: number; speciesInterval: number; statInterval: number;
  maxPop: number; devastTicks: number; matureAge: number; genTerrain: boolean; waterLevel: number; restartOnExtinction: boolean;
  refuge: number; lifeSizeExp: number; initReserve: number; initPlant: number; founderHome: boolean; atkRatio: number; dietCurve: number; cGut: number; memLeak: number; juvenileFrac: number; growTicks: number; endemicRate: number; seedK: number; seedBg: number; cSense: number; toxinK: number; cLong: number; ageHazard: number; tempTol: number; tempHazard: number; landHazard: number; waterHazard: number;
  founders: { preset: string; count: number }[] | null;
}

export type ConfigOverride = Partial<Omit<Config, 'features'>> & { features?: Partial<Features> };
export function defaultConfig(over: ConfigOverride = {}): Config {
  const c: Config = {
    w: 128, h: 96, seed: 1, initPop: 400,
    features: { brain: true, reproduce: true, attack: true, biomes: true, seasons: true, sexual: true, splitAttack: true },
    pMax: 30, sunRate: 0.06, soilInit: 20, soilHalf: 20, soilShare: 0.55, soilLoss: 0, rootPot: 0, rootCouple: 0, rootSat: 9, rootGate: 0.1, rootShare: 0, rootEff: 0.1, rootMax: 10, insectCatchExp: 1, grazeRes: 0, rootLitterHeat: 0, meatBase: 0, dominance: 0, weakSlow: 0, sweptAttack: false, insectRate: 0, insectEff: 0.2, insectHalf: 10, insectDie: 0.001, insectDiff: 0.05, insectInit: 0.5, insectSeed: 0.02, insectMax: 3, insectCatchK: 2, insectRefuge: 0, insectSoil: 0, insectSoilKeep: 0, insectWater: 0, insectPulse: 0, insectPeriod: 6000, collide: 0, cWing: 0.4, flyMin: 0.4, flyCostMul: 2.5, flySpeed: 1.4, coverFrac: 0, coverSee: 1.5, thirstRate: 0, thirstCost: 2.0, learnRate: 0, learnNoise: 0.3, learnTrace: 0.9, cLearn: 0.002,
    senescence: 0, corpseDecay: 0.01, plantTempOpt: [18, 8, 28], plantTempWidth: 14,
    plantMin: 0.5, corpseMin: 1.0, offProfile: 0.4,
    meanTemp: 15, seasonAmp: 6, seasonPeriod: 1200, seasonGrowthAmp: 0.3,
    zoneOffset: [-6, 0, 6], sun: 1,
    kStruct: 20, kStore: 140, effMax: 0.9, effPlant: 0.9, biteK: 3.5, attackK: 2, turnK: 0.6,
    cBasal: 0.07, cMove: 0.15, cVision: 0.0002, cTherm: 0.0006, cBrain: 0.015, cBrainW: 0.01, cBrainStruct: 0.03,
    cRes: 0.5, cRepair: 0.3, cAct: 0.02, cAttack: 0.5, cAttempt: 1.0, cSignal: 0.01,
    speedMul: [1, 0.5, 0.15], costMul: [1, 3, 10],
    infDuration: 100, infImmune: 100, infMetaMul: 1.0, contactR: 1.6, infBeta: 0.25,
    pathogenDecay: 0.97, pathogenDose: 0.2,
    dmax: 0.5, dcluster: 0.3, speciesInterval: 100, statInterval: 25,
    maxPop: 6000, devastTicks: 800, matureAge: 40, genTerrain: true, waterLevel: 0.2, restartOnExtinction: true, founders: null,
    refuge: 0, lifeSizeExp: 0, initReserve: 1.0, initPlant: 1.0, founderHome: false, atkRatio: 0, dietCurve: 1.0, cGut: 0.3, memLeak: 0.2, juvenileFrac: 0.5, growTicks: 100, endemicRate: 0.0001, seedK: 0.12, seedBg: 0.01, cSense: 0.0004, toxinK: 0.8, cLong: 0.4, ageHazard: 0.02, tempTol: 18, tempHazard: 0.004, landHazard: 0.005, waterHazard: 0.005,
  };
  return { ...c, ...over, features: { ...c.features, ...(over.features ?? {}) } };
}

// 개발 단계별 기능 세트 (헤드리스 검증용)
export const STAGES: Record<number, Features> = {
  1: { brain: false, reproduce: false, attack: false, biomes: false, seasons: false, sexual: false },
  2: { brain: false, reproduce: false, attack: false, biomes: false, seasons: false, sexual: false },
  3: { brain: false, reproduce: true, attack: false, biomes: false, seasons: false, sexual: false },
  4: { brain: true, reproduce: true, attack: false, biomes: false, seasons: false, sexual: false },
  5: { brain: true, reproduce: true, attack: true, biomes: true, seasons: true, sexual: false },
  6: { brain: true, reproduce: true, attack: true, biomes: true, seasons: true, sexual: true },
  7: { brain: true, reproduce: true, attack: true, biomes: true, seasons: true, sexual: true },
};

// 🌱 땅속 벌레 스위치가 보내는 값. 검증 실험의 주 조건은 이 객체로 정의한다(화면 = 검증 조건). 사냥 규칙 포함
export const ROOT_PRESET = { rootPot: 0.6, grazeRes: 3, insectCatchExp: 2, rootLitterHeat: 0, rootCouple: 0, cAttack: 0.2, atkRatio: 0.3 } as const;
export const ROOT_OFF = { rootPot: 0, grazeRes: 0, insectCatchExp: 1, rootLitterHeat: 0, rootCouple: 0 } as const; // 끌 때(사냥 규칙은 사냥 체크박스가 따로 맡는다)
export const insectsOn = (c: Config): boolean => c.insectRate > 0 || c.insectWater > 0 || c.rootPot > 0 || c.rootShare > 0; // 벌레 공급원이 하나라도 켜져 있나
