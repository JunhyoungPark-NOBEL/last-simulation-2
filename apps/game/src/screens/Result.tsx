import { useEffect, useRef, useState } from 'react';
import { CARD_NAME, cardForDiscovery } from '@lr/defense';
import { BAND_LABEL, measure } from '@lr/sim-core';
import type { HistoryPoint, World } from '@lr/sim-core';
import {
  CAT_NAME,
  END_REASON,
  FAMILY_NAME,
  OUTCOME_DESC,
  OUTCOME_NAME,
  PREP_ORDER,
  aiResultLine,
  aiResultNote,
  content,
  discoveryView,
  goalText,
  historyLegend,
  nextLine,
  nodeName,
  resultLine,
  scorePartHint,
  scorePartName,
  withJosa,
} from '@lr/content';
import { sfx } from '../audio';
import { bandRank, familyStages, knowledge, prepUnlocked, retryInsight, stageRecord, stageUnlocked } from '../codex';
import { dateOf, people } from '../fmt';
import { Icon } from '../components/Icons';
import { RewardList } from '../components/RewardList';
import { PackUnlockLine } from './Shop';
import { Typewriter } from '../components/Speech';
import { isForfeit } from '../metaStore';
import { S, again, nextDifficulty, nextStage, resultStinger, toSetup } from '../session';

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const fmt = (n: number): string => Math.round(n).toLocaleString('ko-KR');

/**
 * 사망 원인을 나눈 한 줄. 사망이 적거나 원인이 하나뿐이면 null.
 * 1% 미만인 원인도 빼지 않고 '1% 미만'으로 적는다 (핵이 쓰인 판에서 핵폭발이 줄에서 빠지지 않게)
 */
function deathCauses(w: World): string | null {
  const f = w.cfg.family;
  let disease = 0;
  let collapse = 0;
  let strike = 0;
  for (const r of w.regions) {
    disease += r.deadDisease;
    collapse += r.deadCollapse;
    strike += r.deadStrike;
  }
  const total = disease + collapse + strike;
  if (total < w.stats.pop0 * 0.001) return null;
  const shares: [string, number][] = [
    [f === 'war' ? '기근과 붕괴' : '기반 붕괴', collapse],
    [f === 'war' ? '핵폭발' : 'AI 공격', strike],
    ['감염병', disease],
  ];
  const shown = shares
    .filter(([, n]) => n >= 1)
    .map(([name, n]): [string, number] => [name, (n / total) * 100])
    .sort((a, b) => b[1] - a[1]);
  if (shown.length < 2) return null;
  // 다른 원인이 함께 보이므로 가장 큰 몫은 반올림해도 99%에서 멈춘다
  return shown.map(([name, p], i) => (p < 1 ? `${name} 1% 미만` : `${name} ${i === 0 ? Math.min(99, Math.round(p)) : Math.round(p)}%`)).join(' · ');
}

/** 경과 그래프: 면 · 실선 · 점선 (갈래마다 뜻이 다르다) */
function Timeline({ w }: { w: World }) {
  const history = w.history;
  const W = 640;
  const H = 132;
  if (history.length < 2) return null;
  const f = w.cfg.family;
  const pop0 = w.stats.pop0;
  const tMax = history[history.length - 1].t || 1;
  const aMax = Math.max(1, ...history.map((h) => h.active));
  const area = (h: HistoryPoint): number =>
    f === 'ai' ? (h.fam?.[0] ?? 0) : f === 'war' ? (h.fam?.[0] ?? 0) / 100 : h.active / aMax;
  const solid = (h: HistoryPoint): number => (f === 'ai' ? (h.fam?.[2] ?? 0) / 100 : h.alive / pop0);
  const x = (t: number): number => (t / tMax) * W;
  const line = (g: (h: HistoryPoint) => number): string =>
    history.map((h, i) => `${i === 0 ? 'M' : 'L'}${x(h.t).toFixed(1)},${(H - clamp01(g(h)) * (H - 8) - 4).toFixed(1)}`).join(' ');
  const [a, s, d] = historyLegend(f);
  return (
    <figure className="r2-graph">
      <svg className="timeline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`경과 그래프: ${a}, ${s}, ${d}`}>
        <path d={`${line(area)} L${W},${H} L0,${H} Z`} className={`tl-active f-${f}`} />
        <path d={line(solid)} className="tl-alive" />
        <path d={line((h) => h.civ / 100)} className="tl-civ" />
      </svg>
      <figcaption className="tl-key">
        <span className={`k-active f-${f}`}>{a}</span>
        <span className="k-alive">{s}</span>
        <span className="k-civ">{d}</span>
      </figcaption>
    </figure>
  );
}

