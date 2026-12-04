import { CURRENCY, PACK_UNLOCK, num, packValue } from '@lr/meta';
import type { CashProduct, PremiumItem } from '@lr/meta';
import { FundArt } from './FundArt';
import { Glyph } from './Glyphs';
import { ShopGoodsArt } from './ShopGoodsArt';
import { ShopPackArt } from './ShopPackArt';
import { getLocale } from '../i18n/locale';

export const priceLabel = (price: number) => `예정가 ${num(price)}원`;
export const fundTotal = (product: CashProduct) => product.grants.reduce((sum, grant) => sum + grant.amount, 0);
const isTicket = (id: string) => id === 'ticket' || id === 'special';

/** 지급 자료가 각 그림, 이름, 수량의 단일 출처다. */
export function PackContents({ product }: { product: CashProduct }) {
  return <ul className="pack-contents" aria-label="패키지 구성품">
    {product.grants.map(grant => <li key={grant.id}>
      <ShopGoodsArt id={grant.id} />
      <span>{CURRENCY[grant.id].name}</span>
      <b>{num(grant.amount)}{getLocale() === 'ko' && isTicket(grant.id) && <small>장</small>}</b>
    </li>)}
  </ul>;
}

export function PackCard({ product, unlocked, owned, onBuy, onOdds }: {
  product: CashProduct; unlocked: boolean; owned: boolean; onBuy: () => void; onOdds: () => void;
}) {
  const value = packValue(product.id);
  return <article tabIndex={-1} data-shop-product={product.id} aria-label={product.name} className={`shop-card pack-card ${product.id}`}>
    <div className="pack-display">
      <header><h3>{product.name}</h3>
        <span className="pack-multiplier" aria-label={`같은 값의 일반 기금 구매 대비 ${product.claim}배`}>
          <small>×</small> {product.claim}{getLocale() === 'ko' && <small>배</small>}
        </span>
      </header>
      <ShopPackArt id={product.id} />
    </div>
    <PackContents product={product} />
    <div className="pack-info">
      <details><summary>배수 계산</summary>
        <p>{value.lines.map(l => `${CURRENCY[l.id].name} ${num(l.amount)} → ${num(l.value)} 기금`).join(' + ')}</p>
        <p>내용물 {num(value.value)} 기금 ÷ 같은 가격의 기금 {num(value.base)} = {value.ratio.toFixed(1)}배</p>
      </details>
      <button className="shop-link" onClick={onOdds}>보급 확률 보기</button>
    </div>
    <div className="pack-buy">
      {!owned && <p className="pack-condition">{unlocked ? '기기당 한 번' : PACK_UNLOCK[product.id as keyof typeof PACK_UNLOCK]}</p>}
      {owned ? <span className="shop-owned">받음</span> :
        <button className="btn shop-price" disabled={!unlocked} onClick={onBuy}>
          {!unlocked && <Glyph name="lock" size={14} />}{priceLabel(product.priceKrw)}
        </button>}
    </div>
  </article>;
}

export function FundCard({ product, onBuy }: { product: CashProduct; onBuy: () => void }) {
  const total = fundTotal(product);
  const bonus = product.grants.filter(g => g.bonus).reduce((sum, g) => sum + g.amount, 0);
  return <article tabIndex={-1} data-shop-product={product.id} aria-label={product.name} className="shop-card fund-card">
    <div className="goods-display"><FundArt amount={total} /></div>
    <h3>{num(total)} <small>기금</small></h3>
    {bonus > 0 && <p>기본 {num(total - bonus)} + 덤 {num(bonus)}</p>}
    <button className="btn shop-price" onClick={onBuy}>{priceLabel(product.priceKrw)}</button>
  </article>;
}

export function ResourceCard({ item, remaining, onBuy, onOdds }: {
  item: PremiumItem; remaining: number; onBuy: () => void; onOdds: () => void;
}) {
  const [grant] = item.grants;
  return <article tabIndex={-1} data-shop-product={item.id} aria-label={item.name} className="shop-card resource-card">
    <div className={`goods-display goods-${grant.id}`}><ShopGoodsArt id={grant.id} large={grant.amount > 1} /></div>
    <h3>{item.name}</h3>
    {item.perDay
      ? <p>{remaining ? `오늘 ${remaining}번 더 살 수 있습니다.` : '자정에 다시 채워집니다.'}</p>
      : <>{grant.amount === 10 && <p>10장 묶음 10% 할인</p>}<button className="shop-link" onClick={onOdds}>보급 확률 보기</button></>}
    <button className="btn shop-price" disabled={!!item.perDay && remaining === 0} onClick={onBuy}>
      <Glyph name="token" size={15} />{num(item.price)} 기금
    </button>
  </article>;
}
