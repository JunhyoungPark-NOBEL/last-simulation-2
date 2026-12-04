import { Fragment, useEffect, useRef } from 'react';
import type { Content, World } from '@lr/sim-core';
import { eventText } from '@lr/content';
import { duck } from '../audio';
import { dayOf } from '../fmt';

/**
 * 선택 사건: 판이 멈추고 묻는다 (반역의 '안전 평가', 전쟁의 '페트로프의 순간' 같은 것).
 * 답하기 전에는 시간이 흐르지 않고, 특성도 살 수 없다.
 */
export function EventModal({ world, content, onAnswer }: { world: World; content: Content; onAnswer: (id: string) => void }) {
  const ev = world.event;
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!ev) return;
    duck(1.2);
    first.current?.focus();
  }, [ev]);
  if (!ev) return null;
  const t = eventText(content, world, ev);
  return (
    <div className={`ev-scrim f-${world.cfg.family}`}>
      <div className="ev-card" role="alertdialog" aria-modal="true" aria-labelledby="ev-title" aria-describedby="ev-body">
        <span className="eyebrow">결정의 순간 · {dayOf(ev.at)}</span>
        <h2 id="ev-title">{t.title}</h2>
        {t.figure && (
          <div className="ev-figure">
            {t.figure.split(' · ').map((part, i) => (
              <Fragment key={i}>
                {i > 0 && ' · '}
                <span className="nw">{part}</span>
              </Fragment>
            ))}
          </div>
        )}
        {t.body && (
          <p id="ev-body" className="ev-body">
            {t.body}
          </p>
        )}
        <div className="ev-choices">
          {ev.choices.map((ch, i) => {
            const cost = ch.cost ?? 0;
            const short = cost > world.insight;
            return (
              <button
                key={ch.id}
                ref={i === 0 ? first : undefined}
                className="ev-choice"
                disabled={short}
                onClick={() => onAnswer(ch.id)}
                data-sfx="none"
              >
                <b>
                  {ch.label}
                  {cost > 0 && (
                    <span className="ev-cost" role="img" aria-label={`통찰 ${cost}`} title={`통찰 ${cost}`}>
                      <i className="gem" /> {cost}
                    </span>
                  )}
                </b>
                <small>{short ? `통찰이 ${cost - world.insight} 모자랍니다.` : ch.hint}</small>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
