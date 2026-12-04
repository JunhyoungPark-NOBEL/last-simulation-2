import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Family, Outcome, StageDef } from '@lr/sim-core';
import { AGENCY_LOST, AI_TUNE } from '@lr/sim-core';
import { FAMILY_BLURB, FAMILY_NAME, OUTCOME_NAME } from '@lr/content';
import { CHAPTERS } from '@lr/defense';
import type { LevelDef } from '@lr/defense';
import { designLessons } from '../designLessons';
import { cardLesson } from '../cardGuide';
import { stageUnlocked } from '../codex';
import { defenseGuidePages } from '../defenseGuide';
import { isOpen, selectLevel } from '../defenseStore';
import { S, selectStage } from '../session';
import { guideGoal, startDefenseTutorial, startTutorial } from '../tutorial';
import { Icon } from './Icons';
import { useDialogKeys } from './ShopDialog';
import { useLocale } from '../i18n/locale';
import './modeGuide.css';

type GuideTarget = { mode: 'destroy'; stage: StageDef } | { mode: 'survive'; level: LevelDef };
interface Page {
  label: string;
  picture: string;
  alt: string;
  title: string;
  text: string;
  caption?: string;
  detail?: { label: string; text: string };
}

const pictures = import.meta.glob<string>('./guide-pictures/**/*.webp', { eager: true, import: 'default' });

function designPages(guide: Family, goal: Outcome): Page[] {
  const autoEnd = goal === 'subjugation' || goal === 'extinction';
  const signalPictures = {
    dependence: ['ai-signals', '사람들은 어떤 일까지 AI에 맡길까요?'],
    trust: ['ai-trust', 'AI를 믿으면 뭐가 달라질까요?'],
    agency: ['ai-agency', '마지막 결정은 누가 내릴까요?'],
    spread: ['bio-spread', '전파력 1배는 무슨 뜻일까요?'],
    exposure: ['bio-exposure', '세상은 얼마나 눈치챘을까요?'],
    fatality: ['bio-fatality', '이 비율이 곧 사망자 수일까요?'],
    tension: ['war-tension', '아직 평온한데 왜 긴장이 높을까요?'],
    rung: ['war-rung', '어느 권역의 위기가 가장 클까요?'],
    progress: ['war-progress', '다음 단계는 언제 시작될까요?'],
  } as const;
  const signals: Page[] = designLessons(guide, goal).map(signal => {
    const [picture, title] = signalPictures[signal.id];
    return { label: signal.label, title, picture, alt: FAMILY_NAME[guide] + ' 지도에서 ' + signal.label + ' 수치를 강조한 화면', text: signal.help,
      detail: signal.id === 'trust' ? { label: '최종 점수에도 들어가나요?', text: '네. AI의 정체가 드러난 순간의 신뢰도로 ‘끝까지 믿음’ 점수를 매겨요. 끝까지 정체를 숨겼다면 판이 끝날 때의 신뢰도를 써요.' } : undefined };
  });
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
    { label: '카드 효과', picture: guide + '-effect', alt: '설계 화면에서 고른 카드의 이름과 효과',
      title: guide === 'bio' ? '통찰을 꾸준히 더 받으려면?' : '이 카드를 사면 뭐가 달라질까요?', text: cardLesson[guide] },
    { label: '판정', picture: autoEnd ? 'result' : 'finish', alt: autoEnd ? '목표 달성이 찍힌 실제 결과 화면 예시' : '목표를 이루었을 때 나오는 판정 받기와 계속 버튼',
      title: goal === 'subjugation' ? '언제 ‘영구 종속’으로 이길까요?' : autoEnd ? '목표에 닿으면 판이 끝나요' : '목표 달성이 뜨면 ‘판정 받기’를 눌러요',
      text: guide !== 'ai' ? guideGoal(goal) + ' ' + finishText : finishText },
  ];
}

