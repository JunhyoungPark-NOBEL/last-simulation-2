import type { ReactNode } from 'react';
import { withJosa } from '@lr/content';
import { Glyph } from './Glyphs';
import { Art } from './ItemArt';
import { itemRole, roleName } from './ItemRole';
import { CurrencyIcon } from './ShopGoodsArt';
import { t } from '../i18n/locale';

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

const CORNERS = ['tl', 'tr', 'bl', 'br'] as const;

/**
 * 등급 장식 (기획서/12_디자인_아트.md 3장): 색을 못 봐도 모양으로 등급이 갈린다.
 * 고급 = 아래 점 · 희귀 = 귀퉁이 꺾쇠 · 영웅 = 꺾쇠 + 보석 · 전설 = 겹 꺾쇠 + 위 장식 + 광택 · 신화 = 거기에 아래 장식 · 도는 테 · 불티.
 * 움직임(광택 · 테 · 불티)은 CSS 가 맡고, 움직임 줄이기에서는 멈춘다
 */
export function GradeFrame({ grade }: { grade: number }) {
  if (grade <= 0) return null;
  return (
    <span className="gfx" aria-hidden="true">
      {grade === 1 && <i className="gfx-dot" />}
      {grade >= 2 &&
        CORNERS.map((c) => (
          <svg key={c} className={`gfx-c ${c}`} viewBox="0 0 16 16">
            {grade >= 4 ? (
              <>
                <path d="M1.5 14 V1.5 H14" fill="none" stroke="currentColor" strokeWidth={1.7} />
                <path d="M5 10.5 V5 H10.5" fill="none" stroke="currentColor" strokeWidth={1.1} opacity={0.75} />
                <path d="M1.9 -0.6 L4.6 1.9 L1.9 4.6 L-0.8 1.9 Z" fill="currentColor" />
              </>
            ) : grade === 3 ? (
              <>
                <path d="M1.5 11 V1.5 H11" fill="none" stroke="currentColor" strokeWidth={1.6} />
                <path d="M6 3.6 L8.4 6 L6 8.4 L3.6 6 Z" fill="currentColor" />
              </>
            ) : (
              <path d="M1.5 9.5 V1.5 H9.5" fill="none" stroke="currentColor" strokeWidth={1.5} />
            )}
          </svg>
        ))}
      {grade >= 4 && (
        <svg className="gfx-crest" viewBox="0 0 28 10">
          <path d="M2 9.5 L6.5 3.5 L10.5 6.5 L14 1 L17.5 6.5 L21.5 3.5 L26 9.5 Z" fill="currentColor" />
        </svg>
      )}
      {grade >= 5 && (
        <svg className="gfx-crest b" viewBox="0 0 28 10">
          <path d="M4 9.5 L9 4.5 L14 7.5 L19 4.5 L24 9.5 Z" fill="currentColor" />
        </svg>
      )}
      {grade >= 4 && <i className="gfx-sheen" />}
      {grade >= 5 && <i className="gfx-sparks" />}
    </span>
  );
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
  back = 'std',
  children,
}: {
  grade: number;
  open: boolean;
  onOpen?: () => void;
  delay?: number;
  label: string;
  /** 뒷면 무늬: 어느 상자에서 나왔는지 (std 장비 · sci 인재 · elite 특별 · lead 지도자) */
  back?: string;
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
      {grade >= 3 && <span className="loot-burst" aria-hidden="true" />}
      <span className="loot-in">
        <span className={`loot-back b-${back}`}>
          <span className="loot-mark" />
          <GradeFrame grade={grade} />
        </span>
        <span className="loot-face">
          {children}
          <GradeFrame grade={grade} />
        </span>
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
  art,
  compact,
  name,
  gradeName,
  kind,
  tag,
  tagTone,
  note,
  amount,
}: {
  glyph: string;
  /** 고유 그림의 id (장비 · 인물). 없으면 선 아이콘 */
  art?: string;
  compact?: boolean;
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
      <span className={`lf-glyph${art ? ' has-art' : ''}`}>
        <Art id={art} icon={glyph} size={art ? 58 : 30} compact={compact}/>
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
  art,
  level,
  stars,
  equipped,
  eqLabel = '장착',
  statusIcon,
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
  /** 고유 그림의 id (장비 · 인물). 없으면 선 아이콘 */
  art?: string;
  level?: number;
  stars?: number;
  equipped?: boolean;
  eqLabel?: string;
  statusIcon?: 'active' | 'waiting';
  locked?: boolean;
  shards?: { have: number; need: number } | null;
  selected?: boolean;
  dim?: boolean;
  badge?: string;
  dot?: boolean;
  label: string;
  onClick?: () => void;
}) {
  const role = itemRole(art);
  return (
    <button
      type="button"
      className={`tile gr-${grade}${selected ? ' sel' : ''}${dim ? ' dim' : ''}${equipped ? ' eq' : ''}`}
      onClick={onClick}
      aria-label={label}
      aria-description={role && t(roleName(role))}
      aria-pressed={selected}
    >
      <span className={`tile-glyph${art ? ' has-art' : ''}`}>
        <Art id={art} icon={glyph} size={art ? 46 : 28} />
      </span>
      <GradeFrame grade={grade} />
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
      {equipped && <span className="tile-eq" data-status={statusIcon} title={t(eqLabel)}>
        {statusIcon ? <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
          {statusIcon === 'waiting'
            ? <path d="M4 3h3v10H4Zm5 0h3v10H9Z" fill="currentColor"/>
            : <path d="m3 8 3.2 3.2L13 4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>}
        </svg> : eqLabel}
      </span>}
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
          text={t(text)}
          marks={[
            { word: t(`${gradeName} 이상`) },
            { word: t(gradeName) },
            { word: t(`${left}회`), cls: 'pity-n' },
            { word: t('다음 보급'), cls: 'pity-n' },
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

/** 강화에 필요한 수량 / 현재 보유량. */
export function CostLine({ id, glyph, name, need, have }: { id: string; glyph: string; name: string; need: number; have: number }) {
  const short = have < need;
  const label = `${name} ${fmt(need)} 필요 · ${fmt(have)} 보유`;
  return (
    <span className={`cost${short ? ' short' : ''}`} role="img" aria-label={label}
      title={short ? `${withJosa(name, '이/가')} ${fmt(need - have)} 모자랍니다` : label}>
      <CurrencyIcon id={id} glyph={glyph} size={16} />
      <b>{fmt(need)}</b><small>/ {fmt(have)}</small>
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

/** 상단 지갑에는 재화 그림과 잔액을 표시한다. */
export function Purse({ id, glyph, name, amount, hint, display }: { id?: string; glyph: string; name: string; amount: number; hint?: string; display?: string }) {
  const label = `${name} ${fmt(amount)}`;
  return (
    <span className={`purse${id ? ` c-${id}` : ''}`} role="img" aria-label={label}
      title={hint ? `${label} · ${hint}` : label}>
      <CurrencyIcon id={id} glyph={glyph} size={19} />
      <b>{display ?? fmt(amount)}</b>
    </span>
  );
}
