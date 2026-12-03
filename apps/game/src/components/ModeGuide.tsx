import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Family, Outcome } from '@lr/sim-core';
import { AGENCY_LOST, AI_TUNE } from '@lr/sim-core';
import { content, FAMILY_NAME, OUTCOME_NAME } from '@lr/content';
import { CHAPTERS } from '@lr/defense';
import { aiGuideSignals } from '../aiGuide';
import { stageUnlocked } from '../codex';
import { defenseGuidePages } from '../defenseGuide';
import { isOpen, selectedLevel } from '../defenseStore';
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
  caption?: string;
  detail?: { label: string; text: string };
}

const pictures = import.meta.glob<string>('./guide-pictures/*.webp', { eager: true, import: 'default' });

function designPages(guide: Family, goal: Outcome): Page[] {
  const autoEnd = goal === 'subjugation' || goal === 'extinction';
  const signalPictures = {
    dependence: ['ai-signals', '사람들은 어떤 일까지 AI에 맡길까요?'],
    trust: ['ai-trust', 'AI를 믿으면 뭐가 달라질까요?'],
    agency: ['ai-agency', '마지막 결정은 누가 내릴까요?'],
  } as const;
  const signals: Page[] = guide === 'ai' ? aiGuideSignals(goal).map(signal => {
    const [picture, title] = signalPictures[signal.id];
    return { label: signal.label, title, picture, alt: '반역 지도에서 ' + signal.label + ' 수치를 강조한 화면', text: signal.help,
      detail: signal.id === 'trust' ? { label: '최종 점수에도 들어가나요?', text: '네. AI의 정체가 드러난 순간의 신뢰도로 ‘끝까지 믿음’ 점수를 매겨요. 끝까지 정체를 숨겼다면 판이 끝날 때의 신뢰도를 써요.' } : undefined };
  }) : [{
    label: '볼 숫자', picture: guide + '-signals',
    alt: guide === 'bio' ? '역병 지도 아래의 감염 중 인원과 사망자 수' : '전쟁 지도 위의 진영 긴장, 충돌 단계, 다음 단계까지의 진행률',
    title: guide === 'bio' ? '감염 중과 사망을 같이 봐요' : '싸움이 얼마나 커졌는지 봐요',
    text: guide === 'bio' ? '지금 아픈 사람이 적은데 사망만 늘면 더 퍼지기 어려워요. 지도 아래 두 숫자를 같이 보세요.'
      : '게임 속 AI 경쟁으로 긴장이 쌓여요. 위기가 생기면 ‘다음 단계까지’가 찰 때마다 핵전쟁에 한 단계 가까워져요.',
  }];
  let finishText = autoEnd ? '결과 화면에서 ‘목표 달성’을 확인하세요.' : '‘계속’을 고르면 같은 판을 더 해 볼 수 있어요.';
  if (guide === 'ai') {
    finishText = goal === 'subjugation'
      ? `인간 통제가 ${Math.round(AGENCY_LOST * 100)}% 미만이면 메뉴의 ‘판정 받기’로 이길 수 있어요. 그대로 ${AI_TUNE.lowDays}일이 이어지면 자동으로 끝나요. AI의 정체가 드러난 뒤에는 ${AI_TUNE.lowDaysRevealed}일이 필요해요.`
      : '목표에 닿기 전에 판이 끝나면 실패예요. ‘계속’을 골라도 이미 달성한 목표는 유지돼요.';
  }
  return [
    { label: '목표', picture: guide + '-goal' + (goal === 'catastrophe' ? '' : '-' + goal), alt: FAMILY_NAME[guide] + ' 지도 위에 표시된 목표 ' + OUTCOME_NAME[goal],
      title: '이번 판의 목표는 ‘' + OUTCOME_NAME[goal] + '’', text: (guide === 'ai' ? '이 판에서는 AI로 플레이해요. ' : '') + guideGoal(goal) },
    ...signals,
    { label: guide === 'ai' ? '판정' : '판 끝내기', picture: autoEnd ? 'result' : 'finish', alt: autoEnd ? '목표 달성이 찍힌 실제 결과 화면 예시' : '목표를 이루었을 때 나오는 판정 받기와 계속 버튼',
      title: goal === 'subjugation' ? '언제 ‘영구 종속’으로 이길까요?' : autoEnd ? '목표에 닿으면 판이 끝나요' : '목표 달성이 뜨면 ‘판정 받기’를 눌러요',
      text: finishText },
  ];
}

function GuideSheet({ guide, close }: { guide: Guide; close: () => void }) {
  const [i, setIndex] = useState(0);
  const [error, setError] = useState('');
  const ref = useDialogKeys<HTMLElement>(close);
  const stage = content.stages.find(s => s.id === S.cfg.stage);
  const level = selectedLevel();
  const pages: Page[] = guide === 'survive' ? defenseGuidePages(level) : designPages(guide, stage?.goal ?? 'catastrophe');
  const page = pages[i];
  const locked = guide === 'survive' ? !isOpen(level.id) : !!stage && !stageUnlocked(stage.id);
  const practice = () => {
    if (guide === 'survive') {
      if (!startDefenseTutorial()) { setError('앞 레벨을 깨면 이곳에서 연습할 수 있어요.'); return; }
    }
    else if (!startTutorial()) { setError(S.error || '스테이지를 열지 못했어요.'); return; }
    close();
  };
  const title = (guide === 'survive' ? '살아남기' : FAMILY_NAME[guide]) + ' 튜토리얼';
  return <div className="scrim guide-scrim" onClick={close}>
    <section className="sheet sheet-center mode-guide" role="dialog" aria-label={title} aria-modal="true" tabIndex={-1}
      ref={ref} onClick={e => e.stopPropagation()}>
      <header className="sheet-head"><div><h2>{title}</h2>
        {guide === 'survive' && <span className="guide-context">{level.chapter}장 {CHAPTERS[level.chapter - 1].name} · {level.chapter}-{String(level.index).padStart(2, '0')} {level.name}</span>}
      </div><button className="icon-btn" onClick={close} aria-label="닫기" data-back="close"><Icon name="close" /></button></header>
      <div className="guide-tabs" role="group" aria-label="그림 도움말">
        {pages.map((p, index) => <button key={p.label} aria-pressed={index === i} onClick={() => setIndex(index)}>{p.label}</button>)}
      </div>
      <div className="mode-guide-body" key={page.label} aria-live="polite">
        <figure><img className="guide-picture" src={pictures['./guide-pictures/' + page.picture + '.webp']} alt={page.alt} width="390" height="178" />
          {page.caption && <figcaption>{page.caption}</figcaption>}
        </figure>
        <h3>{page.title}</h3><p>{page.text}</p>
        {page.detail && <details className="guide-detail"><summary>{page.detail.label}</summary><p>{page.detail.text}</p></details>}
      </div>
      {error && <p className="guide-error" role="alert">{error}</p>}
      <footer className="guide-actions">
        {i < pages.length - 1 && <button className="btn" onClick={() => setIndex(i + 1)}>다음 그림 <Icon name="chevron" size={14} /></button>}
        <button className="btn primary" onClick={practice} disabled={locked}><Icon name="play" size={15} />
          {locked ? (guide === 'survive' ? '앞 레벨을 깨면 열려요' : '앞 스테이지를 깨면 열려요') : '게임에서 따라하기'}</button>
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
