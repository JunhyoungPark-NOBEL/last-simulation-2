import type { Content, EventText, LogEntry, NodeDef, PendingEvent, World } from '@lr/sim-core';

/**
 * 전쟁 계열의 화면 문장 (뼈대: 전쟁 계열 담당이 채운다).
 *  warLog         관측 일지 한 줄. 전쟁 계열의 로그 코드가 아니면 null
 *  warEffectLines 노드 효과를 한 줄씩 풀어 쓴 것 (원인 분해 · 노드 상세)
 *  warEventText   선택 사건(w.event)의 제목과 본문. 전쟁 사건이 아니면 null
 *  warLockText    노드가 '전쟁만의 조건'으로 잠겼을 때 그 조건 한 줄 (예: "실제 역량 40 이상에서 열립니다."). 모르면 null
 */
export function warEventText(_c: Content, _w: World, _ev: PendingEvent): EventText | null {
  return null;
}

export function warLockText(_c: Content, _w: World, _node: NodeDef): string | null {
  return null;
}

export function warLog(_c: Content, _e: LogEntry): string | null {
  return null;
}

export function warEffectLines(_c: Content, node: NodeDef): string[] {
  return node.effects.map((e) => `${e.trait} ${e.op === 'mul' ? '×' : e.op === 'set' ? '=' : '+'}${e.value}`);
}
