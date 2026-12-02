/**
 * 전쟁 계열 — AI 군비 경쟁이 위기를 기계의 속도로 끌어올린다. (뼈대: 전쟁 계열 담당이 채운다)
 *
 * 엔진이 부르는 자리 (이름과 모양을 바꾸지 말 것):
 *  warInit      createWorld 끝에서 한 번. w.war 를 만든다
 *  warRecompute 노드를 산 뒤. 특성을 다시 계산한다
 *  warTick      매 틱 (bioTick 다음). 긴장·위기·사다리·인류 프로젝트
 *  warStress    매 틱 (bioStress 다음). 기둥 스트레스를 '더한다' (핵겨울은 nuke.ts 가 따로 더한다)
 *  warTrigger   노드의 trigger 가 있을 때 (획득 직후)
 *  warChoose    선택 사건(w.event)에 플레이어가 답했을 때. 처리했으면 w.event 를 null 로
 *  warEnd       매 틱 끝. 판이 끝났으면 이유를, 아니면 null
 *  warHistory   10틱마다. 그래프용 계열 지표
 *  warUnique    판정. 계열 고유 점수 '아무도 원치 않음' (0..1) 과 화면 근거
 *  warCostMult  노드 비용 배율
 *  warLocked    노드가 전쟁만의 조건(minRung 말고 더) 때문에 아직 잠겼는가
 */
import type { Content, EndReason, NodeDef, Trigger, WarState, WarTraits, World } from './types';

export const WAR_BASE: WarTraits = {
  race: 1,
  auto: 0,
  falseAlarm: 1,
  deceive: 0,
  provoke: 1,
  escalate: 1,
  silence: 0,
  cities: 1,
  soot: 1,
  cyber: 0,
  swarm: 0,
  costMult: 1,
};

export function warInit(w: World, c: Content): void {
  const blocs = c.war.blocs;
  const pairs = (blocs.length * (blocs.length - 1)) / 2;
  const st: WarState = {
    traits: { ...WAR_BASE },
    tension: new Array<number>(pairs).fill(10),
    crisis: null,
    top: 0,
    crises: 0,
    exchanged: false,
    arsenal: blocs.map((b) => b.arsenal),
  };
  w.war = st;
}

export function warRecompute(_w: World, _c: Content): void {}

export function warTick(_w: World, _c: Content): void {}

export function warStress(_w: World, _c: Content): void {}

export function warTrigger(_w: World, _c: Content, _t: Trigger): void {}

export function warChoose(w: World, _c: Content, _choice: string): boolean {
  w.event = null;
  return true;
}

export function warEnd(_w: World, _c: Content): EndReason | null {
  return null;
}

export function warHistory(w: World): number[] {
  const s = w.war;
  if (!s) return [];
  return [Math.max(0, ...s.tension), s.crisis ? s.crisis.rung : 0, w.nuke.soot];
}

export function warUnique(_w: World): { k: number; note: string } {
  return { k: 0, note: '' };
}

export function warLocked(_w: World, _c: Content, _node: NodeDef): boolean {
  return false;
}

export function warCostMult(w: World): number {
  return w.war ? w.war.traits.costMult : 1;
}
