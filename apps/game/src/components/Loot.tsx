import type { ReactNode } from 'react';
import { withJosa } from '@lr/content';
import { Glyph } from './Glyphs';

/**
 * 보급·강화 화면의 작은 부품들.
 * 등급은 0(일반)…5(신화) 의 번호로 받고, 색은 meta.css 의 .gr-N 이 정한다 (밝은·어두운 화면 색 따로).
 * 색만으로 등급을 알리지 않는다: 등급 이름이 늘 글자로 함께 간다.
 */

const fmt = (n: number): string => Math.round(n).toLocaleString('ko-KR');

/** 문장은 그대로 두고, 그 안의 낱말 몇 개만 굵게 한다 (처음 나온 곳 하나씩) */
export function Emph({ text, marks }: { text: string; marks: Array<{ word: string; cls?: string }> }) {
  const out: ReactNode[] = [];
  let rest = text;
  const left = marks.filter((m) => m.word);
  let k = 0;
  while (rest) {
    let at = -1;
    let hit: { word: string; cls?: string } | null = null;
    for (const m of left) {
      const i = rest.indexOf(m.word);
      if (i >= 0 && (at < 0 || i < at)) {
        at = i;
        hit = m;
      }
    }
    if (!hit) {
      out.push(rest);
      break;
    }
    if (at > 0) out.push(rest.slice(0, at));
    out.push(
      <b key={k++} className={hit.cls}>
        {hit.word}
      </b>,
    );
    left.splice(left.indexOf(hit), 1);
    rest = rest.slice(at + hit.word.length);
  }
  return <>{out}</>;
}

/** 등급 이름 한 줄 (점 + 이름) */
export function GradeChip({ grade, name }: { grade: number; name: string }) {
  return <span className={`gchip gr-${grade}`}>{name}</span>;
}

/**
 * 보급 카드: 처음엔 뒷면(등급 색 테두리만 보임) → 누르거나 차례가 되면 뒤집힌다.
 * 뒷면에서 등급 색을 먼저 보여 주고, 앞면에서 무엇인지 알려 준다.
 */
export function LootCard({
  grade,
  open,
  onOpen,
  delay = 0,
  label,
  children,
}: {
  grade: number;
  open: boolean;
  onOpen?: () => void;
  delay?: number;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`loot gr-${grade}${open ? ' is-open' : ''}${grade >= 3 ? ' is-high' : ''}`}
      style={{ ['--d' as string]: `${delay}ms` }}
      onClick={onOpen}
      aria-label={open ? label : '뒤집기'}
      data-sfx="none"
    >
      <span className="loot-in">
        <span className="loot-back">
          <span className="loot-mark" />
        </span>
        <span className="loot-face">{children}</span>
      </span>
    </button>
  );
}

/**
 * 카드 앞면 내용 (보급 결과 · 보상 목록 공통).
 * note 는 작은 카드(휴대폰의 10장)에서 위 칸의 tag 대신 이름 아래에 보이는 짧은 말 ('조각 +10')
 */
export function LootFace({
  glyph,
  name,
  gradeName,
  kind,
  tag,
  tagTone,
  note,
  amount,
}: {
  glyph: string;
  name: string;
  gradeName: string;
  kind?: string;
  tag?: string;
  tagTone?: 'new' | 'dup';
  note?: string;
  amount?: number;
}) {
  return (
    <>
      <span className="lf-top">
        <span className="lf-grade">{gradeName}</span>
        {tag && <span className={`lf-tag ${tagTone ?? ''}`}>{tag}</span>}
      </span>
      <span className="lf-glyph">
        <Glyph name={glyph} size={30} />
      </span>
      <b className="lf-name">{name}</b>
      {amount !== undefined && amount > 1 && <span className="lf-amt">×{fmt(amount)}</span>}
      {note && <small className="lf-note">{note}</small>}
      {kind && <small className="lf-kind">{kind}</small>}
    </>
  );
}

/**
 * 보관함 한 칸. 아직 없는 인물(shards)은 흐리게, 아래에 조각 막대.
 * 작은 표시: badge(합성 · ▲ · 별) · dot(살펴볼 것) · locked(잠금) · eqLabel(장착 · 출전 · 지도자)
 */
