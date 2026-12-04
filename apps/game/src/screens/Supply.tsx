import { Fragment, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { withJosa } from '@lr/content';
import { CURRENCY, DUP_SHARDS, GRADE_NAME, num, oddsText, premiumPullQuote } from '@lr/meta';
import { ShopDialog, useDialogKeys } from '../components/ShopDialog';
import { getMeta, pullWithPremium } from '../metaStore';
import { shopEnabled } from '../pay';
import { t as localize } from '../i18n/locale';
import { OpenShop } from '../shopNavigation';
import type { BoxOdds, CostLine, CurrencyId, ItemFamily, PullResult } from '@lr/meta';
import { sfx } from '../audio';
import { Crate } from '../components/Crate';
import { CurrencyIcon } from '../components/ShopGoodsArt';
import { Glyph } from '../components/Glyphs';
import { Art } from '../components/ItemArt';
import { Icon } from '../components/Icons';
import { FillBar, GradeChip, LootCard, LootFace, PityBar } from '../components/Loot';
import { metaPort, selectBox, selectedBox } from '../metaView';
import type { BoxCard, SparkPick } from '../metaView';
import { useSession } from '../session';

/**
 * 보급 (뽑기).
 * 상자 하나가 주인공이다: 누르면 덜컥거리며 틈새 빛이 등급 색으로 한 칸씩 오르고(일반→…→가장 좋은 것),
 * 뚜껑이 열리면 카드가 뒷면(등급 색)으로 나온다. 카드를 뒤집어야 무엇인지 보인다.
 * 규칙·확률·문장은 성장 체계(@lr/meta)의 것을 그대로 쓴다. 확률은 '확률 보기'에서 등급별·물건별로 모두 공개한다.
 * 천장 계수기와 마일리지는 늘 보이고, 10회 확정은 10회 버튼 바로 아래에만 적는다.
 * 자동 선택은 각 횟수에 보급권을 우선한다. 직접 고르면 표시된 재화만 쓴다.
 */
type Phase = 'idle' | 'charge' | 'open' | 'cards';
type Payment = 'auto' | 'ticket' | 'medals';

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const FAMILY_WORD: Record<ItemFamily, string> = { gear: '장비', scientist: '과학자', leader: '지도자' };

/** 보급권도 훈장도 모자랄 때: 보급권을 어디서 받는가 */
const EARN: Partial<Record<CurrencyId, string>> = {
  // ★2 · ★3 은 보급권을 주지 않는다: 레벨 · 스테이지의 첫 클리어와 장의 별 합계 문턱(rewards.ts 의 chapterChestSpecs)만 준다
  ticket: '보급권은 첫 클리어와 장별 별 보상에서 얻어요.',
  special: '특별 보급권은 보스 첫 승리나 장별 별 보상에서 얻어요.',
};

/** 중복 카드가 바뀐 것 (작은 카드에서는 이름을 빼고 짧게) */
const convText = (r: PullResult, short = false): string | undefined =>
  r.converted ? `${short && r.converted.currency === 'shard' ? '조각' : r.converted.name} +${num(r.converted.amount)}` : undefined;

/** 버튼 위의 값: 그림 · 이름 · 수 ('보급권 10') */
function CostTag({ c }: { c: CostLine }) {
  return (
    <span className={`sup-cost c-${c.currency}${c.have < c.need ? ' short' : ''}`}>
      <CurrencyIcon id={c.currency} glyph={c.icon} size={15} />
      {c.name} {num(c.need)}
    </span>
  );
}

export function SupplyPage() {
  return <section className="supply-page" aria-labelledby="supply-page-title">
    <div className="supply-counter"><h2 id="supply-page-title">보급 상자</h2><Supply /></div>
  </section>;
}

function Supply() {
  useSession();
  const port = metaPort();
  const boxes = port.boxes();
  const box: BoxCard | undefined = boxes.find((b) => b.id === selectedBox()) ?? boxes[0];
  const [phase, setPhase] = useState<Phase>('idle');
  const [tier, setTier] = useState(0);
  const [jolt, setJolt] = useState(0);
  const [res, setRes] = useState<PullResult[]>([]);
  const [open, setOpen] = useState<boolean[]>([]);
  const [sheet, setSheet] = useState<'odds' | 'spark' | null>(null);
  const [note, setNote] = useState('');
  const [payment, setPayment] = useState<Payment>('auto');
  const openShop = useContext(OpenShop);
  const [offer, setOffer] = useState<1 | 10 | null>(null);
  const paying = useRef(false);
  const opened = useRef(false);
  // 펼친 카드가 어디서 왔나: 마일리지로 고른 것이면 '한 번 더'를 두지 않는다
  const [from, setFrom] = useState<'pull' | 'spark'>('pull');
  const resRef = useRef<PullResult[]>([]);
  const openRef = useRef<boolean[]>([]);
  const timers = useRef<number[]>([]);
  const later = (ms: number, fn: () => void): void => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const clear = (): void => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clear, []);

  if (!box) return null;
  const quote = offer && premiumPullQuote(getMeta(), box.id, offer);
  const allOpen = open.length > 0 && open.every(Boolean);
  const busy = phase === 'charge' || phase === 'open';
  const pay1 = payment === 'medals' ? box.alt1 : payment === 'ticket' ? box.cost1 : box.pay1;
  const pay10 = payment === 'medals' ? box.alt10 : payment === 'ticket' ? box.cost10 : box.pay10;

  /** 카드 하나 뒤집기. 높은 등급은 뒤집힌 뒤 한 박자 늦게 화음이 울린다 */
  function flip(i: number): void {
    if (openRef.current[i]) return;
    openRef.current = openRef.current.map((v, k) => v || k === i);
    setOpen(openRef.current.slice());
    sfx('flip', { pitch: 0.92 + (i % 4) * 0.05 });
    const g = resRef.current[i]?.grade ?? 0;
    if (g >= 3) later(g >= 4 ? 560 : 320, () => sfx('rare', { pitch: 1 + (g - 3) * 0.12, gain: 0.85 }));
  }

  /** 남은 카드를 차례로 뒤집는다. 영웅 이상은 앞에서 한 박자 쉰다 */
  function openAll(): void {
    let t = 0;
    resRef.current.forEach((r, i) => {
      if (openRef.current[i]) return;
      if (r.grade >= 3) t += 280;
      later(t, () => flip(i));
      t += 105;
    });
  }

  function toCards(n: number): void {
    setPhase('cards');
    if (n === 1) later(reduced() ? 0 : 560, () => flip(0));
  }

  /** 받은 것을 상자에서 꺼내 보인다: 등급 빛이 0 부터 가장 좋은 것까지 한 칸씩 오른다 */
  function reveal(list: PullResult[]): void {
    resRef.current = list;
    openRef.current = list.map(() => false);
    setRes(list);
    setOpen(openRef.current.slice());
    const top = Math.max(0, ...list.map((x) => x.grade));
    if (reduced()) {
      setTier(top);
      setPhase('open');
      later(200, () => toCards(list.length));
      return;
    }
    setTier(0);
    setPhase('charge');
    const steps = Math.max(2, top + 1);
    let t = 90;
    for (let i = 0; i < steps; i++) {
      const g = Math.min(top, i);
      const climbed = i > 0 && g > Math.min(top, i - 1);
      later(t, () => {
        setTier(g);
        setJolt((j) => j + 1);
        sfx('rattle', { pitch: 1 + g * 0.05 });
        if (climbed) sfx('charge', { pitch: 1 + g * 0.1 });
      });
      t += 430 + (climbed && g >= 3 ? 170 : 0);
    }
    later(t, () => {
      setPhase('open');
      sfx('burst');
    });
    // 상자가 열리는 연출(빛기둥 · 빛살 · 불티)을 보인 뒤 카드로
    later(t + 650, () => toCards(list.length));
  }

  function run(n: 1 | 10): void {
    if (!box || busy || opened.current || paying.current) return;
    const cost = n === 1 ? pay1 : pay10;
    const source = cost.currency === 'medals' ? 'medals' : 'ticket';
    if (source === 'ticket' && shopEnabled && cost.have < cost.need && premiumPullQuote(getMeta(), box.id, n).bought > 0) {
      setNote('');
      setOffer(n);
      return;
    }
    clear();
    const r = port.pull(box.id, n, source);
    if (!r.ok) {
      const medals = n === 1 ? box.alt1 : box.alt10;
      setNote(source === 'ticket' && medals.have >= medals.need ? `${localize(r.reason)} ${localize('훈장으로 열 수 있어요.')}` : r.reason);
      sfx('deny');
      return;
    }
    opened.current = true;
    setNote('');
    setFrom('pull');
    reveal(r.results);
  }

  /** 흔들리는 동안 상자를 누르면 바로 연다 */
  function skip(): void {
    if (phase !== 'charge') return;
    clear();
    const top = Math.max(0, ...resRef.current.map((x) => x.grade));
    setTier(top);
    setPhase('open');
    sfx('burst');
    later(520, () => toCards(resRef.current.length));
  }

  function done(): void {
    clear();
    opened.current = false;
    setPhase('idle');
    setRes([]);
    setOpen([]);
    setTier(0);
    resRef.current = [];
    openRef.current = [];
  }

  // 결과 요약: 등급별 개수 (높은 등급부터)와 중복이 바뀐 조각
  const counts = [5, 4, 3, 2, 1, 0].map((g) => ({ g, n: res.filter((r) => r.grade === g).length })).filter((x) => x.n > 0);
  const shards = res.reduce((a, r) => a + (r.converted?.currency === 'shard' ? r.converted.amount : 0), 0);
  const n: 1 | 10 = res.length >= 10 ? 10 : 1;
  const sp = box.spark;
  const again = n === 1 ? pay1 : pay10;
  const foot = payment === 'medals'
    ? pay1.have < pay1.need
      ? `1회 보급까지 훈장 ${num(pay1.need - pay1.have)}개 더 필요해요.`
      : '훈장은 살아남기 첫 승리와 별 보상에서 모아요.'
    : payment === 'ticket' && pay1.have < pay1.need
      ? EARN[box.cost1.currency]
      : `훈장 가격 · 1회 ${num(box.alt1.need)}개 · 10회 ${num(box.alt10.need)}개`;

  return (
    <div className={`sup ph-${phase}`} data-back="supply" data-phase={phase}>
      <div className="sup-body">
        <nav className="sup-boxes" aria-label="보급 상자">
          {boxes.map((b) => (
            <button
              key={b.id}
              className={`sup-box t-${b.tint}${b.id === box.id ? ' on' : ''}`}
              onClick={() => {
                if (phase === 'cards') done();
                if (b.id !== box.id) setPayment('auto');
                selectBox(b.id);
                setNote('');
              }}
              aria-pressed={b.id === box.id}
              disabled={busy}
            >
              <Crate state="idle" tier={0} tint={b.tint} label="" code={b.code} />
              <b>
                {b.name}
                {b.spark.ready && <i className="sup-box-dot" aria-hidden="true" />}
              </b>
              <small className="sup-box-blurb">{b.blurb}</small>
              {b.pity[0] && <small className={`sup-box-pity gr-${b.pity[0].grade}`}>{b.pity[0].text}</small>}
            </button>
          ))}
        </nav>

        <div className="sup-stage">
          {phase !== 'cards' ? (
            <button className="sup-crate" onClick={skip} disabled={phase !== 'charge'} aria-label={phase === 'charge' ? '바로 열기' : box.name} data-sfx="none" data-back="next">
              <Crate state={phase === 'idle' ? 'idle' : phase === 'charge' ? 'charge' : 'open'} tier={phase === 'idle' ? 0 : tier} jolt={jolt} tint={box.tint} label="보급" code={box.code} />
            </button>
          ) : (
            <div className={`loot-grid n-${res.length >= 10 ? 10 : 1}`}>
              {res.map((r, i) => (
                <LootCard
                  key={i}
                  grade={r.grade}
                  open={!!open[i]}
                  onOpen={() => flip(i)}
                  delay={i * 55}
                  back={box.tint}
                  label={`${r.gradeName} ${r.name}${r.isNew ? ' · 신규' : r.converted ? ` · ${convText(r)}` : ''}`}
                >
                  <LootFace
                    glyph={r.icon}
                    art={r.defId}
                    name={r.name}
                    gradeName={r.gradeName}
                    kind={r.kind}
                    tag={r.isNew ? '신규' : convText(r)}
                    tagTone={r.isNew ? 'new' : 'dup'}
                    note={r.isNew ? undefined : convText(r, true)}
                  />
                </LootCard>
              ))}
            </div>
          )}

          <div className="sup-controls">
            {phase === 'cards' ? (
              allOpen ? (
                <div className="sup-sum" aria-live="polite">
                  <p className="sup-sum-grades">
                    {counts.map((c) => (
                      <span key={c.g}>
                        <GradeChip grade={c.g} name={GRADE_NAME[c.g]} /> <b>{c.n}개</b>
                      </span>
                    ))}
                    {shards > 0 && (
                      <span className="sup-sum-shard">
                        <Glyph name="shard" size={14} /> 조각 <b>+{num(shards)}</b>
                      </span>
                    )}
                  </p>
                  {/* 마일리지로 고른 것은 다시 고를 수 없으니 '한 번 더'를 두지 않는다 */}
                  <div className={`sup-pull${from === 'spark' ? ' one' : ''}`}>
                    <button className="btn sup-btn" onClick={done} data-sfx="confirm" data-back="next">
                      확인
                    </button>
                    {from === 'pull' && (
                      <button
                        className={`btn sup-btn${again.have >= again.need ? ' primary' : ''}`}
                        onClick={() => {
                          if (resRef.current !== res) return;
                          done();
                          run(n);
                        }}
                        data-sfx="none"
                      >
                        <span>한 번 더</span>
                        <CostTag c={again} />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="sup-pull one">
                  <button className="btn sup-btn" onClick={openAll} data-sfx="none" data-back="next">
                    {res.length > 1 ? '모두 열기' : '열기'}
                  </button>
                </div>
              )
            ) : (
              <>
                <div className="sup-pity">
                  {box.pity.map((p) => (
                    <PityBar key={p.grade} grade={p.grade} gradeName={p.gradeName} count={p.count} every={p.every} left={p.left} text={p.text} />
                  ))}
                  <div className={`sup-mile gr-${sp.grade}${sp.ready ? ' ready' : ''}`}>
                    <FillBar text={sp.text} have={sp.have} need={sp.need} tone={sp.ready ? 'ready' : undefined} />
                    {sp.ready && (
                      <button className="btn sup-mile-btn" onClick={() => setSheet('spark')} disabled={busy} data-sfx="open">
                        고르기
                      </button>
                    )}
                  </div>
                </div>
                <div className="sup-payment" role="group" aria-label="보급에 쓸 재화">
                  {(['auto', 'ticket', 'medals'] as const).map(source => {
                    const wallet = source === 'medals' ? box.alt1 : source === 'ticket' ? box.cost1 : null;
                    return <button key={source} type="button" data-pay={source} aria-pressed={source === payment} disabled={busy}
                      onClick={() => { setPayment(source); setNote(''); }}>
                      {wallet ? <><CurrencyIcon id={wallet.currency} glyph={wallet.icon} size={15}/><span>{wallet.name} <b>{num(wallet.have)}</b></span></> : '자동 선택'}
                    </button>;
                  })}
                </div>
                <div className="sup-pull">
                  <button className="btn sup-btn" onClick={() => run(1)} disabled={busy} data-sfx="none">
                    <span>1회 보급</span>
                    <CostTag c={pay1} />
                  </button>
                  <div className="sup-ten">
                    <button className={`btn sup-btn${pay10.have >= pay10.need ? ' primary' : ''}`} onClick={() => run(10)} disabled={busy} data-sfx="none">
                      <span>10회 보급</span>
                      <CostTag c={pay10} />
                    </button>
                    <small className={`sup-g10 gr-${box.guarantee10.grade}`}>
                      <b>{box.guarantee10.gradeName} 이상</b> 1개 확정
                    </small>
                  </div>
                </div>
                <p className="sup-foot">
                  <span role="status" className={note ? 'sup-note' : undefined}>{note || foot}</span>
                  <button className="sup-odds-btn" onClick={() => setSheet('odds')} data-sfx="open">
                    확률 보기
                  </button>
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {offer && quote && <ShopDialog title="보급권 보충" onClose={() => { if (!paying.current) setOffer(null); }}>
        <div className="sheet-body shop-detail">
          <p>{quote.bought ? `${CURRENCY[quote.currency].name} ${quote.bought}장이 모자랍니다. ${num(quote.spent)} 기금으로 사서 ${box.name} ${offer}회를 바로 엽니다.`
            : '가지고 있는 보급권 또는 훈장으로 열 수 있습니다.'}</p>
          {quote.shortage > 0 && <p>기금이 {num(quote.shortage)} 모자랍니다.</p>}
          <small>{EARN[quote.currency]}</small>
          <button className="shop-link" onClick={() => setSheet('odds')}>보급 확률 보기</button>
          <div className="shop-actions"><button className="btn" onClick={() => { if (!paying.current) setOffer(null); }}>취소</button>
            {quote.shortage > 0 ? <button className="btn" onClick={() => { setOffer(null); openShop('funds'); }}>기금 사기</button> :
              <button className="btn" onClick={async () => {
                if (paying.current) return;
                if (!quote.bought) { setOffer(null); run(offer); return; }
                paying.current = true;
                try {
                  const result = await pullWithPremium(box.id, offer, quote.spent);
                  setOffer(null);
                  if (!result.ok) { setNote(result.reason); return; }
                  opened.current = true;
                  setFrom('pull');
                  reveal(result.results);
                } catch { setOffer(null); setNote('보급을 저장할 수 없습니다. 다시 시도해 주세요.'); }
                finally { paying.current = false; }
              }}>{quote.bought ? '사서 열기' : '열기'}</button>}
          </div>
        </div>
      </ShopDialog>}
      {sheet === 'odds' && <OddsSheet odds={port.odds(box.id)} onClose={() => setSheet(null)} />}
      {sheet === 'spark' && (
        <SparkSheet
          box={box}
          picks={port.sparkPicks(box.id)}
          onClose={() => setSheet(null)}
          onPick={(defId) => {
            const r = port.spark(box.id, defId);
            if (!r.ok) return r.reason;
            setSheet(null);
            setNote('');
            clear();
            setFrom('spark');
            reveal([r.result]);
            return null;
          }}
        />
      )}
    </div>
  );
}

/**
 * 확률 공개: 등급별 1회 확률과 천장까지 셈한 실제 확률. 등급을 누르면 그 등급의 물건별 확률.
 * 확정·천장·마일리지 규칙과 성장 체계의 안내 문장을 함께 적는다.
 */
export function OddsSheet({ odds, onClose, picker }: { odds: BoxOdds; onClose: () => void; picker?: ReactNode }) {
  const [openG, setOpenG] = useState<number | null>(null);
  const dialog = useDialogKeys<HTMLDivElement>(onClose);
  const total = odds.grades.reduce((s, g) => s + g.pct, 0);
  const mixed = odds.grades.some((g) => new Set(g.items.map((it) => it.family)).size > 1);
  const people = odds.grades.some((g) => g.items.some((it) => it.family !== 'gear'));
  return createPortal(
    <div className="scrim supply-odds-scrim" onClick={onClose}>
      <div className="sheet sheet-center odds" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="odds-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="odds-title">{odds.name} 확률</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기" data-sfx="close" data-back="close">
            <Icon name="close" />
          </button>
        </div>
        <div className="sheet-body">
          {picker}
          <table className="odds-table">
            <thead>
              <tr>
                <th>등급</th>
                <th className="num">1회 확률</th>
                <th className="num">실제 확률</th>
              </tr>
            </thead>
            <tbody>
              {odds.grades
                .slice()
                .sort((a, b) => b.grade - a.grade)
                .map((g) => (
                  <Fragment key={g.grade}>
                    <tr className={`odds-row${openG === g.grade ? ' on' : ''}`} tabIndex={0} onClick={() => setOpenG(openG === g.grade ? null : g.grade)}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenG(openG === g.grade ? null : g.grade); } }}
                      aria-expanded={openG === g.grade}>
                      <td>
                        <GradeChip grade={g.grade} name={g.gradeName} />
                        <small>{g.items.length}종</small>
                        <span className={`odds-caret${openG === g.grade ? ' on' : ''}`}>
                          <Icon name="chevron" size={14} />
                        </span>
                      </td>
                      <td className="num">{g.text}</td>
                      <td className="num odds-eff">{g.effText}</td>
                    </tr>
                    {openG === g.grade &&
                      g.items.map((it) => (
                        <tr key={`${it.family}:${it.defId}`} className="odds-item">
                          <td>
                            {it.name}
                            {mixed && <small> · {FAMILY_WORD[it.family]}</small>}
                          </td>
                          <td className="num">{it.text}</td>
                          {/* 천장은 등급만 올린다: 등급 안에서 물건이 나오는 비율은 그대로다 */}
                          <td className="num odds-eff">{g.pct > 0 ? `${oddsText((g.effPct * it.pct) / g.pct)}%` : ''}</td>
                        </tr>
                      ))}
                  </Fragment>
                ))}
            </tbody>
            <tfoot>
              <tr>
                <td>합계</td>
                <td className="num">{oddsText(total)}%</td>
                <td className="num">100%</td>
              </tr>
            </tfoot>
          </table>
          {/* 10회 확정은 10회 버튼 옆에만 적는다. 규칙 목록에는 천장 한 줄로 충분하다 (기획서 11 §8.3) */}
          <ul className="odds-notes">
            {odds.pity.length > 0 && <li>보급 확정 횟수 · {odds.pity.map((p) => localize(`${p.gradeName} 이상은 ${p.every}회`)).join(', ')}</li>}
            <li>{odds.spark.text}</li>
            {people && <li>이미 영입한 인물이 나오면 그 인물의 조각 {DUP_SHARDS}개가 됩니다.</li>}
            {odds.notes.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>, document.body
  );
}

/** 마일리지 교환: 이 보급의 전설 가운데 하나를 고른다. 누르면 그것이 하는 일(장비는 능력치와 효과)이 보이고, '받기'로 받는다 */
function SparkSheet({ box, picks, onClose, onPick }: { box: BoxCard; picks: SparkPick[]; onClose: () => void; onPick: (defId: string) => string | null }) {
  const [sel, setSel] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const dialog = useDialogKeys<HTMLDivElement>(onClose);
  const cur = picks.find((p) => p.defId === sel) ?? null;
  const sp = box.spark;
  return createPortal(
    <div className="scrim" onClick={onClose}>
      <div className="sheet sheet-center spark-sheet" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="spark-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="spark-title">마일리지 교환</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기" data-sfx="close" data-back="close">
            <Icon name="close" />
          </button>
        </div>
        <div className="sheet-body spark-body">
          <p className="spark-lead">
            마일리지 {withJosa(num(sp.need), '을/를')} 써서 <b className={`gr-${sp.grade}`}>{sp.gradeName}</b> 하나를 받습니다.
          </p>
          <div className="spark-grid" role="radiogroup" aria-label={`${sp.gradeName} 고르기`}>
            {picks.map((p) => (
              <button
                key={`${p.family}:${p.defId}`}
                role="radio"
                aria-checked={p.defId === sel}
                className={`spark-pick gr-${p.grade}${p.defId === sel ? ' on' : ''}`}
                onClick={() => {
                  setSel(p.defId);
                  setMsg('');
                }}
              >
                <span className="spark-glyph">
                  <Art id={p.defId} icon={p.icon} size={36} />
                </span>
                <span className="spark-t">
                  <b>{p.name}</b>
                  <small>{p.owned ? '보유 중' : p.kind}</small>
                </span>
              </button>
            ))}
          </div>
          <p className={`spark-note${msg ? ' bad' : ''}`} aria-live="polite">
            {msg || (cur ? (cur.owned ? `이미 영입한 인물이라 ${cur.name} 조각 ${DUP_SHARDS}개로 받습니다.` : `${cur.name} · ${cur.info}`) : '받을 것을 하나 고르세요.')}
          </p>
          <div className="spark-actions">
            <button
              className="btn primary"
              disabled={!cur}
              onClick={() => {
                if (!cur) return;
                const err = onPick(cur.defId);
                if (err) {
                  sfx('deny');
                  setMsg(err);
                }
              }}
              data-sfx="confirm"
            >
              받기
            </button>
          </div>
        </div>
      </div>
    </div>, document.body
  );
}
