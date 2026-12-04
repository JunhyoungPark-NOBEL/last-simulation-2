import { useLayoutEffect, useRef, useState } from 'react';
import { FACILITY_MODELS, combatCard, combatModel, mobileSupportEvery, modelCardChange } from '@lr/defense';
import type { CombatUpgradeId, DefWorld, FacilityModels } from '@lr/defense';
import { ItemArt } from '../components/ItemArt';
import { itemRole, RoleStamp } from '../components/ItemRole';

// Short card faces and the confirmation share one description of the change.
export const FIELD_EFFECT = {
  firepower: ['대응팀 공격 피해', '+10%'], checkpoint: ['검문소 차단 시간', '+20%'],
  radar: ['감시소 탐지 반경', '+18%'], relief: ['복구 센터 수입', '+25%'],
  supplies: ['즉시 전투 예산', '+35'], procurement: ['건설·강화 비용', '−7%'],
  recharge: ['방어막 충전 속도', '+30%'], coordination: ['수호자 기술 대기', '−15%'],
  repair: ['신뢰 · 최대 신뢰', '+6'], insulation: ['시설 마비 시간', '−30%'],
  interceptor: ['분열형·소형 봇·드론 대상 피해', '+18%'], heavy: ['대형 위협 대상 피해', '+18%'],
} satisfies Record<CombatUpgradeId, [string, string]>;

export function fieldEffect(w: DefWorld, id: CombatUpgradeId, index?: number): [string, string] {
  const model = combatModel(id, w.cfg.bonus.models);
  if (!model) return FIELD_EFFECT[id];
  const {stat, gain} = FACILITY_MODELS[model];
  const change = modelCardChange(w, id, index);
  if (!change) return [stat, gain];
  return [change.level ? `Lv.${change.level} · ${stat}` : stat, `${change.before}% → ${change.after}%`];
}

// A short description of what will change on the road with this particular pick.
export function fieldTactic(w: DefWorld, id: CombatUpgradeId, index = w.combat.picked.length): string | null {
  const previous = w.combat.picked.slice(0, index).filter(card => card === id).length;
  if (id === 'checkpoint') return '차단선 전진';
  if (combatModel(id, w.cfg.bonus.models) === 'firstAid' && previous < 2) {
    return `${mobileSupportEvery(previous + 1)}발마다 지원 사격`;
  }
  return null;
}

const EMBLEM = {
  firepower: 'commandCar', checkpoint: 'gate', radar: 'thermalCam', relief: 'generator',
  supplies: 'rations', procurement: 'board', coordination: 'walkie',
  repair: 'tent', insulation: 'netSwitch', interceptor: 'drone', heavy: 'satPhone',
} satisfies Record<Exclude<CombatUpgradeId, 'recharge'>, string>;

function FieldEmblem({ id, size, models }: { id: CombatUpgradeId; size: number; models?: FacilityModels }) {
  if (id === 'recharge') return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <g stroke="#101826" strokeWidth="2.5" strokeLinejoin="round">
        <path fill="#4787b6" d="m7 16 25-9 25 9-2 17c-2 11-11 19-23 25C20 52 11 44 9 33Z"/>
        <path fill="#293e56" d="m14 21 18-7 18 7-2 12c-1 7-8 14-16 19-9-5-15-12-17-19Z"/>
        <path fill="#f6c445" d="m35 18-14 18h9l-2 12 16-21h-11Z"/>
      </g>
    </svg>
  );
  // These are scenes and upgrade emblems. A ration illustrated on a budget
  // card is a prop; an inventory stamp there would imply it equips rations.
  return <ItemArt id={combatModel(id, models) ?? EMBLEM[id]} size={size} showRole={false} />;
}

const SETTING = {
  firepower: 'road', checkpoint: 'road', interceptor: 'road',
  radar: 'relay', coordination: 'relay', heavy: 'relay', insulation: 'relay',
  procurement: 'depot', supplies: 'depot', relief: 'depot',
  recharge: 'city', repair: 'city',
} as const;