/** 숫자가 목표값까지 부드럽게 오른다 */
function useTween(target: number, ms = 360): number {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const a = from.current;
    if (a === target) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (): void => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const cur = a + (target - a) * e;
      setV(cur);
      from.current = cur;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 결과 화면 (기획서 10 §3):
 *  ① 결말과 카산드라의 한마디 → ② 다섯 항목이 하나씩 '딸깍' 더해진다 → ③ 등급 도장
 *  → ④ 최고 기록과 갱신 폭 → ⑤ 다음 등급까지 → ⑥ 준비도별 배지와 다음 스테이지
 */
export function Result() {
  const w = S.world;
  const v = S.verdict;
  const rr = S.record;
  const parts = v?.parts ?? [];
  const [k, setK] = useState(() => (reduced() ? parts.length : 0));
  const done = k >= parts.length;
  const [open, setOpen] = useState<string | null>(null);

  // 점수를 하나씩 더한다. 누르면 바로 끝까지
  useEffect(() => {
    if (!v) return;
    resultStinger(v);
  }, [v]);
  useEffect(() => {
    if (!v || done) return;
    const id = setTimeout(() => {
      const p = parts[k];
      sfx('tap', { pitch: 1 + k * 0.12, gain: p && p.value < 0 ? 0.5 : 0.9 });
      setK(k + 1);
    }, k === 0 ? 900 : 420);
    return () => clearTimeout(id);
  }, [k, done, v, parts]);
  const newBest = !!rr && !!v && (!rr.prev || v.score > rr.prev.score);
  const bandUp = !!rr && !!v && (!rr.prev || bandRank(v.band) > bandRank(rr.prev.band));
  useEffect(() => {
    if (!done || !v) return;
    sfx('star');
    if (bandUp && v.cleared) {
      const id = setTimeout(() => sfx('win'), 260);
      return () => clearTimeout(id);
    }
  }, [done]);

  const sum = parts.slice(0, k).reduce((s, p) => s + p.value, 0);
  const shown = useTween(done && v ? v.score : Math.max(0, sum));
  if (!w || !v) return null;

  const f = w.cfg.family;
  const stage = content.stages.find((s) => s.id === w.cfg.stage) ?? null;
  const prep = content.preps[w.cfg.prep];
  const retryBonus = stage ? retryInsight(stage.id, w.cfg.prep) : 0;
  const nextSt = stage ? familyStages(stage.family).find((s) => s.order === stage.order + 1) : undefined;
  const canNext = !!nextSt && stageUnlocked(nextSt.id);
  const canAdvance = canNext || !!rr?.unlockedPrep;
  const fresh = new Set(S.fresh);
  const found = Object.keys(w.found)
    .map((id) => discoveryView(content, id))
    .sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || b.reward - a.reward);
  const freshCount = found.filter((d) => fresh.has(d.id)).length;
  const evidence = knowledge().evidence;
  const insight = new Map(w.log.filter(e => e.code === 'discovery').map(e => [String(e.args.id), Number(e.args.reward)]));
  const creep = f === 'ai' && w.ai?.revealed ? 0.5 : 0;
  // 반역의 결행 스테이지를 싸우지 않고 넘겨받아 끝냈으면 제목은 끝의 상태(영구 종속), 판정 기준은 한 줄로 덧붙인다
  const note = f === 'ai' ? aiResultNote(content, w, v) : null;
  const head = note ? measure(w, content).outcome : v.outcome;
  const line = f === 'ai' ? aiResultLine(content, w, v) : resultLine(w, v);
  const causes = deathCauses(w);
  const skip = (): void => {
    if (!done) setK(parts.length);
  };

  return (
    <div className={`result r2 f-${f}`}>
      <div className="r2-top">
        <section className="r2-outcome">
          <span className="eyebrow">
            {stage ? `${FAMILY_NAME[stage.family]} ${stage.order} 「${stage.title}」` : FAMILY_NAME[f]} · {prep.name}
          </span>
          <h1>{OUTCOME_NAME[head]}</h1>
          <p className="r2-desc">{OUTCOME_DESC[head]}</p>
          {note && <p className="r2-desc">{note}</p>}
          <span className={`stamp${v.cleared ? ' ok' : ''}`}>
            {v.cleared && <Icon name="check" size={14} />}
            {v.cleared ? '목표 달성' : `목표 · ${goalText(v.goal)}`}
          </span>
          <div className="r2-cass">
            <b>카산드라</b>
            <Typewriter text={line} creep={creep} />
          </div>
          <p className="r2-end dim">
            {dateOf(v.tick)} · {END_REASON[v.reason === 'running' ? 'called' : v.reason]} · 사망 {people(w.stats.dead)}
          </p>
          {causes && <p className="r2-end dim">사망 원인 · {causes}</p>}
        </section>

        <section className="r2-score" onClick={skip} aria-live="polite">
          <ol className="r2-parts">
            {parts.map((p, i) => (
              <li key={p.key} className={`${i < k ? 'on' : ''}${p.value < 0 ? ' neg' : ''}`} title={scorePartHint(p.key, f)}>
                <span className="r2-pname">
                  {scorePartName(p.key, f)}
                  {p.note && <small>{p.note}</small>}
                </span>
                {p.max > 0 && (
                  <span className="r2-bar" aria-hidden="true">
                    <i style={{ width: `${i < k ? clamp01(p.value / p.max) * 100 : 0}%` }} />
                  </span>
                )}
                <b className="r2-pval">
                  {p.value < 0 ? '−' : ''}
                  {fmt(Math.abs(p.value))}
                  {p.max > 0 && <small>/{fmt(p.max)}</small>}
                </b>
              </li>
            ))}
          </ol>
          <div className="r2-total">
            <div>
              <small>달성 점수</small>
              <b>{fmt(shown)}</b>
              <small className="r2-of">/ 10,000</small>
            </div>
            <div className={`grade g-${v.band}${done ? ' in' : ' wait'}`} aria-label={`등급 ${BAND_LABEL[v.band]}`}>
              {done ? BAND_LABEL[v.band] : ''}
            </div>
          </div>
          {done && (
            <div className="r2-after">
              {/* 받은 보상은 등급 바로 아래에 (까닭이 여럿이면 더한 한 줄, 「자세히」로 편다) */}
              <RewardList lines={S.rewards} title="받은 보상" />
              <PackUnlockLine rewards={S.rewards} />
              {stage && isForfeit(v) && <p className="rwd-none">D등급에서 판정을 받으면 판 보상이 없습니다.</p>}
              <p className="r2-next">{nextLine(v)}</p>
              {retryBonus > 0 && <p className="r2-unlock"><Icon name="replay" size={14} /> 이 난이도에서 다시 도전하면 시작 통찰을 {retryBonus}점 더 받습니다.</p>}
              <p className="r2-best">
                {!rr || !rr.prev ? (
                  <>이 난이도의 첫 기록입니다.</>
                ) : newBest ? (
                  <>
                    <Icon name="spark" size={14} /> 새 최고 기록 · 이전 {fmt(rr.prev.score)}점에서 <b>+{fmt(v.score - rr.prev.score)}</b>
                  </>
                ) : (
                  <>최고 기록 {fmt(rr.prev.score)}점 ({BAND_LABEL[rr.prev.band]})</>
                )}
              </p>
              {stage && (
                <div className="r2-preps" aria-label="세계 준비도별 최고 등급">
                  {PREP_ORDER.map((p) => {
                    const rec = stageRecord(stage.id, p);
                    return (
                      <span key={p} className={`r2-prep${p === w.cfg.prep ? ' cur' : ''}${rec?.cleared ? ' ok' : ''}`} title={content.preps[p].name}>
                        <small>{content.preps[p].name}</small>
                        <b className={rec ? `b-${rec.band}` : ''}>{rec ? BAND_LABEL[rec.band] : prepUnlocked(stage.id, p) ? '도전 가능' : '잠김'}</b>
                      </span>
                    );
                  })}
                </div>
              )}
              {rr?.unlockedPrep && (
                <p className="r2-unlock"><Icon name="spark" size={14} /> 이 스테이지의 다음 난이도 「{content.preps[rr.unlockedPrep].name}」가 열렸습니다.</p>
              )}
              {rr?.unlocked && nextSt && (
                <p className="r2-unlock">
                  <Icon name="spark" size={14} /> 다음 스테이지 {withJosa(`「${nextSt.title}」`, '이/가')} 열렸습니다.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      <div className="result-cols">
        <section className="result-main">
          <Timeline w={w} />
          <h2>설계한 경로</h2>
          <div className="path">
            {w.owned.map((id, i) => (
              <span key={`${id}-${i}`}>{nodeName(content, id)}</span>
            ))}
          </div>
        </section>

        <section className="result-side">
          <h2>
            찾은 취약점 {found.length}건{freshCount > 0 && <span className="new-count">신규 {freshCount}</span>}
          </h2>
          {!!rr?.verified.length && <p className="dim">이번 클리어로 취약점 {rr.verified.length}종의 방어 지식이 높아졌습니다.</p>}
          <div className="vulns">
            {found.map((d) => (
              <button key={d.id} className={`vuln${fresh.has(d.id) ? ' fresh' : ''}${open === d.id ? ' open' : ''}`} onClick={() => setOpen(open === d.id ? null : d.id)}>
                <span className="vuln-head">
                  <span className="vuln-cat">{CAT_NAME[d.cat]}</span>
                  <b>{d.title}</b>
                  {fresh.has(d.id) && <span className="new">신규</span>}
                  <span className="vuln-reward" title={insight.has(d.id) ? '이 판에서 받은 통찰' : '준비도 배율 적용 전의 기본 통찰'}>
                    <i className="gem" />
                    {insight.get(d.id) ?? d.reward}
                    <small>{insight.has(d.id) ? '통찰' : '기본 통찰'}</small>
                  </span>
                </span>
                {open === d.id && (
                  <span className="vuln-body">
                    {d.text}
                    <span className="vuln-def">살아남기 카드 「{CARD_NAME[cardForDiscovery(d.id)]}」에 방어 지식 {evidence[d.id.split(':')[0]] ?? 1}점 반영</span>
                  </span>
                )}
              </button>
            ))}
            {found.length === 0 && <p className="dim">이번 판에서 찾은 취약점이 없습니다.</p>}
          </div>
        </section>
      </div>

      <footer className={`result-foot${canAdvance ? ' has-next' : ''}${canNext && rr?.unlockedPrep ? ' has-routes' : ''}`}>
        <button className="btn" onClick={toSetup} data-sfx="back">
          <Icon name="home" size={16} /> 스테이지 목록
        </button>
        <button className={`btn${canAdvance ? '' : ' primary big'}`} onClick={again} autoFocus={!canAdvance}>
          <Icon name="replay" size={16} /> 한 판 더
        </button>
        {rr?.unlockedPrep && (
          <button className={`btn${canNext ? '' : ' primary big'}`} onClick={nextDifficulty} autoFocus={!canNext} data-sfx="confirm" title={`${prep.name} → ${content.preps[rr.unlockedPrep].name}`}>
            다음 난이도 <Icon name="next" size={16} />
          </button>
        )}
        {canNext && (
          <button className="btn primary big" onClick={nextStage} data-sfx="confirm" autoFocus>
            다음 스테이지 <Icon name="next" size={18} />
          </button>
        )}
      </footer>
    </div>
  );
}
