import type { LeaderEffectDef, LeaderEffectId } from './types';

/**
 * 지도자의 고유 능력 — 화면에는 버튼 하나다. 대상은 고르지 않는다 (알아서 정한다).
 * 성장 체계(packages/meta)가 지도자 카드를 이 id 에 붙인다 (DefenseBonus.leader).
 * 지도자는 가상의 직함일 뿐 실존 인물이 아니다. role 은 어울리는 직함의 예다.
 * 세기 배율(DefenseBonus.leaderPower)이 아래 LEADER_FX 의 수치를 키운다.
 * desc 는 세기 1 의 글이다. 세기를 반영한 글은 text.ts 의 leaderDesc(id, p) 가 같은 문장으로 만든다
 * (text.ts 가 이 파일을 읽으므로 여기서는 text.ts 를 부르지 않는다. 두 글이 같은지는 시험이 지킨다).
 */
export const LEADER_EFFECTS: LeaderEffectDef[] = [
  {
    id: 'emergencyOrder',
    name: '비상 명령',
    desc: '이번 웨이브에 잃은 신뢰의 60%를 되찾습니다. 한 판에 한 번.',
    role: '대통령',
    cooldown: 0,
    charges: 1,
  },
  {
    id: 'budgetSurge',
    name: '추가 예산',
    desc: '예산 60을 바로 받습니다.',
    role: '총리',
    cooldown: 150,
    charges: 0,
  },
  {
    id: 'trustSurge',
    name: '대국민 담화',
    desc: '신뢰를 5 되찾습니다.',
    role: '대변인',
    cooldown: 150,
    charges: 0,
  },
  {
    id: 'fastTrack',
    name: '긴급 입법',
    desc: '규범을 하나 더 고릅니다. 한 판에 한 번.',
    role: '의회 의장',
    cooldown: 0,
    charges: 1,
  },
  {
    id: 'globalSlow',
    name: '이동 제한',
    desc: '10초 동안 모든 위협이 절반 속도로 움직입니다.',
    role: '사무총장',
    cooldown: 90,
    charges: 0,
  },
  {
    id: 'rally',
    name: '총동원',
    desc: '수호자 기술을 바로 다시 쓸 수 있고, 15초 동안 수호자 주변 효과가 30% 세집니다.',
    role: '연합 의장',
    cooldown: 100,
    charges: 0,
  },
  {
    id: 'aiAudit',
    name: 'AI 일제 점검',
    desc: 'AI 위협을 모두 드러내고 5초 멈춥니다.',
    role: '감독 위원장',
    cooldown: 120,
    charges: 0,
  },
  {
    id: 'relief',
    name: '인력 증원',
    desc: '20초 동안 대응팀 공격이 30% 빨라집니다.',
    role: '재건 장관',
    cooldown: 120,
    charges: 0,
  },
];

export const LEADER: Record<LeaderEffectId, LeaderEffectDef> = Object.fromEntries(
  LEADER_EFFECTS.map((d) => [d.id, d]),
) as Record<LeaderEffectId, LeaderEffectDef>;

export const LEADER_IDS = LEADER_EFFECTS.map((d) => d.id);

/** 고유 능력의 수치 (세기 배율 p 를 곱한다) */
export const LEADER_FX = {
  /** 비상 명령: 이번 물결에 잃은 신뢰를 되찾는 비율 (상한 1) */
  refund: 0.6,
  budget: 60,
  trust: 5,
  /** 이동 제한: 둔화 · 시간 */
  slow: 0.5,
  slowT: 10,
  /** 총동원: 오라 세기 · 시간 */
  rallyAura: 0.3,
  rallyT: 15,
  /** AI 일제 점검: 멈춤 (초) */
  auditStun: 5,
  /** 인력 증원: 대응팀 공격 속도 · 시간 */
  reliefRate: 0.3,
  reliefT: 20,
};