function FieldIllustration({ id, models }: { id: CombatUpgradeId; models?: FacilityModels }) {
  const scene = SETTING[id];
  const role = itemRole(combatModel(id, models));
  return <svg className="def-field-art" viewBox="0 0 172 98" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="172" height="98" fill="var(--sky)" />
    {scene === 'road' && <g><circle cx="140" cy="24" r="16" fill="#ffe2a6"/>
      <path d="M9 24h21l7-3h15M101 13h16" fill="none" stroke="#ffdfae" strokeWidth="2" opacity=".8"/></g>}
    {scene === 'city' && <path d="M12 21h22l8-4h16m63 12h30" fill="none" stroke="#e8e8c9" strokeWidth="3" opacity=".7"/>}
    {scene === 'relay' && <g fill="#edf4e3"><circle cx="146" cy="15" r="5"/><circle cx="132" cy="25" r="1.2"/><circle cx="45" cy="12" r="1"/></g>}
    <path d="M0 58 14 47l10 4 24-17 19 12 20-9 26 14 26-15 33 15v47H0Z" fill="var(--ridge)" />
    {scene === 'road' && <>
      <path d="m0 68 44-10 34 1 27-6 67 1v44H0Z" fill="var(--ground)" />
      <path d="M0 95 128 54h15L46 98H0Z" fill="#74848a"/><path d="m9 96 114-38" fill="none" stroke="#e9d9a3" strokeWidth="1.3" strokeDasharray="9 4"/>
      <path d="M136 58V28m-8 6 16-3m8 25V39m-5 3 10-2m-21-7q8 10 16 8" fill="none" stroke="#354959" strokeWidth="1.5"/>
    </>}
    {scene === 'relay' && <>
      <path d="M0 71 39 59l24 8 47-11 26 9 36-10v43H0Z" fill="var(--ground)" />
      <g fill="none" stroke="#375261" strokeWidth="1.6"><path d="m19 70 7-41 8 40m-13-9 10-10-8-7 6-5m-12 4 20-2m-11-9v-9"/><path d="M19 25q-5 6 0 12m15-14q6 7 1 14" stroke="#e1f0d4"/></g>
      <path d="m133 65 10-25 11 27m-15-12 10 3m-6-18v-7" fill="none" stroke="var(--ridge)" strokeWidth="2"/>
    </>}
    {scene === 'depot' && <>
      <path d="M0 61h172v37H0z" fill="var(--ground)" />
      <path d="M0 61V39l34-12 27 12v23z" fill="#526878"/><path d="m0 40 34-12 29 12" fill="none" stroke="#c1bba4" strokeWidth="3"/>
      <path d="M9 61V47h22v14m5 0V45h15v16" fill="#273f50"/><path d="M128 47h32v15h-32z" fill="#89775a"/><path d="m130 49 27 11m-27 0 27-11" stroke="#c4ac7f" fill="none"/>
      <path d="m0 82 172-13m-90 29 32-37" stroke="#c5b99b" strokeOpacity=".36" fill="none"/>
    </>}
    {scene === 'city' && <>
      <path d="M0 62V48h9v-8h8v19h7V32h12v25h10v-9h12v14h37v-5h16V44h9v13h9V39h12v-8h7v23h9V44h15v54H0Z" fill="var(--ground)" />
      <path d="M30 38v8m107-1v8m7-18v8m-29 5v5M13 44v6" stroke="#ffdf91" strokeWidth="2" opacity=".85" />
    </>}
    {id === 'recharge' ? <g>
      <ellipse cx="86" cy="76" rx="65" ry="9" fill="#223e51"/>
      <path d="M20 74a66 59 0 0 1 132 0q-66 16-132 0Z" fill="#79cbd4" fillOpacity=".32" stroke="#e0faf0" strokeWidth="2.6"/>
      <path d="M42 41q12-16 29-20m30 0q18 4 30 20M20 74q65 13 132 0" fill="none" stroke="#8eede5" strokeWidth="2"/>
      <path d="M55 73V53h10v-9h11v30h6V38h14v35h5V51h12v21h7v-9h8v11" fill="#426474" stroke="#324c59" strokeWidth="1.6"/>
      <path d="M88 43v17m-18-9v9m37-5v9" stroke="#f5d277" strokeWidth="2.5"/>
      <g transform="translate(111 53)"><FieldEmblem id="relief" size={41}/></g>
    </g> : id === 'procurement' ? <g stroke="#303039" strokeWidth="2" strokeLinejoin="round">
      <path d="m32 59 31-10 32 8-31 12Z" fill="#edbf76"/><path d="m32 59 32 10v18l-32-11Z" fill="#ad7546"/><path d="m64 69 31-12v18L64 87Z" fill="#875735"/>
      <path d="m48 54 31 10v7l-6 2v-7l-31-10Z" fill="#f9d386" stroke="none"/>
      <path d="m87 20 38 4-5 47-38-4Z" fill="#714f38"/><path d="m90 24 31 3-4 39-30-2Z" fill="#f9e9c7"/>
      <path d="m100 21 12 1-1 6-12-1Z" fill="#7b9694"/><path d="m94 37 17 2m-18 6 17 1" stroke="#83918b"/>
      <path d="m94 55 4 4 10-9" fill="none" stroke="#26705c" strokeWidth="3"/>
    </g> : id === 'radar' || id === 'checkpoint' || combatModel(id, models) === 'firstAid' ? <g>
      {/* The road runs from the incoming group on the right to the defended site on the left. */}
      <path d="M2 87 170 53" fill="none" stroke="#303b42" strokeWidth="16"/>
      <path d="M2 87 170 53" fill="none" stroke="#a6a499" strokeWidth="1.4" strokeDasharray="6 5"/>
      {id === 'radar' && <path d="M56 40 134 43Q139 64 123 80Z" fill="#72e0d3" fillOpacity=".24" stroke="#93f1df" strokeWidth="1.5"/>}
      <g transform="translate(11,1)"><FieldEmblem id={id} size={80} models={models}/></g>
      <g fill="#f9ae6b" stroke="#3b342f" strokeWidth="2">
        <path d="m111 66 7-6 7 3-1 7-8 2Z"/><path d="m135 62 6-6 7 3-1 6-7 2Z"/>
      </g>
      {id === 'firepower' ? <g fill="none" strokeLinecap="round">
        <path d="m73 43 39 21m-37-23 59 17" stroke="#5c432d" strokeWidth="4"/>
        <path d="m73 43 39 21" stroke="#ffebad" strokeWidth="2.2"/>
        <path d="m75 41 59 17m-59-14 58 17" stroke="#ffd77b" strokeWidth="1.6" strokeDasharray="7 4"/>
      </g> : id === 'radar' ? <path d="M108 64v-6h6m13 4v-6h-6m-12 13v6h6m13-8v5h-6" fill="none" stroke="#abffe9" strokeWidth="2.4"/> :
        <g fill="none" strokeLinecap="round">
          <path d="m94 61 5 17" stroke="#272f39" strokeWidth="7"/><path d="m94 61 5 17" stroke="#ffdb87" strokeWidth="4" strokeDasharray="4 3"/>
          <path d="m74 73 9-2m-4-3 4 3-2 5" stroke="#faf0cd" strokeWidth="2"/>
        </g>}
    </g> : <g transform={scene === 'road' ? 'translate(42,5)' : 'translate(43,0)'}><FieldEmblem id={id} size={90} models={models}/></g>}
    {role && <RoleStamp role={role} transform="translate(148 69)"/>}
  </svg>;
}

