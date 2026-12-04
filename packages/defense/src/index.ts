/**
 * 살아남기 — 실시간 디펜스 「방어선」.
 * 설계: 기획서/10_v2_설계.md 7절.
 *
 * 한 판: 예산으로 시설(탐지·차단·대응·회복, 각 3단계)을 짓고 올려 위협의 웨이브를 막는다.
 * 위협을 놓치면 신뢰가 깎이고, 0 이 되면 진다. 이기면 남은 신뢰로 별(1~3)을 받는다.
 * 레벨: 4장 × 10. 장을 깨면 그 장의 어려움이 열린다.
 *
 * 화면이 쓰는 순서: createDefense → (매 프레임) defStep + 조회(query) → 명령(commands) → judgeDefense.
 * balance.ts 는 개발용 명령줄 도구라 여기서 내보내지 않는다.
 */
export * from './bonus';
export * from './facilityModels';
export * from './checkpoint';
export * from './types';
export * from './data';
export * from './leaders';
export * from './maps';
export * from './levels';
export * from './map';
export * from './cards';
export * from './combat';
export * from './stageCards';
export * from './sim';
export * from './commands';
export * from './score';
export * from './text';
export * from './query';
export * from './bot';
