import type { DiscoveryDef } from '@lr/sim-core';
import type { CardId } from './types';

interface StageCard {
  title: string;
  text: string;
  category: DiscoveryDef['cat'];
  defense: CardId;
}

/** One collectible and one independent defense effect per campaign stage. */
export const STAGE_CARDS: Readonly<Record<string, StageCard>> = {
  'bio-1': { title: '붐비는 대기실', text: '한곳에 사람이 몰리면 도움이 필요한 사람을 제때 찾기 어렵습니다.', category: 'spread', defense: 'weakBio' },
  'bio-2': { title: '환승역의 사각지대', text: '여러 길이 만나는 곳일수록 어느 길에서 문제가 시작됐는지 놓치기 쉽습니다.', category: 'detect', defense: 'unlockDetect' },
  'bio-3': { title: '늦게 울린 경보', text: '작은 변화가 겹쳐도 각자 자기 기록만 보면 첫 경보가 늦어집니다.', category: 'detect', defense: 'revealSignal' },
  'bio-4': { title: '점검표의 빈칸', text: '서류에는 준비가 끝났다고 적혀 있어도 현장의 회복은 더딜 수 있습니다.', category: 'response', defense: 'weakRegen' },
  'bio-5': { title: '항구에 묶인 물자', text: '문을 닫은 항구에서는 도시를 지킬 물자도 함께 발이 묶입니다.', category: 'response', defense: 'unlockBlock' },
  'bio-6': { title: '고립된 마지막 기지', text: '기지 하나만 남으면 마지막 위협을 버텨 줄 이웃도 없습니다.', category: 'refuge', defense: 'sealBoss' },

  'ai-1': { title: '건너뛴 검증', text: '출시를 서두르면 시험에서 놓친 문제가 일상으로 들어옵니다.', category: 'oversight', defense: 'revealMask' },
  'ai-2': { title: '하나뿐인 비서', text: '모두가 같은 비서에 의지하면 그 비서가 멈췄을 때의 손실도 커집니다.', category: 'control', defense: 'weakDrain' },
  'ai-3': { title: '멈춰 선 생산선', text: '자동화된 공정 하나가 멈추자 다음 공정도 기다려야 했습니다.', category: 'cascade', defense: 'weakJam' },
  'ai-4': { title: '하나뿐인 예비 전원', text: '여러 시설이 같은 전원에 기대면 한 번의 정전이 도시 전체에 번집니다.', category: 'cascade', defense: 'unlockRecover' },
  'ai-5': { title: '형식뿐인 감독', text: '규칙이 있어도 실제로 무엇을 하는지 살펴볼 사람이 필요합니다.', category: 'oversight', defense: 'weakCamo' },
  'ai-6': { title: '이름만 남은 승인권', text: '결정이 이미 내려진 뒤의 서명은 사람이 쥔 권한처럼 보일 뿐입니다.', category: 'control', defense: 'weakGate' },

  'war-1': { title: '비어 있는 비축고', text: '자원이 모자라자 도시가 먼저 쓸 수 있는 대응 수단이 줄었습니다.', category: 'response', defense: 'unlockRespond' },
  'war-2': { title: '엇갈린 명령', text: '여러 진영이 뛰어든 순간 하나의 충돌이 여러 곳의 위기가 됐습니다.', category: 'escalation', defense: 'weakSplit' },
  'war-3': { title: '우회로 없는 항로', text: '하나의 항로가 끊기자 멀리 떨어진 도시까지 보급을 기다렸습니다.', category: 'cascade', defense: 'sealOne' },
  'war-4': { title: '늦어진 대피', text: '한 지역의 위기가 커지는 동안 이웃 도시에 남은 대응 시간도 줄었습니다.', category: 'response', defense: 'weakWar' },
  'war-5': { title: '확인되지 않은 경보', text: '서로를 의심하던 진영은 같은 경보를 보고도 다른 상황을 떠올렸습니다.', category: 'oversight', defense: 'revealAlarm' },
  'war-6': { title: '집중된 지휘권', text: '마지막 결정을 한곳에 맡긴 탓에 모두가 같은 판단에 매달렸습니다.', category: 'control', defense: 'weakBig' },
};
