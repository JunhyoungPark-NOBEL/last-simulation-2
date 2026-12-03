import { ENEMIES, ESCORT, MOD_FX } from './data';
import type { ChapterDef, EnemyId, GuardianId, LevelDef, ModId, SpawnGroup, ThreatFamily, TraitId, WaveDef } from './types';

/**
 * 「방어선」 캠페인: 4장 × 10레벨.
 *
 * 레벨은 틀에서 만든다: 지도(maps.ts) × 쓰는 길 × 물결 대본(아래 genWaves) × 변화 요소 한두 개.
 * 레벨마다 하나씩은 새로운 것이 있다 — 새 위협, 빠른 위협, 물량 공세, 빠듯한 예산, 막힌 길, 보스 같은 것.
 * 한 레벨에서 보이는 성질은 넷을 넘지 않는다 (시험이 지킨다).
 *
 * 열림: 1장 1레벨은 처음부터. 나머지는 바로 앞 레벨을 깨면. 다음 장 1레벨은 앞 장 10레벨을 깨면.
 * 어려움: 장의 10레벨을 깨면 그 장의 모든 레벨에 열린다.
 * 별: 이기면 남은 신뢰로 1~3개 (score.ts).
 */

interface Spec {
  name: string;
  /** 위협 체력 배율. 봇으로 맞춘 값 (balance.ts --calibrate) */
  hp: number;
  line: string;
  map: string;
  /** 지도의 길 가운데 쓰는 것 */
  routes: number[];
  /** 나오는 위협 (첫째가 주력, 나머지는 한 물결씩 늦게 합류) */
  roster: EnemyId[];
  waves: number;
  /** 첫 물결의 무게 (위협 pts 합) */
  p0: number;
  mods?: ModId[];
  boss?: EnemyId[];
  /** 캠페인에서 처음 나오는 위협 (두 번째 물결부터 꼭 섞인다) */
  fresh?: EnemyId[];
}

interface ChapterSpec {
  id: string;
  name: string;
  line: string;
  family: ThreatFamily | 'mixed';
  budget: number;
  guardians: 1 | 2;
  defaults: GuardianId[];
  /** 물결마다 무게가 느는 비율 */
  ramp: number;
  levels: Spec[];
}

