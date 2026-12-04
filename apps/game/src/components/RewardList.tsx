import { useState } from 'react';
import { CURRENCY, gradeName, num } from '@lr/meta';
import type { RewardLine } from '@lr/meta';
import { Glyph } from './Glyphs';
import { Icon } from './Icons';
import { CurrencyIcon } from './ShopGoodsArt';

/**
 * 보상 목록 (결과 화면 · 레벨의 보상 미리 보기).
 * 까닭이 하나면 한 줄로 적는다:  판 보상   연구비 150
 * 까닭이 여럿이면 같은 재화를 더한 한 줄만 보이고, 까닭마다 나눈 줄은 「자세히」로 편다.
 * 재화는 이름과 수를 함께, 장비·인물·조각은 등급 이름과 등급 색으로 적는다.
 * inline 이면 까닭 없이 한 줄로 (좁은 자리의 미리 보기). 까닭을 적지 않으니 같은 재화는 더해서 적는다
 * (수집 보상 둘이 모두 훈장이면 '훈장 50 훈장 50' 이 아니라 '훈장 100').
 */
export function RewardList({ lines, title, inline, onSpendMedals }: {
  lines: RewardLine[] | null | undefined; title?: string; inline?: boolean; onSpendMedals?: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (!lines || lines.length === 0) return null;
  if (inline)
    return (
      <span className="rwd-items" aria-label={title}>
        {sumLines(lines).map((l, i) => (
          <RewardChip key={i} l={l} />
        ))}
      </span>
    );
  const groups: Array<{ reason: string; items: RewardLine[] }> = [];
  for (const l of lines) {
    const g = groups.find((x) => x.reason === l.reason);
    if (g) g.items.push(l);
    else groups.push({ reason: l.reason, items: [l] });
  }
  const medalLink = onSpendMedals && lines.some(l => l.kind === 'currency' && l.id === 'medals') && (
    <button className="rwd-medal-link" onClick={onSpendMedals}>훈장으로 여는 보급 상자 보기 <Icon name="next" size={14}/></button>
  );
  const rows = (
    <ul className="rwd-list">
      {groups.map((g) => (
        <li key={g.reason} className="rwd-row">
          <span className="rwd-why">{g.reason}</span>
          <span className="rwd-items">
            {g.items.map((l, i) => (
              <RewardChip key={i} l={l} />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
  if (groups.length === 1)
    return (
      <section className="rwd" aria-label={title ?? '보상'}>
        {title && <h3 className="rwd-title">{title}</h3>}
        {rows}
        {medalLink}
      </section>
    );
  return (
    <section className="rwd" aria-label={title ?? '보상'}>
      <div className="rwd-head">
        {title && <h3 className="rwd-title">{title}</h3>}
        <button className="rwd-more" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? '접기' : '자세히'}
          <span className={`rwd-caret${open ? ' on' : ''}`} aria-hidden="true">
            <Icon name="chevron" size={13} />
          </span>
        </button>
      </div>
      {open ? (
        rows
      ) : (
        <span className="rwd-items">
          {sumLines(lines).map((l, i) => (
            <RewardChip key={i} l={l} />
          ))}
        </span>
      )}
      {medalLink}
    </section>
  );
}

/** 같은 재화는 한 줄로 더한다 (처음 나온 자리를 지킨다). 장비·인물·조각은 그대로 둔다 */
function sumLines(lines: RewardLine[]): RewardLine[] {
  const out: RewardLine[] = [];
  for (const l of lines) {
    const same = l.kind === 'currency' ? out.find((x) => x.kind === 'currency' && x.id === l.id) : undefined;
    if (same) same.amount += l.amount;
    else out.push(l.kind === 'currency' ? { ...l } : l);
  }
  return out;
}

type Converted = NonNullable<RewardLine['converted']>;

/** 중복이라 바뀐 것 (인물 조각, 별이 다 찼으면 연구 노트 · 연구비) */
function ConvChip({ c, grade }: { c: Converted; grade?: number }) {
  const shard = c.currency === 'shard';
  return (
    <span className={`rwd-chip${shard ? ` gr-${grade ?? 0} graded` : ` c-${c.currency}`}`}>
      <Glyph name={shard ? 'shard' : (CURRENCY[c.currency]?.icon ?? 'box')} size={15} />
      <span>
        {c.name} {num(c.amount)}
      </span>
    </span>
  );
}

/** 보상 하나: 그림 + 이름 + 수 */
export function RewardChip({ l }: { l: RewardLine }) {
  if (l.kind === 'experience') return (
    <span className="rwd-chip rwd-xp" aria-label={l.name}>
      <Icon name="star" size={15} /><b>+{num(l.amount)} XP</b>
      {l.levelUp && <span className="rwd-level"><span>레벨 상승</span> <b>Lv.{l.levelUp.from} → {l.levelUp.to}</b></span>}
    </span>
  );
  const conv = l.converted ?? null;
  // 이미 있는 인물 카드는 실제로 받은 것(조각 등)만 적는다
  if (conv && l.kind === 'item') return <ConvChip c={conv} grade={l.grade} />;
  // 등급 이름은 이름 앞에 한 번만 ('희귀 장비 (무작위)' 처럼 이름에 이미 있으면 붙이지 않는다)
  const g = l.grade !== undefined ? gradeName(l.grade) : '';
  const main =
    l.kind === 'currency' || l.grade === undefined ? (
      <span className={`rwd-chip c-${l.id}`}>
        <CurrencyIcon id={l.id} glyph={l.icon} size={15} />
        <span>
          {l.name} {num(l.amount)}
        </span>
      </span>
    ) : (
      <span className={`rwd-chip gr-${l.grade} graded`}>
        <Glyph name={l.icon} size={15} />
        <span>
          {l.kind === 'item' && g && !l.name.startsWith(g) && <small className="rwd-g">{g} </small>}
          {l.name}
          {l.kind === 'item' ? (l.amount > 1 ? ` ${num(l.amount)}개` : '') : ` ${num(l.amount)}`}
        </span>
      </span>
    );
  // 조각이 넘친 몫은 바뀐 재화를 하나 더 적는다
  return conv ? (
    <>
      {main}
      <ConvChip c={conv} grade={l.grade} />
    </>
  ) : (
    main
  );
}
