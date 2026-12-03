import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  BOX, BOX_IDS, CASH_PRODUCTS, CURRENCY, PREMIUM_ITEMS, boxOdds, num, shopView,
} from '@lr/meta';
import type { BoxId, CashProduct, PremiumItem, RewardLine } from '@lr/meta';
import { Glyph } from '../components/Glyphs';
import { FundArt } from '../components/FundArt';
import { ShopPackArt } from '../components/ShopPackArt';
import { Icon } from '../components/Icons';
import { getLocale } from '../i18n/locale';
import { CurrencyIcon, ShopGoodsArt } from '../components/ShopGoodsArt';
import { FundCard, PackCard, PackContents, ResourceCard, fundTotal, priceLabel } from '../components/ShopProductCards';
import { ShopDialog } from '../components/ShopDialog';
import { buyWithPremium, getMeta, localDay, newPackUnlocks, seenShop } from '../metaStore';
import { purchaseProduct, restorePurchases, shopEnabled, subscribePayments } from '../pay';
import { OpenShop, SHOP_SECTIONS } from '../shopNavigation';
import type { ShopSection } from '../shopNavigation';
import { S, setTab } from '../session';
import { OddsSheet, Supply } from './Supply';

type Contents = readonly { id: string; amount: number; bonus?: boolean }[];
type Overlay =
  | { kind: 'cash'; item: CashProduct }
  | { kind: 'spend'; item: PremiumItem }
  | { kind: 'message'; message: string; grants?: Contents; pendingToken?: string }
  | { kind: 'history' | 'notice' | 'balance' };

const hasTickets = (grants: Contents) => grants.some(g => g.id === 'ticket' || g.id === 'special');
const defaultBox = (grants: Contents): BoxId => grants.some(g => g.id === 'special') ? 'special' : 'gear';
const productName = (id: string) => [...CASH_PRODUCTS, ...PREMIUM_ITEMS].find(p => p.id === id)?.name ?? '보급권 보충';

function ContentsList({ grants }: { grants: Contents }) {
  return <ul className="shop-grants">{grants.map((g, i) => {
    const currency = CURRENCY[g.id];
    return <li key={i}><CurrencyIcon id={g.id} glyph={currency?.icon ?? 'box'} size={15} />{currency?.name ?? g.id} {num(g.amount)}{g.bonus ? ' (덤)' : ''}</li>;
  })}</ul>;
}

function BillingNotice() {
  return <div className="shop-notice">
    <p>지금은 시험 구매 기간입니다. 실제 청구액은 0원입니다.</p>
    <p>시험 기금과 구매 기록은 이 기기에 저장됩니다. 앱이나 사이트 데이터를 지우면 함께 사라집니다.</p>
    <p>보급권으로 여는 상자의 내용은 확률에 따라 정해집니다. 확률표에서 물건별 확률과 확정 지급 조건을 볼 수 있습니다.</p>
    <p>실제 결제를 시작하기 전에 판매자와 문의처, 청약철회·환불 방법, 미성년자 결제 취소 및 기금 유효기간을 안내합니다.</p>
  </div>;
}

type MarketTarget = { section: ShopSection; product?: string };
const MarketFocus = createContext<{ target: MarketTarget | null; clear: () => void }>({ target: null, clear: () => {} });