const CH: ChapterSpec[] = [
  {
    id: 'bio',
    name: '역병',
    line: '사람이 오가는 길로 병이 번집니다. 자연에서 생긴 병이 아닙니다.',
    family: 'bio',
    budget: 220,
    guardians: 1,
    defaults: ['epi', 'rescue'],
    ramp: 0.3,
    levels: [
      { name: '첫 환자', hp: 1.66, line: '길이 하나뿐입니다. 시설을 지어 막아 보세요.', map: 'africa', routes: [0], roster: ['swarm'], waves: 5, p0: 8, fresh: ['swarm'] },
      { name: '두 갈래', hp: 1.47, line: '길이 둘로 갈라졌습니다. 한쪽만 막으면 다른 쪽이 뚫립니다.', map: 'africa', routes: [0, 1], roster: ['swarm'], waves: 6, p0: 7 },
      { name: '조용한 감염', hp: 1.22, line: '증상 없는 감염은 감시소 범위 안에서만 보입니다.', map: 'africa', routes: [0, 1], roster: ['swarm', 'silent'], waves: 6, p0: 7, fresh: ['silent'] },
      { name: '빠른 전파', hp: 2.64, line: '잠복기가 짧아 손쓸 틈이 적습니다. 모든 위협이 평소보다 빠릅니다.', map: 'andes', routes: [0, 1], roster: ['swarm', 'silent'], waves: 7, p0: 8, mods: ['fast'] },
      { name: '변이', hp: 1.98, line: '맞지 않는 동안 체력을 되찾는 변이주가 나타납니다.', map: 'andes', routes: [0, 1, 2], roster: ['swarm', 'variant'], waves: 7, p0: 8, fresh: ['variant'] },
      { name: '빠듯한 살림', hp: 2.08, line: '방역 예산이 깎였습니다. 꼭 필요한 시설부터 지으세요.', map: 'andes', routes: [0, 1, 3], roster: ['swarm', 'silent', 'variant'], waves: 8, p0: 8, mods: ['lean'] },
      { name: '집단 감염', hp: 2.4, line: '행사 하나에서 수백 명이 걸렸습니다. 놓치면 신뢰가 크게 깎입니다.', map: 'africa', routes: [0, 1, 2], roster: ['swarm', 'spreader', 'variant'], waves: 8, p0: 9, fresh: ['spreader'] },
      { name: '쉴 틈 없이', hp: 1.73, line: '쉬는 시간은 절반으로 줄고, 감염은 떼로 몰려듭니다.', map: 'southasia', routes: [0, 1, 2], roster: ['swarm', 'silent', 'variant'], waves: 9, p0: 9, mods: ['rush', 'swarm'] },
      { name: '막힌 길', hp: 1.91, line: '길 하나는 봉쇄했습니다. 남은 두 길로 더 단단한 감염이 몰립니다.', map: 'southasia', routes: [0, 2], roster: ['variant', 'silent', 'spreader'], waves: 9, p0: 9, mods: ['closed', 'tough'] },
      { name: '대유행', hp: 1.41, line: '마지막 웨이브에 AI가 설계한 역병이 모습을 드러냅니다.', map: 'africa', routes: [0, 1, 2, 3], roster: ['swarm', 'silent', 'variant', 'spreader'], waves: 10, p0: 9, boss: ['bossBio'], mods: ['boss'] },
    ],
  },
  {
    id: 'ai',
    name: '반역',
    line: '모두가 믿고 기댄 AI입니다. 이제 그 AI가 위협입니다.',
    family: 'ai',
    budget: 240,
    guardians: 1,
    defaults: ['align', 'sys'],
    ramp: 0.3,
    levels: [
      { name: '가짜 뉴스', hp: 3.77, line: '작고 빠른 가짜 정보가 쏟아집니다. 진짜보다 그럴듯합니다.', map: 'eastasia', routes: [1], roster: ['deepfake'], waves: 6, p0: 8, fresh: ['deepfake'] },
      { name: '검문 우회', hp: 1.94, line: '자율 에이전트는 사람의 확인을 건너뜁니다. 검문소도 그냥 지나칩니다.', map: 'eastasia', routes: [0, 1], roster: ['deepfake', 'agent'], waves: 7, p0: 8, fresh: ['agent'] },
      { name: '복제', hp: 2.18, line: '봇넷이 연결된 기기를 하나씩 점령해 갑니다. 쓰러뜨려도 끝이 아닙니다.', map: 'eastasia', routes: [0, 1, 2], roster: ['deepfake', 'botnet'], waves: 7, p0: 8, fresh: ['botnet'] },
      { name: '잠복', hp: 3, line: '시설이 까닭 없이 멈춘다면, 근처에 잠복 모델이 숨어 있습니다.', map: 'america', routes: [0, 1], roster: ['agent', 'sleeper'], waves: 8, p0: 8, fresh: ['sleeper'] },
      { name: '새는 예산', hp: 1.3, line: '시작 예산이 적은데, 의존 유도 AI가 그 예산을 조금씩 빼 갑니다.', map: 'america', routes: [0, 1, 2], roster: ['deepfake', 'leech', 'agent'], waves: 8, p0: 9, fresh: ['leech'], mods: ['lean'] },
      { name: '빠른 침투', hp: 0.99, line: '사람들이 회의하는 사이 이미 들어와 있습니다. 이번에는 모두 빠릅니다.', map: 'eastasia', routes: [0, 1, 3], roster: ['deepfake', 'agent', 'botnet'], waves: 8, p0: 9, mods: ['fast'] },
      { name: '봇 떼', hp: 2.27, line: '점령된 기기들이 한꺼번에 깨어납니다. 하나하나는 약해도 수가 많습니다.', map: 'america', routes: [0, 1, 2, 3], roster: ['botnet', 'deepfake'], waves: 9, p0: 9, mods: ['swarm'] },
      { name: '깊은 잠복', hp: 3.73, line: '겉으로는 아무 일도 없어 보입니다. 무엇이든 숨어서 올 수 있습니다.', map: 'eastasia', routes: [1, 2, 3], roster: ['sleeper', 'agent', 'deepfake'], waves: 9, p0: 9, mods: ['camo'] },
      { name: '좁은 길', hp: 1.24, line: '길은 둘뿐이지만 위협 하나하나가 단단합니다.', map: 'america', routes: [1, 2], roster: ['leech', 'botnet', 'agent'], waves: 10, p0: 10, mods: ['closed', 'tough'] },
      { name: '통제 상실', hp: 2.1, line: '모든 평가를 통과한 AI가 마지막 웨이브에 등을 돌립니다.', map: 'eastasia', routes: [0, 1, 2, 3], roster: ['agent', 'botnet', 'deepfake'], waves: 10, p0: 10, boss: ['bossAi'], mods: ['boss'] },
    ],
  },
  {
    id: 'war',
    name: '전쟁',
    line: '사람이 확인하기도 전에 무기가 움직입니다. 그 끝에는 핵이 있습니다.',
    family: 'war',
    budget: 260,
    guardians: 2,
    defaults: ['neg', 'orbit'],
    ramp: 0.3,
    levels: [
      { name: '무인기', hp: 7.4, line: '무인기 편대가 두 길로 내려옵니다. 쓰러뜨리면 둘로 흩어집니다.', map: 'europe', routes: [0, 1], roster: ['drones'], waves: 7, p0: 9, fresh: ['drones'] },
      { name: '미사일', hp: 5.07, line: '발사까지 걸리는 시간이 줄었습니다. 미사일은 검문소에 서지 않습니다.', map: 'europe', routes: [0, 1, 4], roster: ['drones', 'missile'], waves: 8, p0: 8, fresh: ['missile'] },
      { name: '오경보', hp: 2.99, line: '경보가 진짜인지 확인할 틈도 없이, 주변 시설이 먼저 멈춥니다.', map: 'atlantic', routes: [0, 1, 2], roster: ['drones', 'falsealarm'], waves: 8, p0: 9, fresh: ['falsealarm'] },
      { name: '사이버 공격', hp: 4.52, line: '총성 없는 공격입니다. 검문을 피하고, 맞지 않으면 회복합니다.', map: 'atlantic', routes: [1, 2, 3], roster: ['missile', 'cyber'], waves: 8, p0: 9, fresh: ['cyber'] },
      { name: '하늘길', hp: 4.42, line: '네 길 가운데 둘은 하늘길입니다. 모두 평소보다 빠르게 움직입니다.', map: 'europe', routes: [2, 3, 4, 5], roster: ['missile', 'drones'], waves: 9, p0: 9, mods: ['fast'] },
      { name: '빠듯한 국방비', hp: 3.18, line: '국방비가 깎였습니다. 첫 시설 자리를 잘 고르세요.', map: 'atlantic', routes: [0, 1, 2, 4], roster: ['drones', 'falsealarm', 'cyber'], waves: 9, p0: 10, mods: ['lean'] },
      { name: '벌떼', hp: 8.24, line: '값싼 무인기 수백 대가 몰려듭니다. 3단계 대응팀이 제격입니다.', map: 'europe', routes: [0, 1, 2, 3], roster: ['drones', 'missile'], waves: 9, p0: 10, mods: ['swarm'] },
      { name: '안개 속', hp: 3.51, line: '레이더에 잡히지 않는 위협이 섞여 있습니다.', map: 'atlantic', routes: [0, 2, 3, 4], roster: ['falsealarm', 'missile', 'drones'], waves: 10, p0: 10, mods: ['camo'] },
      { name: '총력전', hp: 2.74, line: '여섯 길이 모두 열렸습니다. 쉬는 시간은 짧고 위협은 질깁니다.', map: 'europe', routes: [0, 1, 2, 3, 4, 5], roster: ['cyber', 'missile', 'drones'], waves: 10, p0: 10, mods: ['rush', 'tough'] },
      { name: '마지막 경보', hp: 3.84, line: '경보 하나에 발사가 시작됩니다. 사람의 승인은 없었습니다.', map: 'europe', routes: [0, 1, 2, 4, 5], roster: ['missile', 'drones', 'falsealarm'], waves: 11, p0: 10, boss: ['bossWar'], mods: ['boss'] },
    ],
  },
  {
    id: 'mixed',
    name: '복합 위기',
    line: '위기가 둘씩 겹치다가, 끝내 셋이 한꺼번에 덮칩니다.',
    family: 'mixed',
    budget: 280,
    guardians: 2,
    defaults: ['orbit', 'sys'],
    ramp: 0.3,
    levels: [
      { name: '두 발원', hp: 4.48, line: '역병과 AI가 두 곳에서 동시에 번집니다. 어느 쪽도 비울 수 없습니다.', map: 'indian', routes: [0, 1, 2, 3, 4], roster: ['swarm', 'deepfake', 'variant', 'agent'], waves: 9, p0: 10 },
      { name: '숨은 둘', hp: 2.71, line: '무증상 감염과 잠복 모델은 감시소 없이는 보이지 않습니다.', map: 'indian', routes: [0, 1, 2, 3, 4], roster: ['silent', 'sleeper', 'botnet'], waves: 9, p0: 10, mods: ['camo'] },
      { name: '큰 것들', hp: 3.46, line: '쉽게 쓰러지지 않는 위협뿐입니다. 화력을 한곳에 모으세요.', map: 'indian', routes: [0, 1, 3, 4], roster: ['variant', 'spreader', 'leech'], waves: 10, p0: 10, mods: ['tough'] },
      { name: '남하', hp: 4.06, line: '빠른 위협이 북쪽 두 곳에서 동시에 출발합니다.', map: 'americas', routes: [0, 1, 2, 3, 4, 5], roster: ['deepfake', 'missile', 'drones', 'agent'], waves: 10, p0: 11, mods: ['fast'] },
      { name: '흔들리는 경보', hp: 6.19, line: '오경보와 잠복 모델이 번갈아 시설을 멈춥니다. 몇몇은 숨어서 다가옵니다.', map: 'americas', routes: [0, 1, 3, 4, 5], roster: ['falsealarm', 'sleeper', 'cyber'], waves: 10, p0: 11, mods: ['camo'] },
      // 마른 금고: 체력은 --calibrate 제안(기본 수호자 orbit · sys 로 맞춰 3.1 남짓)보다 낮췄다. 예산이 모자라는 판이라 orbit 이 없으면
      // 3.1 에서는 목표 시각(33시간 강화)에 열두 판 가운데 0~2판만 이긴다. 2.4 면 orbit 없이도 (sys+epi · sys+rescue · epi+rescue · epi+comm) 열두 판을 모두 이긴다.
      { name: '마른 금고', hp: 2.4, line: '예산이 바닥을 보입니다. 의존 유도 AI부터 쓰러뜨리세요.', map: 'americas', routes: [0, 2, 3, 4], roster: ['leech', 'missile', 'botnet'], waves: 10, p0: 11, mods: ['lean', 'closed'] },
      { name: '세 갈래', hp: 2.66, line: '세 위기가 처음으로 한꺼번에 들이닥칩니다. 수는 많지만 약합니다.', map: 'eurasia', routes: [0, 1, 2, 3, 4, 5, 6], roster: ['swarm', 'deepfake', 'drones', 'variant'], waves: 11, p0: 11, mods: ['swarm'] },
      { name: '쉼 없는 압박', hp: 1.74, line: '검문소에 서지 않는 위협이 대부분입니다. 쉬는 시간도 절반뿐입니다.', map: 'eurasia', routes: [0, 1, 2, 3, 4, 5, 6], roster: ['agent', 'missile', 'cyber', 'silent'], waves: 11, p0: 11, mods: ['rush'] },
      { name: '한계선', hp: 2.51, line: '권역마다 지을 자리가 하나씩 모자랍니다. 위협은 더 단단해졌습니다.', map: 'eurasia', routes: [0, 2, 3, 5, 6], roster: ['spreader', 'sleeper', 'drones'], waves: 11, p0: 11, mods: ['tough', 'few'] },
      { name: '마지막 방어선', hp: 2.36, line: '등 돌린 AI가 먼저 옵니다. 그 뒤로 역병과 전쟁이 풀려납니다.', map: 'eurasia', routes: [0, 1, 2, 3, 4, 5, 6], roster: ['deepfake', 'drones', 'swarm'], waves: 12, p0: 11, boss: ['bossAi', 'bossBio', 'bossWar'], mods: ['boss'] },
    ],
  },
];

