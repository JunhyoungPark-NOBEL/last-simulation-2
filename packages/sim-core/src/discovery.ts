import type { Content, World } from './types';
import { ix, pushLog } from './util';

/**
 * 취약점 발견. 통찰(◆)은 시간이 아니라 '새 실패 양식의 발견'으로 쌓인다.
 * 같은 발견은 한 판에 한 번만 보상한다.
 */
export function award(w: World, c: Content, base: string, arg?: string): boolean {
  const id = arg ? `${base}:${arg}` : base;
  if (w.found[id] !== undefined) return false;
  const def = ix(c).discovery.get(base);
  const mult = c.preps[w.cfg.prep].insightMult ?? 1;
  const raw = (def ? def.reward : 1) * mult + w.insightCarry;
  const reward = Math.floor(raw + 1e-9);
  w.insightCarry = raw - reward;
  w.found[id] = w.tick;
  w.insight += reward;
  w.insightEarned += reward;
  pushLog(w, 'discovery', 'discovery', { id, reward });
  return true;
}

const ATTACK: Array<[number, string]> = [
  [0.01, 'attack_1'],
  [0.1, 'attack_10'],
  [0.5, 'attack_50'],
];

const TOLL: Array<[number, string]> = [
  [1e5, 'toll_100k'],
  [1e6, 'toll_1m'],
  [1e7, 'toll_10m'],
  [1e8, 'toll_100m'],
  [1e9, 'toll_1b'],
];

/** 세계 단위 지표로 판정하는 발견들. stats 가 갱신된 뒤에 부른다. */
export function discoveryTick(w: World, c: Content): void {
  const s = w.stats;
  // 경보는 내려오기도 하므로, 지금 단계가 아니라 그 단계에 한 번이라도 닿았는지로 본다
  if (w.alertAt[1] < 0 && s.cumInf >= 1e5) award(w, c, 'stealth_100k');
  if (w.alertAt[2] < 0 && s.cumInf >= 1e6) award(w, c, 'stealth_1m');
  if (w.alertAt[2] < 0 && s.cumInf >= 1e7) award(w, c, 'stealth_10m');
  const attack = s.cumInf / s.pop0;
  for (const [th, id] of ATTACK) if (attack >= th) award(w, c, id);
  for (const [th, id] of TOLL) if (s.dead >= th) award(w, c, id);
  if (s.seededRegions >= w.regions.length) award(w, c, 'all_regions');
  if (s.tradeHealth < 40) award(w, c, 'trade_halt');
}