export function ShopHost({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<MarketTarget | null>(null);
  const [dialog, setDialog] = useState<MarketTarget | null>(null);
  const open = (section: ShopSection = 'funds', product?: string, presentation: 'page' | 'dialog' = 'page') => {
    if (!shopEnabled) return;
    seenShop();
    if (S.screen === 'setup' && presentation === 'page') {
      setTarget({ section, product });
      setTab('supply');
    } else {
      setDialog({ section, product });
    }
  };
  return <OpenShop.Provider value={open}>
    <MarketFocus.Provider value={{ target, clear: () => setTarget(null) }}>{children}</MarketFocus.Provider>
    {dialog && <ShopDialog title="상점" onClose={() => setDialog(null)} wide>
      <MarketCatalogue target={dialog} />
    </ShopDialog>}
  </OpenShop.Provider>;
}

/** 홈의 보급 페이지. 뽑기와 진열대를 같은 스크롤 영역에 둔다. */
export function Market() {
  const { target, clear } = useContext(MarketFocus);
  useEffect(() => {
    if (shopEnabled && getMeta().shop.fresh.length) seenShop();
  }, []);
  return <MarketCatalogue supply target={target} onJump={clear} />;
}

export function PackUnlockLine({ rewards }: { rewards: RewardLine[] | null }) {
  const open = useContext(OpenShop);
  if (!shopEnabled) return null;
  return <>{newPackUnlocks(rewards).map(id => <button key={id} className="shop-unlock-link" onClick={() => open('packs', id)}>
    상점에 {productName(id)}이 열렸습니다. <span aria-hidden="true">›</span>
  </button>)}</>;
}

function MarketCatalogue({ supply, target, onJump }: { supply?: boolean; target: MarketTarget | null; onJump?: () => void }) {
  const page = useRef<HTMLDivElement>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [odds, setOdds] = useState<BoxId | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [day, setDay] = useState(localDay);
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      setDay(localDay());
      timer = window.setTimeout(refresh, Math.max(1, midnight.getTime() - Date.now() + 10));
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => { window.clearTimeout(timer); window.removeEventListener('focus', refresh); };
  }, []);
  function jump({ section, product }: MarketTarget) {
    const container = page.current;
    if (!container) return;
    const card = product && container.querySelector<HTMLElement>(`#shop-${CSS.escape(product)}`);
    const dest = card || container.querySelector<HTMLElement>(`[data-market-section="${section}"]`);
    if (!dest) return;
    container.scrollTop += dest.getBoundingClientRect().top - container.getBoundingClientRect().top - 8;
    dest.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (!target) return;
    jump(target);
    onJump?.();
  }, [target]);
  useEffect(() => subscribePayments(result => {
    setOverlay(prev => prev?.kind === 'message' && prev.pendingToken !== undefined && prev.pendingToken === result.token
      ? { kind: 'message', message: result.message, grants: result.status === 'granted' ? CASH_PRODUCTS.find(p => p.id === result.productId)?.grants : undefined }
      : prev);
  }), []);

  const view = shopView(getMeta(), day);
  const featured = CASH_PRODUCTS.filter(p => p.kind === 'once' && view.unlocked.includes(p.id) && !view.owned[p.id]);
  const closeOverlay = () => { if (!lock.current) setOverlay(null); };
  const perform = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try { await fn(); }
    catch { setOverlay({ kind: 'message', message: '저장할 수 없습니다. 기기의 저장 공간을 확인하고 다시 시도해 주세요.' }); }
    finally { lock.current = false; setBusy(false); }
  };
  const oddsLink = (box: BoxId) => <button className="shop-link" onClick={() => setOdds(box)}>보급 확률 보기</button>;

  return <>
    <div className="market-page" ref={page}><div className="market-shelves">
      {supply && <>
        {shopEnabled && featured.length > 0 && <div className="market-featured">
          {featured.map(p => <button key={p.id} onClick={() => jump({ section: 'packs', product: p.id })}>
            <ShopPackArt id={p.id} /><strong>{p.name}</strong><b>×{p.claim}</b><Icon name="chevron" size={16} />
          </button>)}
        </div>}
        <section className="market-supply" aria-labelledby="market-supply-title">
          <h2 id="market-supply-title">보급 상자</h2><Supply />
        </section>
      </>}
      {shopEnabled && <>
        {(Object.keys(SHOP_SECTIONS) as ShopSection[]).map(section =>
          <section key={section} data-market-section={section} tabIndex={-1} aria-labelledby={`market-${section}-title`}>
            <header className="market-heading"><h2 id={`market-${section}-title`}>{SHOP_SECTIONS[section]}</h2>
              {section === 'packs' && <button className="market-billing" onClick={() => setOverlay({ kind: 'notice' })}>시험 구매 <Icon name="help" size={14} /></button>}
              {section === 'funds' && <button className="market-wallet" onClick={() => setOverlay({ kind: 'balance' })} aria-label="기금 잔액">
                <Glyph name="token" size={16} />{num(view.premium.total)}<Icon name="chevron" size={13} /></button>}
            </header>
            <div className={`shop-list shop-list-${section}`}>
              {section === 'packs' && CASH_PRODUCTS.filter(p => p.kind === 'once').map(p =>
                <PackCard key={p.id} product={p} unlocked={view.unlocked.includes(p.id)} owned={!!view.owned[p.id]}
                  onOdds={() => setOdds(defaultBox(p.grants))} onBuy={() => setOverlay({ kind: 'cash', item: p })} />)}
              {section === 'funds' && CASH_PRODUCTS.filter(p => p.kind === 'consumable').map(p =>
                <FundCard key={p.id} product={p} onBuy={() => setOverlay({ kind: 'cash', item: p })} />)}
              {(section === 'tickets' || section === 'materials') && PREMIUM_ITEMS.filter(p => section === 'tickets' ? !p.perDay : !!p.perDay).map(p =>
                <ResourceCard key={p.id} item={p} remaining={view.remaining[p.id]}
                  onOdds={() => setOdds(defaultBox(p.grants))} onBuy={() => setOverlay({ kind: 'spend', item: p })} />)}
            </div>
          </section>)}
      <footer className="shop-foot">{oddsLink('gear')}<button onClick={() => setOverlay({ kind: 'history' })}>기록</button>
        <button onClick={() => setOverlay({ kind: 'notice' })}>실제 결제 때 보일 안내</button></footer>
      </>}
    </div></div>
    {overlay && <ShopDialog title={overlay.kind === 'cash' ? '시험 구매' : overlay.kind === 'spend' ? '기금으로 사기'
      : overlay.kind === 'history' ? '시험 지급 · 사용 기록' : overlay.kind === 'balance' ? '기금 잔액' : overlay.kind === 'notice' ? '실제 결제 때 보일 안내' : '처리 결과'} onClose={closeOverlay}>
      <div className="sheet-body shop-detail">
        {overlay.kind === 'cash' && <>
          <h3>{overlay.item.name}</h3>
          {overlay.item.kind === 'once' ? <PackContents product={overlay.item} /> :
            <><FundArt amount={fundTotal(overlay.item)} /><ContentsList grants={overlay.item.grants} /></>}
          <p>{priceLabel(overlay.item.priceKrw)} · 실제 청구액 0원</p>
          {overlay.item.kind === 'once' && <p>한 번만 살 수 있습니다.</p>}
          {hasTickets(overlay.item.grants) && oddsLink(defaultBox(overlay.item.grants))}
          <details><summary>실제 결제 때 보일 안내</summary><BillingNotice /></details>
          <div className="shop-actions"><button className="btn" disabled={busy} onClick={closeOverlay}>취소</button>
            <button className="btn" disabled={busy} onClick={() => void perform(async () => {
              const result = await purchaseProduct(overlay.item.id);
              setOverlay({ kind: 'message', message: result.message, grants: result.status === 'granted' ? overlay.item.grants : undefined,
                pendingToken: result.status === 'pending' ? result.token : undefined });
            })}>{busy ? '처리 중…' : '시험으로 받기'}</button></div>
        </>}
        {overlay.kind === 'spend' && <>
          <h3>{overlay.item.name}</h3>
          <div className="goods-display"><ShopGoodsArt id={overlay.item.grants[0].id} large={overlay.item.grants[0].amount > 1} /></div>
          <p>{overlay.item.price > view.premium.total ? `기금이 ${num(overlay.item.price - view.premium.total)} 모자랍니다.`
            : `${num(overlay.item.price)} 기금을 씁니다. 사고 나면 ${num(view.premium.total - overlay.item.price)} 기금이 남습니다.`}</p>
          {hasTickets(overlay.item.grants) && oddsLink(defaultBox(overlay.item.grants))}
          <div className="shop-actions"><button className="btn" disabled={busy} onClick={closeOverlay}>취소</button>
            {overlay.item.price > view.premium.total ? <button className="btn" onClick={() => { setOverlay(null); jump({ section: 'funds' }); }}>기금 사기</button> :
              <button className="btn" disabled={busy} onClick={() => void perform(async () => {
                const result = await buyWithPremium(overlay.item.id);
                setOverlay({ kind: 'message', message: result.ok ? `${num(result.spent)} 기금을 썼습니다.` : result.reason, grants: result.ok ? overlay.item.grants : undefined });
              })}>사기</button>}</div>
        </>}
        {overlay.kind === 'message' && <><p role="status">{overlay.message}</p>{overlay.grants && <ContentsList grants={overlay.grants} />}
          <button className="btn" onClick={closeOverlay}>확인</button></>}
        {overlay.kind === 'notice' && <BillingNotice />}
        {overlay.kind === 'balance' && <><p>시험 {num(view.premium.test)} · 무상 {num(view.premium.bonus)} · 유상 {num(view.premium.paid)}</p>
          <p>기금은 시험, 무상, 유상 순서로 씁니다. 기기나 사이트 데이터를 지우면 이 기기에 저장된 기금도 사라집니다.</p></>}
        {overlay.kind === 'history' && <>
          {!view.log.length && <p>아직 기록이 없습니다.</p>}
          <ol className="shop-history">{[...view.log].reverse().map(l =>
            <li key={l.no}><small>{new Date(l.time).toLocaleString(getLocale())} · {l.no}</small>
              <b>{l.kind === 'spend' && hasTickets(l.grants) ? `${CURRENCY[l.grants[0].id].name} ${num(l.grants[0].amount)}장` : productName(l.product)}</b>
              <span>{l.priceKrw ? `${priceLabel(l.priceKrw)} · ` : ''}{l.premium > 0 ? '+' : ''}{num(l.premium)} 기금</span><ContentsList grants={l.grants} /></li>)}</ol>
          <button className="btn" disabled={busy} onClick={() => void perform(async () => {
            const ok = await restorePurchases();
            setOverlay({ kind: 'message', message: ok ? '이 기기에 남은 시험 패키지 기록을 확인했습니다.' : '기록을 불러올 수 없습니다.' });
          })}>이 기기의 시험 패키지 복원</button>
        </>}
      </div>
    </ShopDialog>}
    {odds && <div className="shop-odds"><OddsSheet odds={boxOdds(odds)} onClose={() => setOdds(null)}
      picker={<nav className="shop-odds-nav" aria-label="확률표 선택">{BOX_IDS.map(id =>
        <button key={id} aria-pressed={id === odds} onClick={() => setOdds(id)}>{BOX[id].name}</button>)}</nav>} /></div>}
  </>;
}