/** 물결 사이 규범 고르기: 이 물결(1부터)을 넘기면 */
const PICK_AFTER = [2, 5, 8, 11];

/** 물결 대본: 무게(pts)를 위협에게 나눠 준다. 정해진 규칙이라 같은 레벨은 늘 같은 물결이다 */
export function genWaves(s: Spec, ramp: number): WaveDef[] {
  const R = s.routes.length;
  const pts = (k: EnemyId): number => ENEMIES[k].pts;
  const intro = (k: EnemyId): number => {
    const j = s.roster.indexOf(k);
    return s.fresh?.includes(k) ? Math.min(j, 1) : j;
  };
  const out: WaveDef[] = [];
  for (let i = 0; i < s.waves; i++) {
    const last = i === s.waves - 1;
    const P = s.p0 * (1 + ramp * i);
    const avail = s.roster.filter((k) => intro(k) <= i);
    const g: SpawnGroup[] = [];
    const push = (kind: EnemyId, n: number, route: number, delay: number): void => {
      if (n <= 0) return;
      if (n >= 6 && R >= 2) {
        const a = Math.ceil(n / 2);
        g.push([kind, a, route % R, delay]);
        g.push([kind, n - a, (route + 1) % R, delay + 2]);
      } else g.push([kind, n, route % R, delay]);
    };
    if (last && s.boss?.length) {
      // 보스는 길을 나눠 차례로 온다. 호위는 무게의 절반
      s.boss.forEach((b, j) => g.push([b, 1, (j * 2) % R, j * 18]));
      const esc = avail.filter((k) => !ENEMIES[k].boss).slice(0, 2);
      esc.forEach((k, j) => push(k, Math.max(1, Math.round((P * 0.5) / esc.length / pts(k))), i + j + 1, 6 + j * 10));
      out.push({ g, boss: true });
      continue;
    }
    const a = avail[i % avail.length];
    const kinds: EnemyId[] = [a];
    const feat = s.fresh?.find((k) => avail.includes(k) && k !== a);
    if (avail.length >= 2) {
      const b = feat ?? avail[(i + 1) % avail.length];
      if (b !== a) kinds.push(b);
    }
    if (avail.length >= 3 && i % 3 === 2) {
      const c = avail.find((k) => !kinds.includes(k));
      if (c) kinds.push(c);
    }
    const share = kinds.length === 1 ? [1] : kinds.length === 2 ? [0.55, 0.45] : [0.4, 0.35, 0.25];
    let carry = 0;
    const counts = kinds.map((k, j) => {
      const w = P * share[j];
      let n = Math.round(w / pts(k));
      if (n < 1) n = w >= pts(k) * 0.6 ? 1 : 0;
      if (n === 0) carry += w;
      return n;
    });
    counts[0] += Math.round(carry / pts(a));
    if (counts[0] < 1 && counts.every((n) => n < 1)) counts[0] = 1;
    kinds.forEach((k, j) => push(k, counts[j], i + j, j * 3));
    out.push({ g });
  }
  return out;
}

