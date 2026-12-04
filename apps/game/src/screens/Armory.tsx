import { useContext, useEffect, useRef, useState } from 'react';
import { OpenShop } from '../shopNavigation';
import { shopEnabled } from '../pay';
import { DEFAULT_FACILITY_MODELS, FACILITY_MODELS, type FacilityModelId } from '@lr/defense';
import { CURRENCY, SLOT, num } from '@lr/meta';
import type { CostLine as Cost, EffectView, ItemFamily, ItemView, LeaderId, ScientistId, SlotId, SlotView } from '@lr/meta';
import { sfx } from '../audio';
import { CODEX_STORAGE_KEY } from '../codex';
import { vulnerabilityCollection } from '../vulnerabilityCollection';
import { VulnerabilityCollection } from '../components/VulnerabilityCollection';
import { selectedLevel } from '../defenseStore';
import { Glyph } from '../components/Glyphs';
import { Art } from '../components/ItemArt';
import { ITEM_ROLES, RoleMark, roleName } from '../components/ItemRole';
import { Icon } from '../components/Icons';
import { CostLine, FillBar, GradeChip, GradeFrame, ItemTile, LevelBar, StatDiff } from '../components/Loot';
import { CurrencyIcon } from '../components/ShopGoodsArt';
import { RewardList } from '../components/RewardList';
import { fieldTeam, metaPort } from '../metaView';
import type { FieldMember } from '../metaView';
import { setTab, useSession } from '../session';

/**
 * 강화 (장비 · 과학자 · 지도자).
 * 위: 지금 들고 나가는 것 — 장비 여섯 칸(양옆) · 지도자 · 출전 과학자 둘, 그리고 전력.
 *     출전 과학자를 고르지 않았으면 살아남기에서 고른 장의 기본 수호자가 '기본' 표시로 보인다.
 * 아래: 보관함. 칸을 누르면 정보 창에서 강화 · 장착(출전 · 임명) · 합성 · 별을 다룬다.
 * 창마다 주된 버튼은 하나이고, 잠금 · 분해는 장비 창 아래에 작게 둔다.
 * 화면의 진한 색은 등급 색뿐이다. 작은 점은 살펴볼 것(합성 · 별 · 더 좋은 장비)이 있다는 뜻이다.
 * 보관함 칸에는 합성 · 별 · 영입만 표시하고, 강화할 수 있다는 ▲ 은 위의 장착 칸에만 둔다.
 * 레벨의 수호자 자리가 하나면 출전 목록의 첫 사람만 나가고 둘째는 '대기'로 보인다 (방어선과 같은 규칙).
 */

type BagTab = ItemFamily | 'vulnerabilities';
const BAG_TABS: Array<{ id: BagTab; name: string }> = [
  { id: 'gear', name: '장비' },
  { id: 'scientist', name: '과학자' },
  { id: 'leader', name: '지도자' },
  { id: 'vulnerabilities', name: '취약점' },
];