function GuideSheet({ target, close }: { target: GuideTarget; close: () => void }) {
  const locale = useLocale();
  const [i, setIndex] = useState(0);
  const [error, setError] = useState('');
  const ref = useDialogKeys<HTMLElement>(close);
  const level = target.mode === 'survive' ? target.level : null;
  const chapter = level && CHAPTERS[level.chapter - 1];
  const pages: Page[] = target.mode === 'survive' ? defenseGuidePages(target.level) : designPages(target.stage.family, target.stage.goal);
  const intro = target.mode === 'survive' ? CHAPTERS[target.level.chapter - 1].line : FAMILY_BLURB[target.stage.family];
  const page = pages[i];
  const imageFile = page.picture + '.webp';
  const source = pictures[`./guide-pictures/${locale}/${imageFile}`] ?? pictures['./guide-pictures/' + imageFile];
  const locked = target.mode === 'survive' ? !isOpen(target.level.id) : !stageUnlocked(target.stage.id);
  const practice = () => {
    if (locked) return;
    if (target.mode === 'survive') {
      selectLevel(target.level.id);
      if (!startDefenseTutorial()) { setError('앞 레벨을 깨면 이곳에서 연습할 수 있어요.'); return; }
    } else {
      selectStage(target.stage.id);
      if (!startTutorial()) { setError(S.error || '스테이지를 열지 못했어요.'); return; }
    }
    close();
  };
  const title = (target.mode === 'survive' ? '살아남기' : FAMILY_NAME[target.stage.family]) + ' 튜토리얼';
  return <div className="scrim guide-scrim" onClick={close}>
    <section className="sheet sheet-center mode-guide" role="dialog" aria-label={title} aria-modal="true" tabIndex={-1}
      ref={ref} onClick={e => e.stopPropagation()}>
      <header className="sheet-head"><div><h2>{title}</h2>
        <span className="guide-context">{level && chapter
          ? <>{level.chapter}장 {chapter.name} · {level.chapter}-{String(level.index).padStart(2, '0')} {level.name}</>
          : target.mode === 'destroy' && <>{target.stage.order}. {target.stage.title}</>}</span>
      </div><button className="icon-btn" onClick={close} aria-label="닫기" data-back="close"><Icon name="close" /></button></header>
      <div className="guide-tabs" role="group" aria-label="그림 도움말">
        {pages.map((p, index) => <button key={p.label} aria-pressed={index === i} onClick={() => setIndex(index)}>{p.label}</button>)}
      </div>
      <div className="mode-guide-body" key={page.label} aria-live="polite">
        <figure><img className={'guide-picture' + (page.picture.endsWith('-effect') || page.picture.endsWith('-build') || ['survive-field', 'survive-skill', 'survive-hand'].includes(page.picture) ? ' effect-picture' : '')} src={source} alt={page.alt} width="390" height="178" />
          {page.caption && <figcaption>{page.caption}</figcaption>}
        </figure>
        <h3>{page.title}</h3><p>{i === 0 && <>{intro} </>}{page.text}</p>
        {page.detail && <details className="guide-detail"><summary>{page.detail.label}</summary><p>{page.detail.text}</p></details>}
      </div>
      {error && <p className="guide-error" role="alert">{error}</p>}
      <footer className="guide-actions">
        {i < pages.length - 1 && <button className="btn" onClick={() => setIndex(i + 1)}>다음 그림 <Icon name="chevron" size={14} /></button>}
        <button className="btn primary" onClick={practice} disabled={locked}><Icon name="play" size={15} />
          {locked ? (target.mode === 'survive' ? '앞 레벨을 깨면 열려요' : '앞 스테이지를 깨면 열려요') : '게임에서 따라하기'}</button>
      </footer>
    </section>
  </div>;
}

export function ModeGuideButton({ target }: { target: GuideTarget }) {
  const [open, setOpen] = useState<GuideTarget | null>(null);
  const name = target.mode === 'survive' ? CHAPTERS[target.level.chapter - 1].name : FAMILY_NAME[target.stage.family];
  return <>
    <button className="mode-guide-button" onClick={() => setOpen(target)} aria-haspopup="dialog" aria-expanded={!!open}
      aria-label={name + ' 튜토리얼'}>
      <Icon name="help" size={17} /><span>튜토리얼</span>
    </button>
    {open && createPortal(<GuideSheet target={open} close={() => setOpen(null)} />, document.body)}
  </>;
}