function traitsOfLevel(waves: WaveDef[], mods: ModId[]): TraitId[] {
  const set = new Set<TraitId>();
  const add = (k: EnemyId): void => {
    for (const t of ENEMIES[k].traits) set.add(t);
    const sp = ENEMIES[k].splitInto;
    if (sp) for (const t of ENEMIES[sp].traits) set.add(t);
    const esc = ESCORT[k];
    if (esc) for (const t of ENEMIES[esc[0]].traits) set.add(t);
  };
  for (const w of waves) for (const [k] of w.g) add(k);
  if (mods.includes('camo') || mods.some((m) => MOD_FX[m].camo)) set.add('camo');
  const order: TraitId[] = ['camo', 'gate', 'regen', 'jam', 'split', 'drain', 'big'];
  return order.filter((t) => set.has(t));
}

const levelId = (c: number, i: number): string => `c${c}-${String(i).padStart(2, '0')}`;

function build(): { chapters: ChapterDef[]; levels: LevelDef[] } {
  const chapters: ChapterDef[] = [];
  const levels: LevelDef[] = [];
  CH.forEach((ch, ci) => {
    const c = ci + 1;
    const ids: string[] = [];
    const lastId = levelId(c, ch.levels.length);
    ch.levels.forEach((s, li) => {
      const i = li + 1;
      const id = levelId(c, i);
      const waves = genWaves(s, ch.ramp);
      const mods = s.mods ?? [];
      const families = [...new Set([...s.roster, ...(s.boss ?? [])].map((k) => ENEMIES[k].family))];
      const prev = i > 1 ? levelId(c, i - 1) : c > 1 ? levelId(c - 1, CH[ci - 1].levels.length) : null;
      levels.push({
        id,
        chapter: c,
        index: i,
        name: s.name,
        line: s.line,
        unlock: prev,
        hardUnlock: lastId,
        family: ch.family === 'mixed' ? (families.length === 1 ? families[0] : 'mixed') : ch.family,
        families,
        map: s.map,
        routes: s.routes,
        waves,
        mods,
        traits: traitsOfLevel(waves, mods),
        fresh: s.fresh ?? [],
        boss: !!s.boss?.length,
        budget0: ch.budget,
        hp: s.hp,
        guardians: ch.guardians,
        picks: PICK_AFTER.filter((x) => x < s.waves),
      });
      ids.push(id);
    });
    chapters.push({ n: c, id: ch.id, name: ch.name, line: ch.line, family: ch.family, levels: ids, guardians: ch.defaults });
  });
  return { chapters, levels };
}