export function FieldXP({ level, xp, next }: { level: number; xp: number; next: number }) {
  const progress = Math.min(next, xp);
  return (
    <div className="def-field-xp" role="progressbar" aria-label="전투 경험치" aria-valuemin={0}
      aria-valuenow={next ? progress : 1} aria-valuemax={next || 1}>
      <span>전투 레벨</span><b>{level}</b>
      <span className="def-field-meter"><i style={{ width: `${next ? progress * 100 / next : 100}%` }} /></span>
      <small>{next ? `${progress} / ${next} XP` : 'MAX'}</small>
    </div>
  );
}

export function FieldPick({ level, offer, practice, onPick, world }: {
  level: number; offer: CombatUpgradeId[]; practice: boolean; onPick: (id: CombatUpgradeId) => void; world: DefWorld;
}) {
  const models = world.cfg.bonus.models;
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<CombatUpgradeId | null>(null);
  const locked = useRef(false);
  const timer = useRef<number>();
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.focus({ preventScroll: true });
    return () => { window.clearTimeout(timer.current); el.close(); };
  }, []);
  function select(id: CombatUpgradeId) {
    if (locked.current) return;
    locked.current = true;
    setSelected(id);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) onPick(id);
    else timer.current = window.setTimeout(() => onPick(id), 160);
  }
  return (
    <dialog ref={dialog} className="def-field-pick" tabIndex={-1} aria-labelledby="def-field-title" aria-describedby="def-field-help"
      onCancel={(event) => event.preventDefault()}>
      <h2 id="def-field-title" className="def-field-sr"><span>전투 레벨</span> {level} · <span>전투 일시 정지</span></h2>
      <p id="def-field-help" className={practice && level === 2 ? 'def-field-practice' : 'def-field-sr'}>{practice && level === 2
        ? '위협을 막아 전투 레벨이 올랐어요. 카드 한 장을 고르면 효과가 적용되고 전투가 이어져요.'
        : '하나를 골라 이번 전투를 강화하세요.'}</p>
      <div className="def-field-grid" data-selecting={selected ? 'true' : undefined}>
        {offer.map((id) => {
          const card = combatCard(id, models);
          const [effect, amount] = fieldEffect(world, id);
          const tactic = fieldTactic(world, id);
          return (
            <button key={id} className="def-field-choice" data-field={card.facility ?? id} data-sky={SETTING[id]}
              data-selected={selected === id || undefined} data-sfx="none" aria-description={card.detail} onClick={() => select(id)}>
              <FieldIllustration id={id} models={models} />
              <span className="def-field-copy"><b>{card.name}</b>
                <span className="def-field-detail">{tactic && <><span>{tactic}</span> · </>}<span>{effect}</span></span><strong>{amount}</strong>
              </span>
            </button>
          );
        })}
      </div>
    </dialog>
  );
}

export function FieldPicks({ world, heading = true }: { world: DefWorld; heading?: boolean }) {
  const picked = world.combat.picked, models = world.cfg.bonus.models;
  if (!picked.length) return null;
  return (
    <>
      {heading && <h3 className="sheet-sub">이번 전투에서 고른 강화</h3>}
      <ul className="def-list">
        {picked.map((id, i) => {
          const card = combatCard(id, models);
          const [effect, amount] = fieldEffect(world, id, i);
          const tactic = fieldTactic(world, id, i);
          return <li key={i}><FieldEmblem id={id} size={23} models={models} />
            <span><b>{card.name}</b><small>{tactic && <><span>{tactic}</span> · </>}<span>{effect}</span> <strong>{amount}</strong></small></span>
          </li>;
        })}
      </ul>
    </>
  );
}
