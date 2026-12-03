import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Family } from '@lr/sim-core';
import { TOP_RUNG } from '@lr/sim-core';
import { FAMILY_NAME } from '@lr/content';
import { CHAPTERS, FACILITIES } from '@lr/defense';
import { stageUnlocked } from '../codex';
import { S } from '../session';
import { startDefenseTutorial, startTutorial } from '../tutorial';
import { Icon } from './Icons';
import type { IconName } from './Icons';
import { useDialogKeys } from './ShopDialog';
import './modeGuide.css';

type Reading = [label: string, value: string, fill?: number];
interface Scene { tab: string; readings: Reading[]; note: string }
interface Lesson { title: string; body: string; icon: IconName; scenes: [Scene, Scene] }
type Guide = Family | 'survive';

const warStory: Lesson = {
  title: '가상 진영의 경쟁이 위기로 번지는 과정',
  body: '두 진영은 상대가 앞설까 봐 군사 판단을 점점 더 AI에 맡깁니다. 이 경쟁으로 서로를 경계하는 정도가 ‘긴장’입니다. 긴장 끝에 위기가 생기면, 충돌이 다음 단계로 커지는 과정을 ‘확전 압력’으로 볼 수 있습니다.',
  icon: 'globe',
  scenes: [
    { tab: '위기 전', readings: [['가상 진영 사이의 긴장', '42 / 100', 42], ['현재 위기', '0곳']],
      note: '긴장이 있어도 아직 위기가 없는 장면입니다. 지도에서 점선 테가 나타난 권역을 눌러 상태를 읽으세요.' },
    { tab: '위기가 생긴 뒤', readings: [['현재 위기', '1곳'], ['확전 단계', '2단']],
      note: `지금은 2단입니다. 여기서 위기가 가라앉을 수도 있고, 확전이 이어져 마지막 ${TOP_RUNG}단인 ‘전면 핵전쟁’에 닿을 수도 있습니다. 스테이지 목표는 세계가 입은 피해로 판정합니다.` },
  ],
};
const warPressure: Lesson = {
  title: '압력이 차면 한 단 올라갑니다',
  body: '확전 단계는 각 위기의 현재 위치이고 압력은 그 위기가 다음 단계까지 얼마나 진행됐는지를 나타냅니다. 두 시점의 예시를 번갈아 보세요.',
  icon: 'ladder',
  scenes: [
    { tab: '단계가 바뀌기 전', readings: [['가상 권역의 확전 단계', '2단'], ['확전 압력', '96%', 96]], note: '압력이 96%여도 이 권역은 아직 2단입니다.' },
    { tab: '단계가 바뀐 뒤', readings: [['가상 권역의 확전 단계', '3단'], ['확전 압력', '8%', 8]], note: '100%를 지나 한 단 올라간 뒤의 예시입니다. 새로 보이는 압력은 다음 단계를 향한 수치입니다.' },
  ],
};
const warRegions: Lesson = {
  title: '어느 권역의 위기인지 확인하세요',
  body: '상단 칩은 현재 위기 가운데 가장 높은 단계를 보여 줍니다. 지구본에서 권역을 누르고 ‘자세히’를 열면 그 지역의 단계를 읽을 수 있습니다.',
  icon: 'globe',
  scenes: [
    { tab: '가상 권역 A', readings: [['상단 확전 단계', '3단'], ['선택한 권역', '3단']], note: '두 권역 중 A의 위기가 더 높아서 상단과 같은 단계가 보입니다.' },
    { tab: '가상 권역 B', readings: [['상단 확전 단계', '3단'], ['선택한 권역', '1단']], note: '같은 날 B를 선택하면 이 권역의 1단과 세계에서 가장 높은 3단을 함께 읽을 수 있습니다.' },
  ],
};
const conclusion: Lesson = {
  title: '목표를 읽고 판정 시점을 고르세요',
  body: '상단의 목표 칩은 이 스테이지에서 필요한 결말입니다. 목표에 도달해 선택지가 뜨면 그 시점의 판정을 받거나 같은 판을 이어갈 수 있습니다.',
  icon: 'flag',
  scenes: [
    { tab: '판정 받기', readings: [['목표', '달성'], ['다음 화면', '판정 결과']], note: '도달한 결말과 점수로 등급을 받고 이번 판의 보상을 확인합니다.' },
    { tab: '계속', readings: [['목표', '달성'], ['다음 화면', '지구본']], note: '같은 판이 이어집니다. 이후의 결과는 그때의 세계 상태에 따라 정해집니다.' },
  ],
};
const bioCounters: Lesson = {
  title: '현재 인원과 누적 기록을 비교하세요',
  body: '세계 현황의 ‘감염 중’은 지금의 인원입니다. 지구본에서 한 권역을 고른 뒤 ‘자세히’를 누르면 그 권역의 누적 감염도 확인할 수 있습니다.',
  icon: 'people',
  scenes: [
    { tab: '첫 관측', readings: [['가상 권역의 감염 중', '120명'], ['누적 감염', '3%']], note: '첫 기록에는 현재 인원과 지금까지 감염된 비율이 함께 표시돼 있습니다.' },
    { tab: '다음 관측', readings: [['가상 권역의 감염 중', '80명'], ['누적 감염', '4%']], note: '현재 인원이 줄어도 지금까지의 누적 기록은 늘 수 있습니다.' },
  ],
};
const designGraph: Lesson = {
  title: '설계표에서 비용과 조건을 확인하세요',
  body: '설계 화면의 선은 항목 사이의 선행 조건을 나타냅니다. 항목을 한 번 누르면 지금 가진 통찰과 필요한 통찰을 비교할 수 있습니다.',
  icon: 'graph',
  scenes: [
    { tab: '통찰이 부족할 때', readings: [['보유 통찰', '2'], ['예시 항목의 비용', '3']], note: '보유한 통찰이 비용보다 적습니다. 설명은 읽을 수 있습니다.' },
    { tab: '조건을 갖췄을 때', readings: [['보유 통찰', '4'], ['예시 항목의 비용', '3']], note: '선행 조건과 통찰을 모두 갖추면 획득 단추가 열립니다. 이 예시라면 획득 뒤 통찰 1이 남습니다.' },
  ],
};
const aiCounters: Lesson = {
  title: '신뢰와 인간 통제를 따로 읽으세요',
  body: '상단의 ‘신뢰’는 사람들이 AI를 믿는 정도입니다. 아래의 ‘인간 통제’는 인류가 아직 되찾을 수 있는 통제력을 보여 줍니다.',
  icon: 'chip',
  scenes: [
    { tab: '첫 관측', readings: [['신뢰', '65%', 65], ['인간 통제', '80%', 80]], note: '두 수치를 더해 100이 될 필요는 없습니다. 서로 다른 상태를 재는 계기입니다.' },
    { tab: '다음 관측', readings: [['신뢰', '65%', 65], ['인간 통제', '60%', 60]], note: '예시에서는 신뢰가 같고 인간 통제만 낮아졌습니다. 이번 판의 목표는 목표 칩에서 따로 확인하세요.' },
  ],
};
const cost = FACILITIES.respond.levels[0].cost;
const placement: Lesson = {
  title: '빈 자리에 첫 시설을 세우세요',
  body: '길을 따라 위협이 이동합니다. 빈 건설 자리를 눌러 범위를 살펴보고, 지나가는 길에 닿는 곳에 대응 시설을 지으세요.',
  icon: 'radar',
  scenes: [
    { tab: '빈 자리 선택', readings: [['예시 예산', '200'], ['대응 시설 기본 비용', String(cost)]], note: '건설 메뉴에서 시설의 역할과 비용을 확인합니다. 예산은 이 판 안에서 씁니다.' },
    { tab: '건설 뒤', readings: [['남은 예산', String(200 - cost)], ['자리 상태', '대응 시설 1단계']], note: '범위에 들어온 위협에 시설이 대응합니다. 시설 자리를 다시 누르면 강화 비용을 볼 수 있습니다.' },
  ],
};
const guardians: Lesson = {
  title: '웨이브와 수호자 기술을 조작하세요',
  body: '웨이브를 일찍 부르면 예산 보너스를 받습니다. 수호자의 기술 단추는 쓸 수 있을 때 빛납니다. 강화 화면에서 출전 수호자를 고를 수 있습니다.',
  icon: 'shield',
  scenes: [
    { tab: '기술 대기', readings: [['웨이브', '진행 중'], ['수호자', '대기']], note: '기술의 대기 시간과 사용 조건을 확인하면서 시설로 길을 지킵니다.' },
    { tab: '기술 준비', readings: [['웨이브', '진행 중'], ['수호자', '기술 사용 가능']], note: '빛나는 수호자 단추를 누르면 기술을 사용합니다. 수호자를 직접 편성하지 않은 경우에는 장 기본 수호자가 나갑니다.' },
  ],
};
const chapters: Lesson = {
  title: '도시의 신뢰를 지켜 다음 레벨을 여세요',
  body: '마지막 웨이브까지 신뢰가 남으면 다음 레벨이 열립니다. 2장은 반역의 AI 위협, 3장은 전쟁 위협을 막습니다. 강화 화면에서 착용한 공용 장비는 두 장에 모두 적용됩니다.',
  icon: 'star',
  scenes: [
    { tab: '별 두 개', readings: [['승리 시 남은 신뢰', '65', 65], ['획득 별', '★★']], note: '신뢰 40 이상으로 이기면 별 두 개입니다. 같은 레벨에 다시 도전해 최고 기록을 올릴 수 있습니다.' },
    { tab: '별 세 개', readings: [['승리 시 남은 신뢰', '85', 85], ['획득 별', '★★★']], note: `신뢰 80 이상으로 이기면 별 세 개입니다. 살아남기는 ${CHAPTERS.length}장이고, 장 마지막을 깨면 그 장의 어려움이 열립니다.` },
  ],
};
const lessons: Record<Guide, Lesson[]> = {
  bio: [bioCounters, designGraph, conclusion], ai: [aiCounters, designGraph, conclusion],
  war: [warStory, warPressure, warRegions, conclusion], survive: [placement, guardians, chapters],
};

