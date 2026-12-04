import { useLayoutEffect, useRef } from 'react';
import { COMBAT_UPGRADES } from '@lr/defense';
import type { CombatUpgradeId } from '@lr/defense';
import { Icon } from '../components/Icons';
import { ItemArt } from '../components/ItemArt';

const EMBLEM = {
  firepower: 'commandCar', checkpoint: 'gate', radar: 'thermalCam', relief: 'generator',
  supplies: 'rations', procurement: 'board', coordination: 'walkie',
  repair: 'tent', insulation: 'netSwitch', interceptor: 'drone', heavy: 'satPhone',
} satisfies Record<Exclude<CombatUpgradeId, 'recharge'>, string>;

function FieldEmblem({ id, size }: { id: CombatUpgradeId; size: number }) {
  if (id === 'recharge') return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <g stroke="#101826" strokeWidth="2.5" strokeLinejoin="round">
        <path fill="#4787b6" d="m7 16 25-9 25 9-2 17c-2 11-11 19-23 25C20 52 11 44 9 33Z"/>
        <path fill="#293e56" d="m14 21 18-7 18 7-2 12c-1 7-8 14-16 19-9-5-15-12-17-19Z"/>
        <path fill="#f6c445" d="m35 18-14 18h9l-2 12 16-21h-11Z"/>
      </g>
    </svg>
  );
  return <ItemArt id={EMBLEM[id]} size={size} />;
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

export function FieldPick({ level, offer, practice, onPick }: {
  level: number; offer: CombatUpgradeId[]; practice: boolean; onPick: (id: CombatUpgradeId) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return (
    <dialog ref={dialog} className="def-field-pick" aria-labelledby="def-field-title"
      onCancel={(event) => event.preventDefault()}>
      <div className="def-field-heading">
        <h2 ref={heading} id="def-field-title" tabIndex={-1}><Icon name="upgrade" size={23} /><span>전투 레벨</span> {level}</h2>
        <span className="def-field-paused"><Icon name="pause" size={12} />전투 일시 정지</span>
      </div>
      <p>{practice && level === 2
        ? '위협을 막아 전투 레벨이 올랐어요. 카드 한 장을 고르면 효과가 적용되고 전투가 이어져요.'
        : '하나를 골라 이번 전투를 강화하세요.'}</p>
      <div className="def-field-grid">
        {offer.map((id) => {
          const card = COMBAT_UPGRADES[id];
          return (
            <button key={id} className="def-field-choice" data-field={card.facility ?? id} data-sfx="none" onClick={() => onPick(id)}>
              <span className="def-field-emblem"><FieldEmblem id={id} size={40} />
                {id === 'procurement' && <span className="def-field-cost"><Icon name="coin" size={13} /></span>}
              </span>
              <b>{card.name}</b><span className="def-field-detail">{card.detail}</span>
            </button>
          );
        })}
      </div>
    </dialog>
  );
}

export function FieldPicks({ picked }: { picked: CombatUpgradeId[] }) {
  if (!picked.length) return null;
  return (
    <>
      <h3 className="sheet-sub">이번 전투에서 고른 강화</h3>
      <ul className="def-list">
        {picked.map((id, i) => (
          <li key={i}><FieldEmblem id={id} size={23} />
            <span><b>{COMBAT_UPGRADES[id].name}</b><small>{COMBAT_UPGRADES[id].detail}</small></span>
          </li>
        ))}
      </ul>
    </>
  );
}