export function ItemTile({
  grade,
  glyph,
  level,
  stars,
  equipped,
  eqLabel = '장착',
  locked,
  shards,
  selected,
  dim,
  badge,
  dot,
  label,
  onClick,
}: {
  grade: number;
  glyph: string;
  level?: number;
  stars?: number;
  equipped?: boolean;
  eqLabel?: string;
  locked?: boolean;
  shards?: { have: number; need: number } | null;
  selected?: boolean;
  dim?: boolean;
  badge?: string;
  dot?: boolean;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={`tile gr-${grade}${selected ? ' sel' : ''}${dim ? ' dim' : ''}${equipped ? ' eq' : ''}`}
      onClick={onClick}
      aria-label={label}
      aria-pressed={selected}
    >
      <span className="tile-glyph">
        <Glyph name={glyph} size={28} />
      </span>
      {stars !== undefined && stars > 0 && (
        <span className="tile-stars" aria-hidden="true">
          {Array.from({ length: Math.min(stars, 5) }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      )}
      {level !== undefined && level > 0 && <span className="tile-lv">Lv.{level}</span>}
      {shards && (
        <span className="tile-shards" aria-hidden="true">
          <i style={{ width: `${Math.min(1, shards.need > 0 ? shards.have / shards.need : 0) * 100}%` }} />
        </span>
      )}
      {equipped && <span className="tile-eq">{eqLabel}</span>}
      {locked && (
        <span className="tile-lock" aria-hidden="true">
          <Glyph name="lock" size={12} stroke={2.2} />
        </span>
      )}
      {badge ? <span className="tile-badge">{badge}</span> : dot ? <span className="tile-dot" aria-hidden="true" /> : null}
    </button>
  );
}

/** 천장 진행. 문장(text)은 성장 체계가 준 것을 그대로 쓴다 ('영웅 이상 확정까지 7회') — 칸이 적으면 눈금, 많으면 한 줄 */
export function PityBar({
  grade,
  gradeName,
  count,
  every,
  left,
  text,
}: {
  grade: number;
  gradeName: string;
  count: number;
  every: number;
  left: number;
  text: string;
}) {
  const k = every > 0 ? Math.min(1, count / every) : 0;
  return (
    <div className={`pity gr-${grade}`}>
      <span className="pity-text">
        <Emph
          text={text}
          marks={[
            { word: `${gradeName} 이상` },
            { word: `${left}회`, cls: 'pity-n' },
            { word: '다음 보급', cls: 'pity-n' },
          ]}
        />
      </span>
      {every <= 20 ? (
        <span className="pity-ticks" aria-hidden="true">
          {Array.from({ length: every }, (_, i) => (
            <i key={i} className={i < count ? 'on' : ''} />
          ))}
        </span>
      ) : (
        <span className="pity-track" aria-hidden="true">
          <i style={{ width: `${k * 100}%` }} />
        </span>
      )}
    </div>
  );
}

/** 막대 한 줄: 문장 + 채움 (마일리지 · 조각) */
export function FillBar({ text, have, need, tone }: { text: ReactNode; have: number; need: number; tone?: 'ready' }) {
  const k = need > 0 ? Math.min(1, have / need) : 0;
  return (
    <div className={`fillbar${tone ? ` ${tone}` : ''}`}>
      <span className="fillbar-text">{text}</span>
      <span className="fillbar-track" aria-hidden="true">
        <i style={{ width: `${k * 100}%` }} />
      </span>
    </div>
  );
}

/** 능력치 한 줄: 지금 값 → 다음 값 */
export function StatDiff({ label, from, to, unit = '' }: { label: string; from: string | number; to?: string | number; unit?: string }) {
  const show = (v: string | number): string => (typeof v === 'number' ? fmt(v) : v);
  return (
    <div className={`sdiff${to !== undefined && to !== from ? ' up' : ''}`}>
      <span className="sdiff-l">{label}</span>
      <b className="sdiff-a">
        {show(from)}
        {unit}
      </b>
      {to !== undefined && to !== from && (
        <>
          <span className="sdiff-arrow" aria-label="에서">
            →
          </span>
          <b className="sdiff-b">
            {show(to)}
            {unit}
          </b>
        </>
      )}
    </div>
  );
}

/** 비용 한 줄: 아이콘 · 필요/보유 · 이름. 모자라면 빨갛게 */
export function CostLine({ glyph, name, need, have }: { glyph: string; name: string; need: number; have: number }) {
  const short = have < need;
  return (
    <span className={`cost${short ? ' short' : ''}`} title={short ? `${withJosa(name, '이/가')} ${fmt(need - have)} 모자랍니다` : undefined}>
      <Glyph name={glyph} size={16} />
      <b>{fmt(need)}</b>
      <small>
        / {fmt(have)} {name}
      </small>
    </span>
  );
}

/** 레벨 막대: 다섯 칸마다 마디 */
export function LevelBar({ level, max }: { level: number; max: number }) {
  const k = max > 0 ? Math.min(1, level / max) : 0;
  return (
    <div className="lvbar">
      <span className="lvbar-n">
        Lv. <b>{level}</b>
        <small> / {max}</small>
      </span>
      <span className="lvbar-track" aria-hidden="true">
        <i style={{ width: `${k * 100}%` }} />
      </span>
    </div>
  );
}

/** 지갑 칸: 아이콘 + 숫자 + 이름 (숫자만 두지 않는다). id 로 같은 그림의 재화를 색으로 가른다 (특별 보급권) */
export function Purse({ id, glyph, name, amount, hint }: { id?: string; glyph: string; name: string; amount: number; hint?: string }) {
  return (
    <span className={`purse${id ? ` c-${id}` : ''}`} title={hint ?? name}>
      <Glyph name={glyph} size={16} />
      <b>{fmt(amount)}</b>
      <small>{name}</small>
    </span>
  );
}