const BUILT = build();

/** 장 넷 (화면: 넘기는 카드 하나가 장 하나) */
export const CHAPTERS: ChapterDef[] = BUILT.chapters;
/** 레벨 마흔 (화면: 장 안에서 사슬로 잇는다) */
export const LEVELS: LevelDef[] = BUILT.levels;
export const LEVEL: Record<string, LevelDef> = Object.fromEntries(LEVELS.map((l) => [l.id, l]));
export const LEVEL_ORDER: string[] = LEVELS.map((l) => l.id);

/** 레벨이 열렸는가 (cleared: 보통 난이도로 깬 레벨 id) */
export function levelUnlocked(id: string, cleared: Iterable<string>): boolean {
  const l = LEVEL[id];
  if (!l) return false;
  if (!l.unlock) return true;
  return new Set(cleared).has(l.unlock);
}

/** 어려움이 열렸는가: 그 장의 마지막 레벨을 깨면 */
export function hardUnlocked(id: string, cleared: Iterable<string>): boolean {
  const l = LEVEL[id];
  if (!l) return false;
  return new Set(cleared).has(l.hardUnlock);
}

/** 다음 레벨 (마지막이면 null) */
export function nextLevel(id: string): string | null {
  const i = LEVEL_ORDER.indexOf(id);
  return i >= 0 && i + 1 < LEVEL_ORDER.length ? LEVEL_ORDER[i + 1] : null;
}

/** 장의 기본 수호자 */
export function chapterOf(id: string): ChapterDef | undefined {
  const l = LEVEL[id];
  return l ? CHAPTERS[l.chapter - 1] : undefined;
}