const SCOPE: Record<EffectView['scope'], string> = { equipped: '장착', owned: '보유', deployed: '출전', leader: '지도자' };
const BASE_BY_SLOT: Partial<Record<SlotId, FacilityModelId>> = DEFAULT_FACILITY_MODELS;
type GearChoice = Pick<ItemView, 'uid' | 'name' | 'icon' | 'grade'> & {
  id: string; detail: string; caption: string; active: boolean; item?: ItemView;
};

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 숫자가 바뀌면 잠깐 동안 세어 올라간다 */
function useTween(target: number, ms = 650): number {
  const [v, setV] = useState(target);
  const shown = useRef(target);
  useEffect(() => {
    const a = shown.current;
    if (a === target) return;
    if (reduced()) {
      shown.current = target;
      setV(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number): void => {
      const k = Math.min(1, (now - t0) / ms);
      const val = Math.round(a + (target - a) * (1 - Math.pow(1 - k, 3)));
      shown.current = val;
      setV(val);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** Esc 로 닫기 */
function useEscape(onClose: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
}

/** 잠깐 보였다 사라지는 한 줄 */
function useToast(): [string, (t: string) => void] {
  const [text, setText] = useState('');
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = (t: string): void => {
    clearTimeout(timer.current);
    setText(t);
    timer.current = window.setTimeout(() => setText(''), 2600);
  };
  return [text, show];
}

/** 보관함 칸의 작은 표시: 합성 · 별 · 영입 */
function tileBadge(it: ItemView): string | undefined {
  if (it.family === 'gear') return it.canMerge ? '합성' : undefined;
  return it.canStar ? (it.owned ? '별' : '영입') : undefined;
}

function tileLabel(it: ItemView, benched = false): string {
  const head = `${it.gradeName} ${it.name}`;
  if (!it.owned) return `${head} · 아직 영입하지 않음 · 조각 ${it.shards?.have ?? 0}/${it.shards?.need ?? 0}`;
  const eq = it.equipped ? (it.family === 'gear' ? ' · 장착 중' : it.family === 'scientist' ? (benched ? ' · 대기' : ' · 출전') : ' · 지도자') : '';
  return `${head} · 레벨 ${it.level}${it.stars ? ` · 별 ${it.stars}개` : ''}${eq}${it.locked ? ' · 잠김' : ''}`;
}

const EQ_LABEL: Record<ItemFamily, string> = { gear: '장착', scientist: '출전', leader: '지도자' };

/** benched: 출전 목록에 있지만 이 레벨의 자리가 모자라 나가지 않는 과학자 */
function BagTile({ it, benched, onOpen }: { it: ItemView; benched: boolean; onOpen: (uid: string) => void }) {
  return (
    <ItemTile
      grade={it.grade}
      glyph={it.icon}
      art={it.defId}
      level={it.owned ? it.level : undefined}
      stars={it.owned ? (it.stars ?? undefined) : undefined}
      equipped={it.equipped}
      eqLabel={benched ? '대기' : EQ_LABEL[it.family]}
      statusIcon={benched ? 'waiting' : 'active'}
      locked={it.locked}
      shards={!it.owned ? it.shards : null}
      dim={!it.owned}
      badge={tileBadge(it)}
      label={tileLabel(it, benched)}
      onClick={() => onOpen(it.uid)}
    />
  );
}

export function Armory({ showCollection = false }: { showCollection?: boolean }) {
  useSession();
  const port = metaPort();
  const lo = port.loadout();
  const al = port.alerts();
  const [fam, setFam] = useState<BagTab>(showCollection ? 'vulnerabilities' : 'gear');
  const collectionTab = useRef<HTMLButtonElement>(null);
  const [collection, setCollection] = useState(() => vulnerabilityCollection());
  useEffect(() => {
    const sync = (e: StorageEvent): void => {
      if (e.key === CODEX_STORAGE_KEY || e.key === null) setCollection(vulnerabilityCollection());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const [sel, setSel] = useState<string | null>(null);
  const [gearSlot, setGearSlot] = useState<SlotId | null>(null);
  const loadoutPanel = useRef<HTMLElement>(null);
  const [sheet, setSheet] = useState<'mergeAll' | 'bonus' | null>(null);
  const [toast, showToast] = useToast();
  const power = useTween(lo.power);
  // 전력이 오르면 '+N' 이 잠깐 떠오른다
  const prev = useRef(lo.power);
  const [pop, setPop] = useState<{ n: number; k: number } | null>(null);
  useEffect(() => {
    const d = lo.power - prev.current;
    prev.current = lo.power;
    if (d > 0) setPop({ n: d, k: performance.now() });
  }, [lo.power]);

  const browsingCollection = fam === 'vulnerabilities';
  const items = fam === 'vulnerabilities' ? [] : port.items(fam);
  const team = fieldTeam(selectedLevel());
  const chosen = lo.guardians.some(Boolean);
  const benched = new Set(lo.guardians.slice(team.seats).map((g) => g?.uid));
  const mAll = fam === 'gear' ? port.mergeAllPlan() : null;
  const fieldRoles = ['respond', 'detect', 'block'] as const;
  const right = lo.slots.filter(s => !(s.id in DEFAULT_FACILITY_MODELS));
  const tabDot: Record<ItemFamily, boolean> = { gear: al.gear, scientist: al.scientist, leader: al.leader };
  const count =
    fam === 'gear' ? `장비 ${num(items.length)}개` : `${items.filter((i) => i.owned).length}/${items.length}명 영입`;
  // 모음 보상: 닿았는데 아직 받지 않은 것 (장비 몇 종 · 인물 몇 명)
  const colReady = port.collection().steps.filter((x) => x.reached && !x.claimed);

  function closeGearPicker(): void {
    const role = gearSlot;
    setGearSlot(null);
    requestAnimationFrame(() => loadoutPanel.current?.querySelector<HTMLButtonElement>(`[data-model-slot="${role}"] button`)?.focus({ preventScroll: true }));
  }

  function openCollection(): void {
    setFam('vulnerabilities');
    requestAnimationFrame(() => {
      collectionTab.current?.focus({ preventScroll: true });
      collectionTab.current?.scrollIntoView({ block: 'nearest' });
    });
  }

  function claimCol(): void {
    const r = port.claimCollection();
    if (!r.ok) {
      sfx('deny');
      showToast(r.reason);
      return;
    }
    sfx('coin');
    const sum = new Map<string, { name: string; n: number }>();
    for (const l of r.rewards) {
      const x = sum.get(l.id) ?? { name: l.name, n: 0 };
      x.n += l.amount;
      sum.set(l.id, x);
    }
    showToast(`수집 보상을 받았습니다 · ${[...sum.values()].map((x) => `${x.name} ${num(x.n)}`).join(' · ')}`);
  }

  function auto(): void {
    const r = port.autoEquip();
    if (!r.ok) {
      sfx('deny');
      showToast(r.reason);
      return;
    }
    if (r.changed.length) {
      sfx('place');
      showToast(`장비 ${r.changed.length}개를 장착했습니다.`);
    } else showToast(port.items('gear').length ? '지금 낀 장비가 가장 좋습니다.' : '아직 낄 장비가 없습니다.');
  }

  return (
    <div className={`arm${browsingCollection ? ' browsing-collection' : ''}`}>
      <section ref={loadoutPanel} className="arm-lo" aria-label="장착">
        <div className="arm-power">
          <button className="arm-power-btn" onClick={() => setSheet('bonus')} aria-label={`전력 ${num(lo.power)} · 효과 보기`} data-sfx="open">
            <small>전력</small>
            <b>{num(power)}</b>
            {pop && (
              <span key={pop.k} className="arm-pop" aria-hidden="true">+{num(pop.n)}</span>
            )}
          </button>
          <button className="arm-collection-count" onClick={openCollection} aria-controls="arm-bag-panel"
            aria-label={`취약점 ${collection.total}종 중 ${collection.collected}종 발견 · 카드 도감 보기`} data-sfx="open">
            <small>취약점</small>
            <span><b>{collection.collected}</b><span className="arm-collection-total">/{collection.total}</span></span>
          </button>
          <button className="arm-auto" onClick={auto} data-sfx="none">
            자동 장착
          </button>
        </div>
        <div className="arm-col" role="group" aria-label="전투 시설">
          {fieldRoles.map(role => {
            const slot = lo.slots.find(s => s.id === role)!;
            return <GearSlot key={role} s={slot} baseId={DEFAULT_FACILITY_MODELS[role]}
              onOpen={() => setGearSlot(role)} />;
          })}
        </div>
        <div className="arm-center">
          <LeaderCard it={lo.leader} onOpen={setSel} onEmpty={() => setFam('leader')} />
          <div className="arm-sci">
            {[0, 1].map((i) => {
              const g = lo.guardians[i];
              // 이 레벨의 자리보다 뒤에 있는 사람은 나가지 않는다
              if (g && i >= team.seats)
                return (
                  <div key={g.uid} className="arm-slot">
                    <ItemTile
                      grade={g.grade}
                      glyph={g.icon}
                      art={g.defId}
                      dim
                      equipped
                      eqLabel="대기"
                      badge={g.canStar ? '별' : undefined}
                      label={`${tileLabel(g, true)} · 이 레벨은 한 명만 나갑니다`}
                      onClick={() => setSel(g.uid)}
                    />
                    <small>{g.name}</small>
                  </div>
                );
              if (g)
                return (
                  <div key={g.uid} className="arm-slot">
                    <ItemTile
                      grade={g.grade}
                      glyph={g.icon}
                      art={g.defId}
                      level={g.level}
                      stars={g.stars ?? undefined}
                      badge={g.canStar ? '별' : g.canUp ? '▲' : undefined}
                      label={`출전 과학자 · ${tileLabel(g)}`}
                      onClick={() => setSel(g.uid)}
                    />
                    <small>{g.name}</small>
                  </div>
                );
              const d: FieldMember | undefined = chosen ? undefined : team.guardians[i];
              if (d)
                return (
                  <div key={`d-${d.id}`} className="arm-slot">
                    <ItemTile
                      grade={d.grade}
                      glyph={d.icon}
                      art={d.id}
                      dim={!d.owned}
                      equipped
                      eqLabel="기본"
                      label={`${team.chapter}장 기본 수호자 · ${d.name}${d.owned ? '' : ' · 아직 영입하지 않음'}`}
                      onClick={() => setSel(d.uid)}
                    />
                    <small>{d.name}</small>
                  </div>
                );
              return (
                <div key={`e-${i}`} className="arm-slot">
                  <button className="arm-empty" onClick={() => setFam('scientist')} aria-label="출전 과학자 칸 비어 있음">
                    <Glyph name="person" size={24} />
                  </button>
                  <small>출전</small>
                </div>
              );
            })}
          </div>
        </div>
        <div className="arm-col" role="group" aria-label="지원 장비">
          {right.map((s) => (
            <GearSlot key={s.id} s={s} onOpen={() => setGearSlot(s.id)} />
          ))}
        </div>
        <p className="arm-toast" aria-live="polite">
          {toast}
        </p>
      </section>

      <section className="arm-bag" aria-label="보관함">
        <div className="arm-bag-head">
          <div className="arm-tabs" role="tablist" aria-label="보관함 종류">
            {BAG_TABS.map((t, i) => (
              <button
                key={t.id}
                id={`arm-tab-${t.id}`}
                role="tab"
                aria-selected={t.id === fam}
                aria-controls="arm-bag-panel"
                tabIndex={t.id === fam ? 0 : -1}
                ref={t.id === 'vulnerabilities' ? collectionTab : undefined}
                className={t.id === fam ? 'on' : ''}
                onClick={() => t.id === 'vulnerabilities' ? openCollection() : setFam(t.id)}
                onKeyDown={e => {
                  const n = BAG_TABS.length;
                  const index = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
                  if (index === undefined) return;
                  e.preventDefault();
                  const target = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[index];
                  target?.focus();
                  target?.click();
                }}
              >
                {t.name}
                {t.id !== 'vulnerabilities' && tabDot[t.id] && <i className="arm-tab-dot" aria-hidden="true" />}
              </button>
            ))}
          </div>
          {!browsingCollection && <span className="arm-count">{count}</span>}
          {mAll && (
            <button className="btn arm-mall" onClick={() => setSheet('mergeAll')} data-sfx="open">
              한 번에 합성
            </button>
          )}
        </div>
        <div id="arm-bag-panel" role="tabpanel" aria-labelledby={`arm-tab-${fam}`}>
          {!browsingCollection && colReady.length > 0 && (
            <div className="arm-colrow">
              <span className="arm-colrow-t">
                <small>수집 보상 · {colReady.map((x) => x.rewards[0]?.reason ?? '').join(' · ')}</small>
                <RewardList inline lines={colReady.flatMap((x) => x.rewards)} title="받을 보상" />
              </span>
              <button className="btn" onClick={claimCol} data-sfx="none">받기</button>
            </div>
          )}
          {browsingCollection ? (
            <VulnerabilityCollection collection={collection} />
          ) : items.length > 0 ? (
            <div className="arm-grid" data-family={fam}>
              {items.map((it) => (
                <BagTile key={it.uid} it={it} benched={benched.has(it.uid)} onOpen={setSel} />
              ))}
            </div>
          ) : (
            <div className="arm-none">
              <p>아직 없습니다. 보급에서 얻을 수 있습니다.</p>
              <button className="btn" onClick={() => setTab('supply')}>
                <Icon name="crate" size={16} /> 보급으로
              </button>
            </div>
          )}
          {!browsingCollection && <details className="arm-role-key">
            <summary>아이템 기호</summary>
            <ul>{ITEM_ROLES.map(role => <li key={role}><RoleMark role={role}/>{roleName(role)}</li>)}</ul>
          </details>}
        </div>
      </section>

      {gearSlot && !sel && <GearPicker role={gearSlot} onClose={closeGearPicker} onInfo={setSel} onError={showToast} onSupply={() => { setGearSlot(null); setTab('supply'); }} />}
      {sel && <ItemSheet key={sel} uid={sel} onClose={() => setSel(null)} onToast={showToast} />}
      {sheet === 'mergeAll' && <MergeAllSheet onClose={() => setSheet(null)} onToast={showToast} />}
      {sheet === 'bonus' && <BonusSheet onClose={() => setSheet(null)} />}
    </div>
  );
}

function GearSlot({ s, baseId, onOpen }: { s: SlotView; baseId?: FacilityModelId; onOpen: () => void }) {
  const it = s.item;
  const label = it?.name ?? (baseId ? FACILITY_MODELS[baseId].name : s.name);
  return (
    <div className="arm-slot" data-model-slot={s.id}>
      {it ? (
        <ItemTile
          grade={it.grade}
          glyph={it.icon}
          art={it.defId}
          level={it.level}
          locked={it.locked}
          badge={!s.better && it.canUp ? '▲' : undefined}
          dot={s.better}
          label={`${s.name} 칸: ${tileLabel(it)}${s.better ? ' · 더 좋은 장비가 있음' : ''}`}
          onClick={onOpen}
        />
      ) : baseId ? (
        <button className="arm-empty arm-base-model" onClick={onOpen} aria-label={`${label} · 기본 시설`} data-sfx="open">
          <Art id={baseId} icon={s.icon} size={50} />
          <span>기본</span>
          {s.better && <i className="tile-dot" aria-hidden="true" />}
        </button>
      ) : (
        <button className="arm-empty" onClick={onOpen} aria-label={`${s.name} 칸 비어 있음${s.count ? ` · 낄 수 있는 장비 ${s.count}개` : ''}`}>
          <RoleMark role={s.id} size={24} />
          {s.better && <i className="tile-dot" aria-hidden="true" />}
        </button>
      )}
      <small className={baseId || it ? 'arm-model-name' : undefined}>{label}</small>
    </div>
  );
}

function GearPicker({ role, onClose, onInfo, onError, onSupply }: {
  role: SlotId; onClose: () => void; onInfo: (uid: string) => void; onError: (message: string) => void; onSupply: () => void;
}) {
  useEscape(onClose);
  const port = metaPort();
  const pieces = port.items('gear').filter(item => item.slot === role);
  const baseId = BASE_BY_SLOT[role];
  const deployed = pieces.find(item => item.equipped);
  const options: GearChoice[] = pieces.map(item => ({
    uid: item.uid, id: item.defId, name: item.name, detail: item.blurb, icon: item.icon,
    grade: item.grade, caption: `${item.gradeName} · Lv.${item.level}`, active: item.equipped, item,
  }));
  if (baseId) {
    const model = FACILITY_MODELS[baseId];
    const base: GearChoice = { uid: 'basic', id: baseId, name: model.name, detail: model.detail, icon: SLOT[role].icon,
      grade: 0, caption: '기본', active: !deployed };
    if (deployed) options.push(base);
    else options.unshift(base);
  }
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeButton.current?.focus({ preventScroll: true }); }, []);
  function choose(piece?: ItemView) {
    if (piece?.equipped) { onInfo(piece.uid); return; }
    const result = piece ? port.equip(piece.uid) : deployed ? port.unequip(deployed.uid) : undefined;
    if (!result) return;
    if (result.ok) { sfx('place'); onClose(); }
    else { sfx('deny'); onError(result.reason); onClose(); }
  }
  return <div className="scrim" onClick={onClose}>
    <section className="sheet sheet-center arm-sheet facility-picker" role="dialog" aria-modal="true"
      aria-label={`${SLOT[role].name} 선택`} onClick={e => e.stopPropagation()}>
      <header className="sheet-head">
        <h2 className="arm-role-heading"><RoleMark role={role}/>{SLOT[role].name}</h2>
        <button ref={closeButton} className="icon-btn" onClick={onClose} aria-label="닫기" data-back="close" data-sfx="close"><Icon name="close" /></button>
      </header>
      <div className="sheet-body">
        {options.map(({ uid, id, name, detail, icon, grade, caption, active, item }) => {
          const action = item?.equipped ? '상세' : active ? '' : '사용하기';
          return <div key={uid} data-equipment={uid} className={`model-option${active ? ' active' : ''}`}>
            <span className={`model-art gr-${grade}`}><Art id={id} icon={icon} size={56}/></span>
            <div className="model-info">
              <h3>{name}</h3>
              <p>{detail}</p>
              <small>{caption}{active && <> · 사용 중</>}</small>
            </div>
            {action && <button className="btn model-choose" onClick={() => choose(item)}>{action}</button>}
          </div>;
        })}
        {!options.length && <div className="arm-none">
          <p>아직 없습니다. 보급에서 얻을 수 있습니다.</p>
          <button className="btn" onClick={onSupply}><Icon name="crate" size={16}/> 보급으로</button>
        </div>}
      </div>
    </section>
  </div>;
}

function LeaderCard({ it, onOpen, onEmpty }: { it: ItemView | null; onOpen: (uid: string) => void; onEmpty: () => void }) {
  if (!it)
    return (
      <button className="arm-leader empty" onClick={onEmpty}>
        <span className="arm-leader-glyph">
          <Glyph name="seal" size={30} />
        </span>
        <span className="arm-leader-t">
          <b>지도자 없음</b>
          <small>보관함에서 고르세요</small>
        </span>
      </button>
    );
  return (
    <button className={`arm-leader gr-${it.grade}`} onClick={() => onOpen(it.uid)} aria-label={`지도자 · ${tileLabel(it)}`}>
      <span className="arm-leader-glyph">
        <Art id={it.defId} icon={it.icon} size={46} />
      </span>
      <span className="arm-leader-t">
        <GradeChip grade={it.grade} name={it.gradeName} />
        <b>{it.name}</b>
        {it.ability && <small>{it.ability.name}</small>}
      </span>
      <span className="arm-leader-lv">Lv.{it.level}</span>
    </button>
  );
}

/** 별 다섯 칸 (과학자 · 지도자) */
function StarLine({ n, max = 5 }: { n: number; max?: number }) {
  return (
    <span className="arm-starline" aria-label={`별 ${n}개`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < n ? 'on' : ''} />
      ))}
    </span>
  );
}

/** 돌려받는 재화 한 줄 */
function Refund({ lines, label }: { lines: Cost[]; label: string }) {
  if (!lines.length) return null;
  return (
    <p className="arm-refund">
      <small>{label}</small>
      {lines.map((c) => (
        <span key={c.currency} className="arm-refund-c" role="img" aria-label={`${c.name} ${num(c.need)}`} title={`${c.name} ${num(c.need)}`}>
          <CurrencyIcon id={c.currency} glyph={c.icon} size={14} />
          {num(c.need)}
        </span>
      ))}
    </p>
  );
}

function Effects({ it }: { it: ItemView }) {
  if (!it.effects.length) return null;
  const scoped = it.family === 'scientist';
  return (
    <ul className="arm-effects" aria-label="효과">
      {it.effects.map((e, i) => (
        <li key={`${i}-${e.text}`} className={e.active ? 'on' : ''}>
          <span className={`arm-eff-dot gr-${it.grade}`} aria-hidden="true" />
          <span>
            {scoped && <small className="arm-scope">{SCOPE[e.scope]}</small>}
            {e.text}
          </span>
          {!e.active && e.unlockLabel && <small>{e.unlockLabel}</small>}
        </li>
      ))}
    </ul>
  );
}

type Mode = 'info' | 'merge' | 'star' | 'dismantle';

/** 물건 정보: 강화 · 장착(출전 · 임명) · 합성 · 별. 합성 · 별 · 분해는 같은 창 안에서 넘어간다 */
function ItemSheet({ uid, onClose, onToast }: { uid: string; onClose: () => void; onToast: (t: string) => void }) {
  const openShop = useContext(OpenShop);
  const port = metaPort();
  const [mode, setMode] = useState<Mode>('info');
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const [bump, setBump] = useState<{ k: number; gain: number } | null>(null);
  const [merged, setMerged] = useState(0);
  useEscape(onClose);

  const it = port.item(uid);
  if (!it) return null;
  const gear = it.family === 'gear';
  const pv = it.owned ? port.previewUp(uid) : null;
  const plan = gear ? port.mergePlan(uid) : null;
  const star = gear ? null : port.previewStar(uid);
  const lo = port.loadout();

  const say = (text: string, bad = false): void => setMsg(text ? { text, bad } : null);
  const fail = (reason: string): void => {
    sfx('deny');
    say(reason, true);
  };

  function up(): void {
    if (!pv) return;
    const gain = pv.itemPower.to - pv.itemPower.from;
    const lv = it?.level ?? 0;
    const r = port.levelUp(uid);
    if (!r.ok) return fail(r.reason);
    sfx('upgrade', { pitch: 1 + Math.min(0.3, lv / 200) });
    say('');
    setBump({ k: performance.now(), gain });
  }

  /** 장착 · 해제 (장비) · 출전 (과학자, 둘까지) · 임명 (지도자) */
  function toggle(): void {
    if (!it) return;
    if (it.family === 'gear') {
      const r = it.equipped ? port.unequip(uid) : port.equip(uid);
      if (!r.ok) return fail(r.reason);
      sfx(it.equipped ? 'back' : 'place');
      return say('');
    }
    if (it.family === 'scientist') {
      const id = it.defId as ScientistId;
      const team = fieldTeam(selectedLevel());
      const mine = lo.guardians.filter((g): g is ItemView => !!g).map((g) => g.defId as ScientistId);
      // 아직 고른 사람이 없으면 지금 나가는 기본 수호자(영입한 사람)를 이어서 둔다
      const cur = mine.length ? mine : team.guardians.filter((m) => m.owned).map((m) => m.id);
      const rest = cur.filter((x) => x !== id);
      // 방어선은 목록 앞에서부터 레벨의 자리 수만큼 내보낸다: 새로 고른 사람을 맨 앞에 둔다
      const next = it.equipped ? rest : [id, ...rest].slice(0, 2);
      // 이 레벨에서 나가다가 못 나가게 된 사람
      const out = it.equipped ? undefined : team.guardians.find((m) => !next.slice(0, team.seats).includes(m.id));
      const r = port.setGuardians(next);
      if (!r.ok) return fail(r.reason);
      sfx(it.equipped ? 'back' : 'place');
      return say(it.equipped ? '출전에서 뺐습니다.' : out ? `${out.name} 대신 출전합니다.` : '출전합니다.');
    }
    const r = port.setLeader(it.equipped ? null : (it.defId as LeaderId));
    if (!r.ok) return fail(r.reason);
    sfx(it.equipped ? 'back' : 'place');
    say(it.equipped ? '해임했습니다.' : '지도자로 임명했습니다.');
  }

  function doMerge(): void {
    const r = port.merge(uid);
    if (!r.ok) return fail(r.reason);
    sfx('merge');
    setMerged((m) => m + 1);
    setMode('info');
    say(`${plan?.result.gradeName ?? ''} 등급이 됐습니다.`);
  }

  function doStar(): void {
    if (!it) return;
    const r = port.starUp(uid);
    if (!r.ok) return fail(r.reason);
    sfx(r.recruited ? 'win' : 'upgrade');
    setMerged((m) => m + 1);
    setMode('info');
    say(r.recruited ? (it.family === 'scientist' ? '영입했습니다. 이제 출전할 수 있습니다.' : '영입했습니다. 이제 지도자로 임명할 수 있습니다.') : `별이 ${r.stars}개가 됐습니다.`);
  }

  function lock(): void {
    if (!it) return;
    const r = port.setLock(uid, !it.locked);
    if (!r.ok) return fail(r.reason);
    sfx('tap');
    say(it.locked ? '잠금을 풀었습니다.' : '잠갔습니다. 합성 재료와 분해에서 빠집니다.');
  }

  function doDismantle(): void {
    if (!it) return;
    const r = port.dismantle(uid);
    if (!r.ok) return fail(r.reason);
    sfx('merge', { pitch: 0.8 });
    onClose();
    const got = r.refund.map((c) => `${CURRENCY[c.currency]?.name ?? ''} ${num(c.amount)}`).join(' · ');
    onToast(got ? `분해했습니다 · ${got}` : '분해했습니다.');
  }

  // 합성 · 별 · 분해 창에도 무엇을 다루는지 이름을 적는다
  const title =
    mode === 'merge'
      ? `${it.name} 합성`
      : mode === 'star'
        ? `${it.name} ${it.owned ? '별 올리기' : '영입'}`
        : mode === 'dismantle'
          ? `${it.name} 분해`
          : it.name;
  const mats = plan ? plan.fodder.filter((f): f is ItemView => !!f) : [];
  const matText =
    mats.length === 2 && mats[0].name === mats[1].name ? `${mats[0].name} 2개` : mats.map((f) => f.name).join(' · ');
  const back = (
    <button className="icon-btn" onClick={() => (say(''), setMode('info'))} aria-label="정보로 돌아가기" data-sfx="back" data-back="step">
      <span className="flip-x">
        <Icon name="chevron" />
      </span>
    </button>
  );

  return (
    <div className="scrim" onClick={onClose}>
      <section className={`sheet sheet-center arm-sheet m-${mode} gr-${it.grade}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          {mode !== 'info' ? back : null}
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기" data-sfx="close" data-back="close">
            <Icon name="close" />
          </button>
        </header>

        {mode === 'info' && (
          <div className="sheet-body arm-info">
            {/* 휴대폰 가로에서는 두 덩이가 나란히 선다: 왼쪽은 무엇인지, 오른쪽은 무엇을 할지 */}
            <div className="arm-info-a">
              <div className="arm-hero">
                <span key={merged} className={`arm-big gr-${it.grade}${merged ? ' merged' : ''}${it.owned ? '' : ' dim'}`}>
                  <Art id={it.defId} icon={it.icon} size={88} />
                  <GradeFrame grade={it.grade} />
                  {bump && <i key={bump.k} className="arm-flash" aria-hidden="true" />}
                </span>
                <div className="arm-hero-t">
                  <span className="arm-hero-row">
                    <GradeChip grade={it.grade} name={it.gradeName} />
                    {it.stars !== null && it.owned && <StarLine n={it.stars} max={it.maxStars ?? 5} />}
                  </span>
                  <small>{it.kind}{it.family === 'gear' && ' · 살아남기 모든 장에서 사용'}</small>
                  <p>{it.blurb}</p>
                </div>
              </div>

              {it.owned && <LevelBar level={it.level} max={it.maxLevel} />}

              {it.owned && (
                <div className="arm-stats">
                  <StatDiff label={it.main.label} from={it.main.text} to={pv && !pv.maxed ? pv.stats[0]?.toText : undefined} />
                  <StatDiff label="전력" from={pv ? pv.itemPower.from : it.power} to={pv && !pv.maxed ? pv.itemPower.to : undefined} />
                </div>
              )}

              {it.ability && (
                <p className="arm-ability">
                  <b>{it.ability.name}</b> {it.ability.desc}
                </p>
              )}
            </div>

            <div className="arm-info-b">
              <Effects it={it} />

              {it.shards && (
                <FillBar
                  text={
                    <>
                      {it.shards.have >= it.shards.need ? (
                        <>
                          조각 <b>{num(it.shards.have)}</b>개 · {it.owned ? '별을 올릴 수 있습니다' : '영입할 수 있습니다'}
                        </>
                      ) : (
                        <>
                          {it.owned ? '다음 별까지' : '영입까지'} 조각 <b>{num(it.shards.have)}</b>/{num(it.shards.need)}
                        </>
                      )}
                    </>
                  }
                  have={it.shards.have}
                  need={it.shards.need}
                  tone={it.canStar ? 'ready' : undefined}
                />
              )}

              {pv && !pv.maxed && (
                <div className="arm-costs">
                  {pv.cost.map((c) => (
                    <CostLine key={c.currency} id={c.currency} glyph={c.icon} name={c.name} need={c.need} have={c.have} />
                  ))}
                  {pv.cost.some(c => c.currency === 'notes' && c.have < c.need) && <small>연구 노트는 멸망 설계에서 받습니다.</small>}
                  {shopEnabled && pv.cost.some(c => c.have < c.need) && <button className="shop-link" onClick={() => openShop('materials', undefined, 'dialog')}>재료 사기</button>}
                </div>
              )}
              <p className={`arm-msg${msg?.bad ? ' bad' : ''}`} aria-live="polite">
                {msg?.text ?? (pv?.maxed ? pv.block : '')}
              </p>

              <div className="arm-actions">
                {it.owned ? (
                  <>
                    <button className="btn" onClick={toggle} data-sfx="none">
                      {it.family === 'gear' ? (it.equipped ? '해제' : '장착') : it.family === 'scientist' ? (it.equipped ? '출전 해제' : '출전') : it.equipped ? '해임' : '임명'}
                    </button>
                    {gear && plan && it.grade < 5 && (
                      <button className={`btn${it.canMerge ? ' arm-can' : ''}`} onClick={() => (say(''), setMode('merge'))} data-sfx="open">
                        합성
                      </button>
                    )}
                    {!gear && star && !(it.stars !== null && it.maxStars !== null && it.stars >= it.maxStars) && (
                      <button className={`btn${it.canStar ? ' arm-can' : ''}`} onClick={() => (say(''), setMode('star'))} data-sfx="open">
                        별 올리기
                      </button>
                    )}
                    <button className="btn primary arm-up" onClick={up} disabled={!pv || pv.maxed || !!pv.block} data-sfx="none">
                      강화
                      {bump && bump.gain > 0 && (
                        <span key={bump.k} className="arm-up-pop" aria-hidden="true">
                          전력 +{num(bump.gain)}
                        </span>
                      )}
                    </button>
                  </>
                ) : (
                  <button className="btn primary" onClick={doStar} disabled={!it.canStar} data-sfx="none">
                    영입
                  </button>
                )}
              </div>

              {gear && (
                <div className="arm-sub">
                  <button className={`arm-sub-btn${it.locked ? ' on' : ''}`} onClick={lock} aria-pressed={it.locked} data-sfx="none">
                    <Icon name="lock" size={14} /> {it.locked ? '잠금 풀기' : '잠그기'}
                  </button>
                  <button className="arm-sub-btn" onClick={() => (say(''), setMode('dismantle'))} data-sfx="open">
                    분해
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {mode === 'merge' && plan && (
          <div className="sheet-body arm-merge">
            <div className="arm-mrow">
              <ItemTile grade={plan.target.grade} glyph={plan.target.icon} art={plan.target.defId} level={plan.target.level} label={`합성할 장비 · ${tileLabel(plan.target)}`} />
              {plan.fodder.map((f, i) => (
                <span key={i} className="arm-mplus">
                  <Icon name="plus" size={14} />
                  {f ? (
                    <ItemTile grade={f.grade} glyph={f.icon} art={f.defId} level={f.level} label={`재료 · ${tileLabel(f)}`} />
                  ) : (
                    <span className="arm-empty small" aria-label="재료 칸 비어 있음">
                      <Glyph name={plan.target.icon} size={20} />
                    </span>
                  )}
                </span>
              ))}
              <span className="arm-marrow" aria-hidden="true">
                <Icon name="next" size={18} />
              </span>
              <ItemTile grade={plan.result.grade} glyph={plan.target.icon} art={plan.target.defId} label={`결과 · ${plan.result.gradeName} ${plan.target.name}`} />
            </div>
            {mats.length > 0 && (
              <p className="arm-mname">
                <small>재료</small> {matText}
              </p>
            )}
            <p className="arm-mnote">{plan.ruleText}</p>
            <div className="arm-stats">
              <StatDiff label="등급" from={plan.target.gradeName} to={plan.result.gradeName} />
              <StatDiff label="최대 레벨" from={plan.result.maxLevel.from} to={plan.result.maxLevel.to} />
              <StatDiff label={plan.result.main.label} from={plan.result.main.fromText} to={plan.result.main.toText} />
              <StatDiff label="전력" from={plan.itemPower.from} to={plan.itemPower.to} />
            </div>
            {plan.result.unlock && (
              <p className="arm-unlock">
                <Icon name="spark" size={14} /> 새 효과 · {plan.result.unlock.text}
              </p>
            )}
            <Refund lines={plan.refund} label="재료에 들인 재화를 돌려받습니다" />
            <p className={`arm-msg${plan.block || msg?.bad ? ' bad' : ''}`}>{plan.block ?? msg?.text ?? ''}</p>
            <div className="arm-actions">
              <button className="btn" onClick={() => setMode('info')} data-sfx="back">
                돌아가기
              </button>
              <button className="btn primary" onClick={doMerge} disabled={!!plan.block} data-sfx="none">
                합성
              </button>
            </div>
          </div>
        )}

        {mode === 'star' && star && (
          <div className="sheet-body arm-merge">
            <div className="arm-star-head">
              <span className={`arm-big gr-${it.grade}${it.owned ? '' : ' dim'}`}>
                <Art id={it.defId} icon={it.icon} size={64} />
                <GradeFrame grade={it.grade} />
              </span>
              <div className="arm-star-to">
                <StarLine n={star.stars.from} />
                <span className="arm-marrow" aria-hidden="true">
                  <Icon name="next" size={16} />
                </span>
                <StarLine n={star.stars.to} />
              </div>
            </div>
            <FillBar
              text={
                <>
                  조각 <b>{num(Math.min(star.shards.have, star.shards.need))}</b>/{num(star.shards.need)}
                  {star.shards.have > star.shards.need && <small> · 남는 조각 {num(star.shards.have - star.shards.need)}</small>}
                </>
              }
              have={star.shards.have}
              need={star.shards.need}
              tone={star.block ? undefined : 'ready'}
            />
            {/* 영입할 때는 바뀌기 전이 없으니 받을 값만 적는다 */}
            <div className="arm-stats">
              {star.stats.map((st) =>
                star.recruit ? (
                  <StatDiff key={st.label} label={st.label} from={st.toText} />
                ) : (
                  <StatDiff key={st.label} label={st.label} from={st.fromText} to={st.toText} />
                ),
              )}
              {star.recruit ? (
                <StatDiff label="최대 레벨" from={star.maxLevel.to} />
              ) : (
                <StatDiff label="최대 레벨" from={star.maxLevel.from} to={star.maxLevel.to} />
              )}
            </div>
            {star.unlock && (
              <p className="arm-unlock">
                <Icon name="spark" size={14} /> 새 효과 · {star.unlock.text}
              </p>
            )}
            <p className={`arm-msg${star.block || msg?.bad ? ' bad' : ''}`}>{star.block ?? msg?.text ?? ''}</p>
            <div className="arm-actions">
              <button className="btn" onClick={() => setMode('info')} data-sfx="back">
                돌아가기
              </button>
              <button className="btn primary" onClick={doStar} disabled={!!star.block} data-sfx="none">
                {star.recruit ? '영입' : '별 올리기'}
              </button>
            </div>
          </div>
        )}

        {mode === 'dismantle' && gear && <DismantleView it={it} msg={msg} onBack={() => setMode('info')} onGo={doDismantle} />}
      </section>
    </div>
  );
}

function DismantleView({ it, msg, onBack, onGo }: { it: ItemView; msg: { text: string; bad: boolean } | null; onBack: () => void; onGo: () => void }) {
  const p = metaPort().dismantlePlan(it.uid);
  return (
    <div className="sheet-body arm-merge">
      <div className="arm-mrow">
        <ItemTile grade={it.grade} glyph={it.icon} art={it.defId} level={it.level} label={tileLabel(it)} />
      </div>
      <p className="arm-mname">
        <GradeChip grade={it.grade} name={it.gradeName} /> {it.name}
      </p>
      <p className="arm-mnote">분해한 장비는 되돌릴 수 없습니다.</p>
      <Refund lines={p.refund} label="돌려받는 것" />
      <p className={`arm-msg${p.block || msg?.bad ? ' bad' : ''}`}>{p.block ?? msg?.text ?? ''}</p>
      <div className="arm-actions">
        <button className="btn" onClick={onBack} data-sfx="back">
          취소
        </button>
        <button className="btn arm-danger" onClick={onGo} disabled={!!p.block} data-sfx="none">
          분해
        </button>
      </div>
    </div>
  );
}

/** 한 번에 합성: 일반 · 고급 · 희귀의 같은 장비 셋을 모두 합친다. 무엇이 되는지 먼저 보인다 */
function MergeAllSheet({ onClose, onToast }: { onClose: () => void; onToast: (t: string) => void }) {
  const port = metaPort();
  const [msg, setMsg] = useState('');
  useEscape(onClose);
  const plan = port.mergeAllPlan();
  function go(): void {
    const r = port.mergeAll();
    if (!r.ok) {
      sfx('deny');
      setMsg(r.reason);
      return;
    }
    sfx('merge');
    onClose();
    onToast(`${r.merged.length}번 합성했습니다.`);
  }
  return (
    <div className="scrim" onClick={onClose}>
      <section className="sheet sheet-center arm-sheet" role="dialog" aria-modal="true" aria-label="한 번에 합성" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2>한 번에 합성</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기" data-sfx="close" data-back="close">
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-body arm-merge">
          {plan ? (
            <>
              <p className="arm-mnote">
                같은 장비 셋을 모아 한 등급씩 올립니다. 영웅부터는 하나씩 합성합니다.
                <br />
                <small>잠근 장비와 장착한 장비는 재료로 쓰지 않습니다.</small>
              </p>
              <div className="arm-mall-grid" aria-label={`합성 ${plan.count}번의 결과`}>
                {plan.results.map((v) => (
                  <ItemTile key={v.uid} grade={v.grade} glyph={v.icon} art={v.defId} level={v.level} label={tileLabel(v)} />
                ))}
              </div>
              <Refund lines={plan.refund} label="돌려받는 것" />
            </>
          ) : (
            <p className="arm-mnote">지금 한꺼번에 합성할 장비가 없습니다.</p>
          )}
          <p className="arm-msg bad">{msg}</p>
          <div className="arm-actions">
            <button className="btn" onClick={onClose} data-sfx="back">
              취소
            </button>
            <button className="btn primary" onClick={go} disabled={!plan} data-sfx="none">
              {plan ? `합성 ${plan.count}번` : '합성'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/** 전력을 누르면: 지금 방어선에 들어가는 효과 */
function BonusSheet({ onClose }: { onClose: () => void }) {
  const lo = metaPort().loadout();
  useEscape(onClose);
  return (
    <div className="scrim" onClick={onClose}>
      <section className="sheet sheet-center arm-sheet" role="dialog" aria-modal="true" aria-label="살아남기 효과" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2>살아남기 효과</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기" data-sfx="close" data-back="close">
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-body">
          {lo.lines.length ? (
            <ul className="arm-bonus">
              {lo.lines.map((l) => (
                <li key={l.key}>
                  <span>{l.label}</span>
                  <b>{l.text}</b>
                  {l.capped && <small>최대</small>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="arm-mnote">아직 효과가 없습니다. 장비를 끼거나 인물을 영입하면 생깁니다.</p>
          )}
        </div>
      </section>
    </div>
  );
}
