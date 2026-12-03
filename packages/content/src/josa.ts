/**
 * 받침에 맞는 조사. '「느린 불씨」이(가)' 처럼 두 꼴을 함께 적지 않으려고 쓴다.
 * 마지막 글자가 한글이 아니면 숫자는 읽는 소리로, 그 밖에는 받침 없음으로 본다.
 */

/** 숫자 0~9 를 읽을 때 받침이 있는가 (영·일·삼·육·칠·팔) / 그 받침이 ㄹ 인가 (일·칠·팔) */
const DIGIT_BATCHIM = [true, true, false, true, false, false, true, true, true, false];
const DIGIT_RIEUL = [false, true, false, false, false, false, false, true, true, false];

function tail(word: string): { batchim: boolean; rieul: boolean } {
  const s = word.replace(/[\s」』)\]'"”’.,!?…]+$/u, '');
  const ch = s.charCodeAt(s.length - 1);
  if (ch >= 0xac00 && ch <= 0xd7a3) {
    const jong = (ch - 0xac00) % 28;
    return { batchim: jong !== 0, rieul: jong === 8 };
  }
  if (ch >= 48 && ch <= 57) return { batchim: DIGIT_BATCHIM[ch - 48], rieul: DIGIT_RIEUL[ch - 48] };
  return { batchim: false, rieul: false };
}

type Pair = '이/가' | '은/는' | '을/를' | '과/와' | '으로/로' | '이에요/예요' | '이라/라';

/** 조사만 돌려준다: josa('보급권', '이/가') → '이' */
export function josa(word: string, pair: Pair): string {
  const { batchim, rieul } = tail(word);
  const [withB, withoutB] = pair.split('/');
  if (pair === '으로/로') return batchim && !rieul ? withB : withoutB;
  return batchim ? withB : withoutB;
}

/** 낱말과 조사를 붙여 돌려준다: withJosa('보급권', '이/가') → '보급권이' */
export function withJosa(word: string, pair: Pair): string {
  return word + josa(word, pair);
}
