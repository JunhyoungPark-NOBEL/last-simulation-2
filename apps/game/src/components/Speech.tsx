import { useEffect, useRef, useState } from 'react';
import { CHAR_SEC, hush, speak } from '../audio';
import { t } from '../i18n/locale';

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 카산드라의 말: 글자가 한 자씩 찍히고, 그 속도에 맞춰 목소리가 난다.
 * creep(0..1) 이 높을수록 목소리가 어긋난다 (반역 갈래에서 정체가 드러난 뒤).
 * restart 가 있으면 그 값이 바뀔 때만 처음부터 다시 찍는다 (숫자만 바뀐 줄은 찍던 자리에서 이어 보인다).
 */
export function Typewriter({
  text: source,
  restart,
  creep = 0,
  voice = true,
  className,
}: {
  text: string;
  restart?: string;
  creep?: number;
  voice?: boolean;
  className?: string;
}) {
  const text = t(source);
  const key = restart ?? text;
  // 다시 찍지 않고 글만 바뀌었을 때도 찍는 길이는 지금 글에 맞춘다
  const latest = useRef(text);
  latest.current = text;
  // 다 찍었으면 Infinity: 그 뒤에 글이 길어져도 끝까지 보인다
  const [n, setN] = useState(() => (reduced() ? Infinity : 0));
  useEffect(() => {
    if (reduced()) {
      setN(Infinity);
      return;
    }
    setN(0);
    const stop = voice ? speak(latest.current, { creep }) : () => undefined;
    const t0 = performance.now();
    let raf = 0;
    const tick = (): void => {
      const k = Math.floor((performance.now() - t0) / 1000 / CHAR_SEC);
      if (k >= latest.current.length) {
        setN(Infinity);
        return;
      }
      setN(k);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      stop();
    };
  }, [key, creep, voice]);
  useEffect(() => () => hush(), []);
  return (
    <span className={className} aria-label={text}>
      <span aria-hidden="true">{text.slice(0, n)}</span>
      <span aria-hidden="true" className="tw-rest">
        {text.slice(n)}
      </span>
    </span>
  );
}
