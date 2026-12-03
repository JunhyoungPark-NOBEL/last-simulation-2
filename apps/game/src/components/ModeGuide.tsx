import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Family, Outcome } from '@lr/sim-core';
import { content, FAMILY_NAME, OUTCOME_NAME } from '@lr/content';
import { stageUnlocked } from '../codex';
import { S } from '../session';
import { guideGoal, startDefenseTutorial, startTutorial } from '../tutorial';
import { Icon } from './Icons';
import { useDialogKeys } from './ShopDialog';
import './modeGuide.css';

type Guide = Family | 'survive';
interface Page {
  label: string;
  picture: string;
  alt: string;
  title: string;
  text: string;
}

const pictures = import.meta.glob<string>('./guide-pictures/*.webp', { eager: true, import: 'default' });

function guidePages(guide: Guide, goal: Outcome): Page[] {
  if (guide === 'survive') return [
    { label: '목표', picture: 'survive-goal', alt: '살아남기 지도 위에서 신뢰 막대와 웨이브 수를 확인하는 화면',
      title: '마지막 적까지 도시를 지켜요', text: '적을 놓치면 위쪽 신뢰 막대가 줄어요. 끝까지 1이라도 남으면 이겨요.' },
    { label: '시설 짓기', picture: 'survive-build', alt: '지도에서 빈 건설 자리를 눌러 대응팀을 고르는 메뉴',
      title: '길 옆 빈 자리에 대응팀을 지어요', text: '빈 자리에서 ‘대응팀’을 고르면 가까운 적을 막아요. 휴대폰은 한 번 더 눌러 지어요.' },
    { label: '시작', picture: 'survive-start', alt: '방어 지도 오른쪽 아래에서 첫 무리를 부르는 시작 버튼',
      title: '오른쪽 아래 ▶를 눌러요', text: '적이 한 무리씩 와요. 적을 놓친 길에 시설을 더 지으세요.' },
  ];
  const autoEnd = goal === 'subjugation' || goal === 'extinction';
  const first: Record<Family, string> = {
    bio: '지금 아픈 사람이 적은데 사망만 늘면 더 퍼지기 어려워요. 지도 아래 두 숫자를 같이 보세요.',
    ai: goal === 'subjugation'
      ? 'AI 의존도는 맡긴 일, 인간 통제는 사람이 쥔 결정권이에요. 이 판에서는 인간 통제를 보세요.'
      : 'AI 의존도는 맡긴 일, AI 신뢰도는 믿는 정도예요. 승리는 지도 위 ‘목표’로 정해요.',
    war: '게임 속 AI 경쟁으로 긴장이 쌓여요. 위기가 생기면 ‘다음 단계까지’가 찰 때마다 핵전쟁에 한 단계 가까워져요.',
  };
  return [
    { label: '목표', picture: guide + '-goal' + (goal === 'catastrophe' ? '' : '-' + goal), alt: FAMILY_NAME[guide] + ' 지도 위에 표시된 목표 ' + OUTCOME_NAME[goal],
      title: '이번 목표는 ‘' + OUTCOME_NAME[goal] + '’예요', text: guideGoal(goal) },
    { label: '볼 숫자', picture: guide + '-signals', alt: guide === 'bio' ? '역병 지도 아래에서 감염 중·사망 수를 읽는 실제 화면' : '지도 위에 나란히 놓인 ' + FAMILY_NAME[guide] + '의 세 가지 수치',
      title: guide === 'bio' ? '감염 중과 사망을 같이 봐요' : guide === 'ai' ? '사람이 AI에 얼마나 맡겼는지 봐요' : '싸움이 얼마나 커졌는지 봐요',
      text: first[guide] },
    { label: '판 끝내기', picture: autoEnd ? 'result' : 'finish', alt: autoEnd ? '목표 달성이 찍힌 실제 결과 화면 예시' : '목표를 이루었을 때 나오는 판정 받기와 계속 버튼',
      title: autoEnd ? '목표에 닿으면 판이 끝나요' : '목표 달성이 뜨면 ‘판정 받기’를 눌러요',
      text: autoEnd ? '결과 화면에서 ‘목표 달성’을 확인하세요.' : '지금까지의 결과로 승리해요. ‘계속’을 누르면 같은 판을 더 해 볼 수 있어요.' },
  ];
}

function GuideSheet({ guide, close }: { guide: Guide; close: () => void }) {
  const [i, setIndex] = useState(0);
  const [error, setError] = useState('');
  const ref = useDialogKeys<HTMLElement>(close);
  const stage = content.stages.find(s => s.id === S.cfg.stage);
  const pages = guidePages(guide, stage?.goal ?? 'catastrophe');
  const page = pages[i];
  const locked = guide !== 'survive' && !!stage && !stageUnlocked(stage.id);
  const practice = () => {
    if (guide === 'survive') startDefenseTutorial();
    else if (!startTutorial()) { setError(S.error || '스테이지를 열지 못했어요.'); return; }
    close();
  };
  const title = (guide === 'survive' ? '살아남기' : FAMILY_NAME[guide]) + ' 튜토리얼';
  return <div className="scrim guide-scrim" onClick={close}>
    <section className="sheet sheet-center mode-guide" role="dialog" aria-label={title} aria-modal="true" tabIndex={-1}
      ref={ref} onClick={e => e.stopPropagation()}>
      <header className="sheet-head"><h2>{title}</h2><button className="icon-btn" onClick={close} aria-label="닫기" data-back="close"><Icon name="close" /></button></header>
      <div className="guide-tabs" role="group" aria-label="그림 도움말">
        {pages.map((p, index) => <button key={p.label} aria-pressed={index === i} onClick={() => setIndex(index)}>{p.label}</button>)}
      </div>
      <div className="mode-guide-body" key={page.picture} aria-live="polite">
        <img className="guide-picture" src={pictures['./guide-pictures/' + page.picture + '.webp']} alt={page.alt} width="390" height="178" />
        <h3>{page.title}</h3><p>{page.text}</p>
      </div>
      {error && <p className="guide-error" role="alert">{error}</p>}
      <footer className="guide-actions">
        {i < pages.length - 1 && <button className="btn" onClick={() => setIndex(i + 1)}>다음 그림 <Icon name="chevron" size={14} /></button>}
        <button className="btn primary" onClick={practice} disabled={locked}><Icon name="play" size={15} />
          {locked ? '앞 스테이지를 깨면 열려요' : '게임에서 따라하기'}</button>
      </footer>
    </section>
  </div>;
}

export function ModeGuideButton({ mode, family = 'bio' }: { mode: 'destroy' | 'survive'; family?: Family }) {
  const [open, setOpen] = useState(false);
  const guide = mode === 'survive' ? mode : family;
  return <>
    <button className="mode-guide-button" onClick={() => setOpen(true)} aria-label={(mode === 'survive' ? '살아남기' : FAMILY_NAME[family]) + ' 튜토리얼'}>
      <Icon name="help" size={17} /><span>튜토리얼</span>
    </button>
    {open && createPortal(<GuideSheet key={guide} guide={guide} close={() => setOpen(false)} />, document.body)}
  </>;
}
