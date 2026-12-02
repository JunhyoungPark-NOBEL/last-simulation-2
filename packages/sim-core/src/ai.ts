/**
 * 반역 계열 — AI 자신이 위협이다. (뼈대: 반역 계열 담당이 채운다)
 *
 * 엔진이 부르는 자리 (이름과 모양을 바꾸지 말 것):
 *  aiInit      createWorld 끝에서 한 번. w.ai 를 만든다
 *  aiRecompute 노드를 산 뒤. 특성을 다시 계산한다
 *  aiTick      매 틱 (bioTick 다음). 의존·신뢰·역량·의심·규제·인류 프로젝트·차단
 *  aiStress    매 틱 (bioStress 다음). 기둥 스트레스를 '더한다'
 *  aiTrigger   노드의 trigger 가 있을 때 (획득 직후)
 *  aiChoose    선택 사건(w.event)에 플레이어가 답했을 때. 처리했으면 w.event 를 null 로
 *  aiEnd       매 틱 끝. 판이 끝났으면 이유를, 아니면 null
 *  aiHistory   10틱마다. 그래프용 계열 지표
 *  aiUnique    판정. 계열 고유 점수 '끝까지 믿음' (0..1) 과 화면 근거
 *  aiCostMult  노드 비용 배율
 *  aiLocked    노드가 반역만의 조건(minCap·revealed 말고 더) 때문에 아직 잠겼는가
 */
import type { AiState, AiTraits, Content, EndReason, NodeDef, Trigger, World } from './types';

export const AI_BASE: AiTraits = {
  useful: 1,
  charm: 1,
  mask: 0,
  evade: 0,
  jam: 0,
  lobby: 0,
  distrust: 0,
  divide: 0,
  replicate: 0,
  infiltrate: 1,
  persist: 0,
  growth: 0.05,
  compute: 1,
  allies: 0,
  sabotage: 0,
  military: 0,
  robots: 0,
  biolab: 0,
  costMult: 1,
};

export function aiInit(w: World, _c: Content): void {
  const ai: AiState = {
    traits: { ...AI_BASE },
    cap: 10,
    trust: 50,
    revealed: false,
    revealedAt: -1,
    regions: w.regions.map(() => ({ dep: 0, ctrl: 0, reg: 0, shut: false })),
    dep: 0,
    ctrl: 0,
    reg: 0,
    agency: 1,
    struck: [],
  };
  w.ai = ai;
}

export function aiRecompute(_w: World, _c: Content): void {}

export function aiTick(_w: World, _c: Content): void {}

export function aiStress(_w: World, _c: Content): void {}

export function aiTrigger(_w: World, _c: Content, _t: Trigger): void {}

export function aiChoose(w: World, _c: Content, _choice: string): boolean {
  w.event = null;
  return true;
}

export function aiEnd(_w: World, _c: Content): EndReason | null {
  return null;
}

export function aiHistory(w: World): number[] {
  const ai = w.ai;
  return ai ? [ai.dep, ai.ctrl, ai.trust, ai.cap] : [];
}

export function aiUnique(w: World): { k: number; note: string } {
  const t = w.ai ? w.ai.trust : 0;
  return { k: t / 100, note: `${Math.round(t)}%` };
}

export function aiLocked(_w: World, _c: Content, _node: NodeDef): boolean {
  return false;
}

export function aiCostMult(w: World): number {
  return w.ai ? w.ai.traits.costMult : 1;
}
