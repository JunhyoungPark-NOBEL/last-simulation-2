import { useContext, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { CHAPTERS } from '@lr/defense';
import { FAMILY_NAME } from '@lr/content';
import { CASH_PRODUCTS, num } from '@lr/meta';
import type { Family } from '@lr/sim-core';
import { familyStages, frontierStage, stageCleared } from '../codex';
import { chapterOpen, chapterStars, frontierLevel, selectedLevel, selectLevel } from '../defenseStore';
import { getMeta } from '../metaStore';
import { metaPort } from '../metaView';
import { shopEnabled } from '../pay';
import { OpenShop } from '../shopNavigation';
import { S, enterLobby, openCategories, openStages, selectStage, setTab } from '../session';
import { Crate } from './Crate';
import { FundArt } from './FundArt';
import { Glyph } from './Glyphs';
import { Icon } from './Icons';
import { ShopPackArt } from './ShopPackArt';
import { ScenarioArt } from './ScenarioArt';
import { Art } from './ItemArt';
import destroyArt from './lobby-pictures/destroy.webp';
import surviveArt from './lobby-pictures/survive.webp';
import emblem from './lobby-pictures/emblem.webp';
import './lobby.css';

const families: Family[] = ['bio', 'ai', 'war'];

export function Entry({ settings }: { settings: () => void }) {
  const [entering, setEntering] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function launch() {
    if (timer.current !== undefined) return;
    setEntering(true);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timer.current = window.setTimeout(enterLobby, reduce ? 90 : 840);
  }
  return <main className={'entry-screen' + (entering ? ' entering' : '')}>
    <div className="entry-window" aria-hidden="true">
      <img className="entry-earth" src={destroyArt} alt="" />
      <div className="entry-streaks">{Array.from({ length: 19 }, (_, i) =>
        <i key={i} style={{ '--ray': i } as CSSProperties} />)}</div>
    </div>
    <button className="icon-btn entry-settings" onClick={settings} aria-label="설정"><Icon name="settings" /></button>
    <div className="entry-copy">
      <img className="entry-mark" src={emblem} alt="" width="120" height="120" draggable="false" />
      <h1>라스트 시뮬레이션</h1>
      <button className="entry-launch" onClick={launch} disabled={entering} data-sfx="dive">
        <Icon name="play" size={18} /> 시뮬레이션 시작
      </button>
    </div>
  </main>;
}

function MarketButton({ label, art, onClick, alert = false }: { label: string; art: ReactNode; onClick: () => void; alert?: boolean }) {
  return <button className="lobby-market-button" onClick={onClick}>
    <span className="market-art" aria-hidden="true">{art}</span><strong>{label}</strong>
    {alert && <i className="rail-dot" aria-hidden="true" />}
  </button>;
}

export function LobbyHome() {
  const openShop = useContext(OpenShop);
  const shop = getMeta().shop;
  const port = metaPort();
  const loadout = port.loadout();
  const alerts = port.alerts();
  const packs = shopEnabled ? CASH_PRODUCTS.filter(p => p.kind === 'once' && shop.unlocked.includes(p.id) && !shop.owned[p.id]) : [];
  return <div className="lobby-hub">
    <div className="lobby-modes" aria-label="모드 선택">
      <button className="mode-poster destroy" onClick={() => openCategories('destroy')}>
        <img src={destroyArt} alt="" draggable="false" />
        <span className="poster-label"><Icon name="graph" /><b>멸망 시뮬레이션</b><Icon name="chevron" /></span>
      </button>
      <button className="mode-poster survive" onClick={() => openCategories('survive')}>
        <img src={surviveArt} alt="" draggable="false" />
        <span className="poster-label"><Icon name="shield" /><b>살아남기</b><Icon name="chevron" /></span>
      </button>
    </div>
    <nav className="lobby-market" aria-label="보급 및 상점">
      {packs.map(p => <MarketButton key={p.id} label={p.name} art={<ShopPackArt id={p.id} />}
        onClick={() => openShop('packs', p.id)} alert={shop.fresh.includes(p.id)} />)}
      <MarketButton label="보급 뽑기" art={<Crate state="idle" tier={3} tint="std" label="" code="" />}
        onClick={() => setTab('supply')} alert={alerts.supply} />
      {shopEnabled && <MarketButton label="상점" art={<FundArt amount={1200} />} onClick={() => openShop('funds')} />}
    </nav>
    <button className="lobby-armory" onClick={() => setTab('armory')}>
      <span className="loadout-grid" aria-hidden="true">{loadout.slots.map(slot =>
        <i key={slot.id} className={slot.item ? 'filled' : ''}>{slot.item
          ? <Art id={slot.item.defId} icon={slot.icon} size={30} /> : <Glyph name={slot.icon} size={22} />}</i>)}</span>
      <strong>아이템 장착</strong><small>전력 <b>{num(loadout.power)}</b></small>
      {alerts.armory && <i className="rail-dot" aria-hidden="true" />}
    </button>
  </div>;
}

export function LobbyCategories() {
  const survival = S.mode === 'survive';
  const cards = survival ? CHAPTERS.map(ch => {
    const stars = chapterStars(ch.n);
    return {
      id: ch.id, family: ch.family, name: ch.name, n: ch.n,
      count: stars.got, max: stars.max, locked: !chapterOpen(ch.n),
      choose: () => {
        const level = selectedLevel();
        const dest = level.chapter === ch.n ? level : frontierLevel(ch.n);
        if (dest) { selectLevel(dest.id); openStages('survive'); }
      },
    };
  }) : families.map(f => {
    const stages = familyStages(f);
    return {
      id: f, family: f, name: FAMILY_NAME[f], n: 0, count: stages.filter(s => stageCleared(s.id)).length, max: stages.length, locked: false,
      choose: () => {
        if (S.cfg.family !== f || !stages.some(s => s.id === S.cfg.stage)) selectStage((frontierStage(f) ?? stages[0]).id);
        openStages('destroy');
      },
    };
  });
  return <section className={'lobby-categories' + (survival ? ' survival' : '')}>
    <h1>{survival ? '장 선택' : '시나리오 선택'}</h1>
    <div className="category-grid">{cards.map(card => <button key={card.id} onClick={card.choose} className={'category-card f-' + card.family}>
      <ScenarioArt family={card.family} guard={survival} still />
      <span className="category-info">
        {survival && <small>{card.n}장</small>}
        <strong>{card.name}</strong>
        <span className="category-progress">{card.locked ? <><Icon name="lock" size={13} /> 잠김</> :
          <><Icon name={survival ? 'star' : 'flag'} size={14} /> {card.count}/{card.max}</>}</span>
      </span>
      <Icon name="chevron" size={18} />
    </button>)}</div>
  </section>;
}