function GuideSheet({ guide, close }: { guide: Guide; close: () => void }) {
  const [step, setStep] = useState(0);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  const ref = useDialogKeys<HTMLElement>(close);
  const pages = lessons[guide];
  const page = pages[step];
  const scene = page.scenes[index];
  const locked = guide !== 'survive' && !!S.cfg.stage && !stageUnlocked(S.cfg.stage);
  const change = (next: number) => { setStep(next); setIndex(0); setError(''); };
  const practice = () => {
    if (guide === 'survive') startDefenseTutorial();
    else if (!startTutorial()) { setError(S.error || '스테이지를 열지 못했습니다.'); return; }
    close();
  };
  const title = guide === 'survive' ? '살아남기 튜토리얼' : `${FAMILY_NAME[guide]} 튜토리얼`;
  return <div className="scrim guide-scrim" onClick={close}>
    <section className="sheet sheet-center mode-guide" role="dialog" aria-label={title} aria-modal="true" tabIndex={-1} ref={ref} onClick={e => e.stopPropagation()}>
      <header className="sheet-head"><h2>{title}</h2><button className="icon-btn" onClick={close} aria-label="닫기" data-back="close"><Icon name="close" /></button></header>
      <div className="mode-guide-body" key={step}>
        <div className="mode-guide-heading"><Icon name={page.icon} size={23} /><span>{step + 1} / {pages.length}</span></div>
        <h3>{page.title}</h3><p>{page.body}</p>
        <div className="guide-example">
          <div className="guide-example-head"><b>화면 예시</b>
            <div className="guide-scenes" role="group" aria-label="예시 선택">{page.scenes.map((s, i) =>
              <button key={s.tab} aria-pressed={index === i} onClick={() => setIndex(i)}>{s.tab}</button>)}</div>
          </div>
          <div aria-live="polite">
            <dl className="guide-meters">{scene.readings.map(([label, value, fill]) => <div key={label}>
              <dt>{label}</dt><dd>{value}</dd>
              {fill !== undefined && <span className="guide-meter" aria-hidden="true"><i style={{ width: fill + '%' }} /></span>}
            </div>)}</dl>
            <p>{scene.note}</p>
          </div>
        </div>
      </div>
      {error && <p className="guide-error" role="alert">{error}</p>}
      <footer className="guide-actions">
        {step > 0 && <button className="btn quiet" onClick={() => change(step - 1)}>이전</button>}
        {step < pages.length - 1 ? <button className="btn primary" onClick={() => change(step + 1)}>다음 <Icon name="chevron" size={16} /></button>
          : <button className="btn primary" disabled={locked} onClick={practice}><Icon name="play" size={15} />
            {guide === 'survive' ? '1장 첫 레벨 따라하기' : locked ? '앞 스테이지 클리어 후 따라하기' : '선택한 스테이지 따라하기'}</button>}
      </footer>
    </section>
  </div>;
}

export function ModeGuideButton({ mode, family = 'bio' }: { mode: 'destroy' | 'survive'; family?: Family }) {
  const [open, setOpen] = useState(false);
  const guide = mode === 'survive' ? mode : family;
  return <>
    <button className="mode-guide-button" onClick={() => setOpen(true)} aria-label={mode === 'survive' ? '살아남기 튜토리얼' : `${FAMILY_NAME[family]} 튜토리얼`}>
      <Icon name="help" size={17} /><span>튜토리얼</span>
    </button>
    {open && createPortal(<GuideSheet key={guide} guide={guide} close={() => setOpen(false)} />, document.body)}
  </>;
}
