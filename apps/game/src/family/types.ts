import type { Content, World } from '@lr/sim-core';
import type { Theme } from '../settings';
import type { RegionMark } from '../components/Globe';

/**
 * 갈래마다 다른 판 화면의 숫자와 표식.
 * 지구본 · 아래 막대 · 위쪽 칩 · 권역 카드 · 인류 대응 서랍은 모양이 같고, 무엇을 보여 줄지만 갈래가 정한다.
 * (그리는 쪽은 components/Globe · Hud. 여기서는 값과 글만 만든다)
 */

/** 숫자 하나: 이름과 값. tone 은 색 — fam 갈래 색, dead 피해, pop 기본, civ 청록(low 면 경고) */
export interface FamNum {
  label: string;
  value: string;
  tone: 'fam' | 'dead' | 'pop' | 'civ';
  low?: boolean;
  title?: string;
}

/** 아래 막대: 세계 전체를 한 줄로. 진한 구간(피해) 뒤에 갈래 색 구간(지금 번지는 것) */
export interface FamBar {
  /** 0..1 */
  dark: number;
  /** 0..1 (dark + fam ≤ 1) */
  fam: number;
  title: string;
  aria: string;
  /** 막대 아래 숫자 (넷까지) */
  nums: FamNum[];
}

/** 위쪽 상태 칩 (경보 · 목표 칩 옆에 붙는 갈래 고유 칩) */
export interface FamChip {
  key: string;
  label: string;
  value: string;
  /** 값 옆의 작은 글 */
  sub?: string;
  /** warn 주의(노랑) · hot 위험(갈래 색) · calm 안정(청록) */
  tone?: 'warn' | 'hot' | 'calm';
  title: string;
  /** 칸 표시 (예: 단계 3/7) */
  pips?: { on: number; max: number };
}

/** 권역 카드 '자세히' 의 한 줄 */
export interface FamLine {
  label: string;
  value: string;
  hot?: boolean;
  title?: string;
}

export interface FamTile {
  label: string;
  value: string;
  title: string;
}

export interface FamilyView {
  /** 지구본 위 갈래 색 (r,g,b) */
  signal(theme: Theme): string;
  /** 지구본의 권역 표식 (content.regions 순서) */
  marks(w: World, c: Content): RegionMark[];
  /** 아래 막대와 숫자 */
  bar(w: World, c: Content): FamBar;
  /** 위쪽 칩 (없으면 빈 배열) */
  chips(w: World, c: Content): FamChip[];
  /** 권역 카드의 숫자 셋 */
  regionNums(w: World, c: Content, i: number): FamNum[];
  /** 권역 카드 이름 아래 꼬리표에 덧붙일 말 (예: '위기 지역') */
  regionTag(w: World, c: Content, i: number): string;
  /** 권역 카드 '자세히' */
  regionMore(w: World, c: Content, i: number): FamLine[];
  /** 인류 대응 버튼의 한 줄과 진행도 0..1. extra 는 좁은 화면에서 숨기는 덧붙임 (예: '· 약 550일'. 앞 여백은 CSS 가 띄운다) */
  humanityHeadline(w: World, c: Content): { label: string; frac: number; extra?: string };
  /** 인류 대응 서랍 위쪽의 타일 셋 */
  humanityTiles(w: World, c: Content): FamTile[];
  /** 메뉴 '지구 읽는 법'에서 번짐의 풀이 (없으면 역병의 문구) */
  glowLegend?: string;
  /** 메뉴 '지구 읽는 법'에서 점선 테의 풀이 (없으면 공용 문구) */
  dashLegend?: string;
}
