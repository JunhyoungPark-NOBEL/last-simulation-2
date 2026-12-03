# R7. 절차적 게임 사운드(WebAudio) 실무 — 《라스트시뮬레이션》 적용 레시피

- 작성일: 2026-12-02 · 범위: 외부 음원 파일 없이 Web Audio API 로 UI 효과음, 카산드라 말소리, 분위기 음악 만들기
- 표기: **[원문]** 원문 열람 · **[요약]** 검색 결과 요약만 · **[미확인]** 확인 못 함 · **[제안]** 이 보고서의 설계값(출처 없음, 실기기에서 들어 보며 조정) · **[추론]** 확인된 사실에서 끌어낸 판단
- 한계: 조사 도중 웹 검색 한도가 다 차서, 그 뒤로는 주소를 아는 공식 문서만 직접 열어 확인했습니다.

---

## 0. 결론 먼저

1. AudioContext 하나(MDN 권장 [원문])에 전체·음악·효과음·말소리 버스를 고정하고, 소리는 쓰고 버리는 노드로 만듭니다.
2. 잠금 해제는 `pointerup`·`touchend`·`keydown`·`click` 에서 합니다. 터치의 `pointerdown` 은 사용자 활성화가 아닙니다 [원문]. Capacitor 9 는 WebView 의 '재생에 제스처 필요'를 끄지만(소스 [원문]) 음악은 웹판처럼 첫 조작 뒤 3초 페이드 인합니다 [제안].
3. 백그라운드: `visibilitychange` 와 `@capacitor/app` 의 `pause`/`resume` 을 둘 다 받아 `suspend()`/`resume()` 합니다. Capacitor 는 WebView 를 스스로 멈추지 않습니다 [원문].
4. UI 소리는 600 Hz–2 kHz, 1초 미만, 부드러운 시작과 끝, 한 주제의 변주(Microsoft [원문])로, 귀가 예민한 2–5 kHz 는 약하게 [원문] 만듭니다. 엔벨로프는 0.0001 에서 시작·끝냅니다 [원문 명세].
5. 모든 소리를 흰건반 7음에 둡니다. 효과음은 E 프리지안, 음악은 중심음만 C(친절) → A(쓸쓸) → E(위협)로 옮겨 신뢰가 배신으로 바뀌는 흐름을 들려줍니다 [제안].
6. 카산드라 말소리는 한글 음절 단위·최소 간격 75 ms·단어마다 음높이 변경·모음별 포먼트·맺음 음절로 만들고, '감정 위장'은 흔들림이 사라진 '지나치게 매끄러운' 목소리로 들려줍니다 [제안].
7. 음악은 룩어헤드 스케줄러(이 게임은 50 ms 주기·300 ms 앞 [제안]) 위에 디튠 패드, 필터 LFO, 합성 잔향, 핑퐁 딜레이, 5단 강도 레이어를 얹습니다.
8. 접근성: 네 가지 음량 따로 조절과 음소거, 모노 전환, 소리만으로 정보 주지 않기, 말할 때 배경 낮추기 [원문 지침].

---

## 1. 지금 코드와 넣을 자리

- `apps/game/src` 에는 소리 코드가 없습니다. React 18 + Vite 5 + Capacitor 9(Android)이고, `settings.ts` 는 `localStorage` 키 `lr.settings.v1` 에 화면 색만 저장합니다.
- 권장 파일 [제안]: `audio/engine.ts`(컨텍스트·버스·잠금 해제·생명주기), `audio/sfx.ts`, `audio/voice.ts`(카산드라), `audio/music.ts`. `settings.ts` 는 새 필드가 없으면 기본값으로 채우게 늘립니다.
- 오디오 엔진은 React 상태 밖의 모듈 객체로 둡니다. 버튼 소리는 `document` 의 클릭 위임 리스너 하나와 `data-sfx="confirm|cancel|buy|none"` 속성으로 고르고, 속성이 없는 `button` 은 '톡'을 냅니다 [제안].
- `Hud.tsx` 의 `Advisor` 는 문장을 한 번에 보여 줍니다. 말소리를 붙이려면 글자를 차례로 보여 주는 표시가 필요합니다(4.6).
- 안드로이드 프로젝트는 CI 에서 `npx cap add android` 로 매번 생성되므로, 네이티브 수정(6.3 볼륨 키)은 `scripts/android-brand.mjs` 같은 생성 뒤 패치 단계에 넣습니다.

---

## 2. 오디오 그래프와 음량 기본값

```
효과음 ──→ sfxBus ─────────────────────┐
말소리 ──→ voiceBus ───────────────────┤
음악 층 ─→ musicMix → duck → musicBus ─┼→ master → mono → limiter → destination
보내기(패드·펄스·일부 효과음) → reverb / pingpong ─┘
```

| 항목 | 값 | 근거 |
|---|---|---|
| 슬라이더 → 게인 | `gain = (v/100)²` (50 → −12 dB, 80 → −3.9 dB), 0 은 완전 무음 | [제안] 직선 비례는 체감 변화가 끝쪽에 몰림 |
| 기본값 | 전체 80 · 음악 60 · 효과음 80 · 카산드라 목소리 70 | [제안] |
| 리미터 | DynamicsCompressor: threshold −6 dB, knee 3, ratio 20, attack 0.002 s, release 0.12 s | [제안] 기본값(−24 dB, knee 30, ratio 12, 0.003 s, 0.25 s [원문 MDN])은 늘 눌러서 패드가 출렁일 수 있음 [추론] |
| 말할 때 음악 | −5 dB(×0.56), 내려갈 때 τ 0.08 s, 돌아올 때 τ 0.4 s | [제안] |
| 모노 전환 | master 뒤 `GainNode`(channelCount 1, 'explicit', 'speakers'). 끌 때 channelCount 2 | [추론] 명세의 업·다운믹스 규칙(해당 절 원문 미확인) |

---

## 3. UI 효과음

### 3.1 원칙

- **Microsoft Windows UX 지침**(Windows 7 때 작성, 2020 갱신 [원문]):
  - 소리의 성격: 600 Hz–2 kHz, 1초 미만, 보통 이하 크기, 듣기 좋게, 시작과 끝은 부드럽게(soft edges).
  - 앱의 소리들은 '한 주제의 변주'로 만듭니다. 중요한 소리는 조금 크게, 자주 나는 소리는 조금 작게 합니다.
  - 같은 소리를 연달아 두 번 넘게 반복하지 않고, 연속 사건은 첫 사건에만 소리를 냅니다.
  - 낮은 주파수와 윙윙·깨지는 소리는 피합니다.
  - 이 지침의 '앱 안에 음량 조절을 두지 말라'는 일반 앱 이야기이고, 게임 접근성 지침은 반대로 분리 조절을 요구합니다(9장).
- 귀는 2–5 kHz 에서 가장 예민합니다(등청감 곡선 [원문]). 그래서 효과음은 sine·triangle 위주로 쓰고 저역통과 4–6 kHz 를 겁니다 [제안].
- 전화기는 약 300 Hz 아래를 거의 못 내지만, 배음이 있으면 뇌가 기본음을 채워 듣습니다('사라진 기본음', 작은 스피커도 같음 [원문]). 낮은 음에는 2·3배음을 함께 넣습니다.
- Material Design: 히어로 소리는 드물고 일관되게, 알림은 그보다 짧게, 침묵 설계도 중요합니다 [요약].
- 길이 수치(클릭 5–80 ms, 확인 100–300 ms, 오류 200–400 ms)는 신뢰도 낮은 글에만 있고 서로 어긋났습니다 [요약]. 아래 값은 이 범위 안에서 정했습니다.

### 3.2 엔벨로프 규칙

- `exponentialRampToValueAtTime(0, …)` 은 RangeError 입니다. 직전 값이 0 이면 끝 시각까지 0 을 유지하다가 한 번에 뜁니다 [원문 명세]. 시작과 끝은 0.0001(−80 dB)로 둡니다.
- `setTargetAtTime` 은 τ 마다 남은 거리의 63.2% 를 갑니다 [원문]. 약 5τ 면 도착하므로 놓기·덕킹·층 전환에 씁니다.
- 0 이 아닌 진폭에서 멈추면 '틱' 잡음이 납니다. 어택은 최소 2 ms, 정지는 엔벨로프가 끝나고 20–30 ms 뒤에 합니다 [제안].
- `cancelAndHoldAtTime` 은 일부 주요 브라우저에서 안 됩니다(MDN 'Limited availability' [원문]). `cancelScheduledValues(t)` 뒤에 `setValueAtTime(param.value, t)` 를 씁니다.
- 시작 시각은 `ctx.currentTime + 0.005` 로 둡니다(지난 시각 예약으로 튀는 것 방지) [제안].

```ts
function env(g: AudioParam, t: number, peak: number, a: number, d: number) {
  g.setValueAtTime(0.0001, t);
  g.exponentialRampToValueAtTime(peak, t + a);
  g.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function tone(type: OscillatorType, f0: number, f1: number, t: number,
              peak: number, a: number, d: number, out: AudioNode) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d * 0.6);
  env(g.gain, t, peak, a, d);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + a + d + 0.03);
  o.onended = () => g.disconnect();
}
```

### 3.3 레시피 표 [제안]

주파수: E4 329.6 · F4 349.2 · E5 659.3 · F5 698.5 · G5 784.0 · B5 987.8 · E6 1,318.5 · B6 1,975.5 Hz

| 소리 | 쓰는 곳 | 구성 | 주파수 | 어택 / 감쇠 | 최고 음량 | 비고 |
|---|---|---|---|---|---|---|
| 톡 | 일반 버튼 | sine, 음높이 하강 | 1,400 → 700 Hz | 2 / 45 ms | 0.18 | 재생마다 ±3% |
| 틱 | 토글·탭 전환 | 공유 노이즈 → 대역통과 2 kHz(Q 0.9) | — | 1 / 12 ms | 0.10 | |
| 확인음 | 결정·시작 | triangle 2음 상행(완전4도), 60 ms 간격 | B5 → E6 | 4 / 160 ms | 0.16 | 저역통과 5 kHz |
| 취소음 | 닫기·뒤로 | 같은 2음 하행 | E6 → B5 | 4 / 120 ms | 0.12 | 확인음보다 작게 |
| 불가음 | 재화 부족·잠김 | triangle + 옥타브 위 sine(×0.4), 반음 하행 2음 각 90 ms | F4 → E4 | 5 / 110 ms | 0.20 | 저역통과 1.5 kHz, 150 ms 안 재발동 금지 |
| 구매음 | 노드 구매·방어 배치 | 상행 4음(30 ms 간격) + '쿵' | E5·G5·B5·E6 + sine 180→90 Hz | 3 / 140 ms, 쿵 2 / 80 ms | 0.20 | 잔향 보내기 10% |
| 획득음 | 재화·규범·취약점 | sine + 5도 위 sine(×0.35) | E6 + B6 | 3 / 140 ms | 0.10 | 0.6 s 안에 이어지면 음계 한 칸씩 위로(최대 7칸) |
| 집계 틱 | 점수 오를 때 | sine | 1,200 + 800×진행률 Hz | 1 / 18 ms | 0.06 | 초당 최대 20회 |
| 등급 공개 | 6등급 발표 | 등급에 따라 화음 음 1~4개 | E 프리지안 화음 | 10 ms / 1.2 s | 0.25 | 최고 등급만 딜레이 꼬리 |
| 경보음 | 탐지·규제 강화·웨이브 접근 | triangle 반음 교대 3회, 각 120 ms | E5 ↔ F5 | 5 / 100 ms | 0.16 | 2 s 쿨다운 |
| 큰 사건 | '네트워크 점령'·'핵 전쟁' 같은 결정적 노드 | 노이즈 상승(대역통과 300→3,000 Hz, 1.5 s) → 충격(sine 55·110·165 Hz + 저역통과 400 Hz 노이즈) | — | 1.5 s / 1.8 s | 0.45 | 드물게. 직후 1.5 s 음악 −18 dB |

- 확인(B→E), 취소(E→B), 불가(F→E 반음 미끄러짐), 경보(E–F 반복)가 서로 다르면서 한 가족처럼 들립니다 [제안].
- 55 Hz 는 휴대폰에서 거의 안 들리므로 110·165 Hz 배음과 노이즈가 무게를 대신 전합니다 [추론].

### 3.4 변주와 동시 발음 제한

- 재생마다 음높이 ±3%(약 ±50 센트), 음량 ±1.5 dB [제안]. Unreal 의 Modulator 노드도 트리거마다 범위 안에서 음높이·음량을 무작위로 고르고, Random 노드는 목록을 다 돌기 전에는 같은 것을 다시 고르지 않을 수 있습니다 [원문]. 블립 음절 고르기에도 씁니다.
- 제한 [제안]: 같은 소리 동시 3개, 재발동 최소 간격 40 ms(그 안이면 합침), 효과음 전체 동시 16개, 넘치면 오래된 것부터 끔. FMOD·Wwise 의 인스턴스 제한과 같은 생각이지만 공식 문서는 열지 못했습니다 [미확인].
- 여러 권역이 한 틱에 동시에 감염되면 소리는 한 번만 내고 나머지는 화면으로 보여 줍니다(Microsoft [원문]).

### 3.5 붙이는 법

- 버튼 소리는 `click` 에서 냅니다. `pointerdown` 에서 내면 지도를 끌 때 헛소리가 납니다 [제안].
- 지도 위 사건은 `StereoPannerNode` 로 `pan = 0.6 × (x/폭 × 2 − 1)` [제안]. 스테레오 패너는 싸고 HRTF 패너는 매우 비쌉니다 [원문 Adenot].
- 노이즈 버퍼(1 s, 모노, `ctx.sampleRate`)는 한 번만 만들어 공유하고 `start(t, Math.random() * 0.9)` 로 시작 위치만 바꿉니다. 버퍼는 여러 노드가 나눠 쓸 수 있습니다 [원문 Adenot].

---

## 4. 카산드라 말소리(블립)

### 4.1 다른 게임의 관례

- 언더테일·동물의 숲은 글자가 찍힐 때마다 캐릭터 고유의 짧은 소리를 냅니다 [요약]. 동물의 숲 말소리는 글자 단위이고 일본어 음운에 더 잘 맞는다고 합니다 [원문 Springbound].
- RPG 메이커 플러그인은 보이는 글자에만(공백 제외) 소리를 내고 음높이 무작위 폭을 설정합니다 [요약].
- **Celeste**(Kevin Regamey, Power Up Audio, 2021 [원문]):
  - 단순한 신스 음에 포먼트(모음을 만드는 주파수 봉우리) 자동화를 걸었습니다.
  - 감정마다 음높이 높낮이, 움직임 폭, 속도·리듬, 문장 억양을 정했습니다.
  - 음절은 세 묶음입니다. 빠른 음절 약 20개, 강조 음절 약 10개, 문장 끝 음절 약 10개.
  - 음절은 무작위로 고르되 연달아 같은 것이 나오지 않고, 강조 음절은 덜 뽑힙니다.
  - 글자가 다 그려지면 맺음 음절로 끝냅니다.
- **Springbound**(Bryce Matsumori, 2025 [원문]):
  - 음높이는 글자마다가 아니라 단어 시작마다 바꾸고, 목표 음 사이를 약 0.1 s 에 미끄러지듯 옮깁니다.
  - 캐릭터별 고정 음높이 차이를 표로 두고, 약한 비브라토를 겁니다.
  - '입 닫힘'일 때 저역통과를 약 280 Hz 로 내리고, 제1·제2 포먼트에 필터를 겁니다.

### 4.2 한국어에 맞추기 [제안]

- 한글은 한 글자가 한 음절이라 음절 단위 블립이 자연스럽습니다(가나처럼 음절 문자라는 점에서 동물의 숲 방식과 맞음 [추론]).

```ts
function syl(ch: string) {
  const s = ch.charCodeAt(0) - 0xac00;
  if (s < 0 || s > 11171) return null;                 // 한글 음절이 아님
  return { v: Math.floor((s % 588) / 28), t: s % 28 };  // 중성 0~20, 종성 0~27(0=받침 없음)
}
// 중성 ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ → 묶음(0아 1어 2오 3우 4으 5이 6에)
const GROUP = [0,6,0,6,1,6,1,6,2,0,6,6,2,3,1,6,5,3,4,5,5];
const FORMANT = [[850,1610],[600,1170],[360,640],[250,595],[300,1390],[240,2400],[610,1900]];
```

- 포먼트 값(F1, F2 Hz)은 Catford(2001) 남성 평균표(Wikipedia 'Formant' [원문])의 a, ʌ, o, u, ɯ, i, ɛ 입니다. 이중모음은 끝 모음으로 묶었습니다. 사람 흉내가 아니라 모음 '색'으로만 쓰고, 기준 음이 높으면 전체를 ×1.15 합니다.
- 받침이 있으면 음절을 60% 로 줄이고 끝에서 저역통과를 280 Hz 로 닫습니다(입 닫힘).

### 4.3 수치 레시피 [제안]

- 체인(말하는 동안만 살림): `sawtooth → [대역통과 F1(Q 6) ∥ 대역통과 F2(Q 8) ∥ 직접 ×0.25] → 저역통과 3.5 kHz → 입 게인 → voiceBus`. 바이쿼드는 값이 쌉니다 [원문 Adenot].
- 기준 음 290 Hz. 단어 첫 음절마다 {0, +2, +3, +5, −2} 반음 중 하나로, `frequency.setTargetAtTime(목표, t, 0.03)` 로 약 0.1 s 안에 도착시킵니다.
- 음절: 입 게인 `setTargetAtTime(0.14, t, 0.003)` → `setTargetAtTime(0.0001, t + 0.033, 0.02)`. 받침 있으면 닫는 시점을 t + 0.020 으로 당깁니다. `setTargetAtTime` 만 쓰면 0 출발 지수 램프 문제가 없습니다.
- 표시 속도 음절당 40 ms(초당 25자), 블립 최소 간격 75 ms. 대략 두 음절에 한 번 나고, 단어 첫 음절은 늘 냅니다.
- 문장 부호:
  - 쉼표: 120 ms 쉼, 블립 없음
  - 마침표: 220 ms 쉼, 바로 앞 음절을 −3 반음으로 길게(맺음 음절)
  - 물음표: 마지막 음절 +4 반음
  - 느낌표: +3 반음, +2 dB
  - 말줄임표: 400 ms 쉼
- 흔들림은 블립마다 ±30 센트 무작위, 비브라토 5.5 Hz ±15 센트입니다.
- 탭으로 건너뛰면 남은 블립을 취소하고 맺음 음절 하나로 끝냅니다(Celeste 방식 [원문]).
- 다른 인물(예: 정렬 연구자)은 기준 음과 파형만 바꿔 구분합니다.

### 4.4 감정 상태 [제안, Celeste 틀]

| 상태 | 기준 음 | 움직임 폭 | 음절 간격 | 음색 |
|---|---|---|---|---|
| 차분(브리핑) | 290 Hz | ±3 반음 | 40 ms | saw, 저역통과 3.5 kHz |
| 경고 | 330 Hz | ±5 | 34 ms | 저역통과 5 kHz, 맺음 상향 |
| 냉정·확신 | 250 Hz | ±1 | 46 ms | sine 위주, 비브라토 없음 |
| 고장·불안 | 290 Hz | ±7 | 30–60 ms 불규칙 | 글리치 확률 높음 |

### 4.5 '등골이 서늘한' 장치 [제안]

- **감정 위장**: 카산드라(또는 리허설 속 피험 AI)가 감정을 숨기기 시작하면 블립의 무작위 흔들림을 0 으로, 간격을 정확히 일정하게 바꿉니다. 사람 같던 목소리가 '지나치게 매끄러워지는' 변화를 설명 없이 전합니다.
- **정렬 불량 경고 신호**: 블립마다 확률 `p = 0.02 + 0.10 × 숨은 위험도` 로 다음 셋 가운데 하나를 냅니다. 한 문장에 최대 한 번입니다.
  - 한 음절이 −7 반음으로 떨어짐
  - 25 ms 끊김
  - 30 ms 뒤 같은 음절 반복(말 더듬)
- 분위기용 장치이므로, 판단에 필요한 정보는 화면에도 있어야 합니다(GAG 기본 [원문]).

### 4.6 글자 표시와 화면 읽기 프로그램

- `Advisor` 의 `role="status"` 에 글자를 하나씩 넣으면 화면 읽기 프로그램이 조각을 되풀이해 읽을 수 있습니다 [추론]. 전체 문장은 숨긴 status 영역에 한 번 넣고, 타자 효과 글자는 `aria-hidden` 으로 둡니다.
- `prefers-reduced-motion` 이면 글자를 한 번에 보이고, 블립은 짧은 세 음절 '서명'만 냅니다.

---

## 5. 생성형 음악

### 5.1 스케줄러 ('A Tale of Two Clocks')

- `setTimeout` 만으로는 레이아웃·그리기·GC 로 수십 ms 씩 밀립니다. JS 타이머가 주기적으로 깨어나 오디오 시계(`currentTime`) 기준으로 조금 앞의 음표만 예약합니다. 예시는 25 ms 주기·100 ms 앞이고, 앞당김이 길수록 안정적이지만 반영이 늦습니다 [원문].
- 이 게임은 지도(d3-geo) 그리기가 주 스레드를 오래 잡을 수 있으니 50 ms 주기·300 ms 앞을 권합니다 [제안]. 강도 변화는 게인 자동화라 즉시 반영됩니다.
- 메트로놈 저장소 README 는 워커 타이머가 '아마 더는 필요 없다'고 적었습니다 [원문]. 예약은 결국 주 스레드가 하므로 앞당김 시간이 해결책입니다 [추론].
- Chrome 88 부터 숨은 페이지 타이머는 초당 1회로 묶이고, 5분 넘게 숨고 30초 넘게 조용하면 분당 1회까지 늦춰집니다 [원문]. 숨김이면 스케줄러를 멈추고 `suspend()` 합니다. 재개 때 `next < currentTime` 이면 `currentTime + 0.1` 로 당깁니다.

```ts
const AHEAD = 0.3, TICK = 50;
function pump() {
  while (next < ctx.currentTime + AHEAD) { scheduleStep(step, next); next += stepDur(); step++; }
  timer = window.setTimeout(pump, TICK);
}
```

### 5.2 음색 블록 [수치는 제안]

- **디튠 패드**: 음 하나에 sawtooth 3개(detune −8, 0, +8 센트) → 저역통과 900 Hz(Q 0.8). 어택 2.5 s 직선, 놓기 τ 1.2 s. 화음 3~4음, 음 하나 최고 0.05.
- **필터 LFO**: sine 0.07 Hz → 게인 400 → `filter.frequency`(500~1,300 Hz 왕복). 숨 쉬는 진폭 LFO 는 0.1 Hz, 깊이 0.15.
- **드론**: E2(82 Hz) sine + B2(123 Hz) + E3(165 Hz) triangle. 휴대폰을 위해 2·3배음을 꼭 함께 둡니다.
- **합성 잔향**: 스테레오 노이즈 × `exp(−6.91·t/RT60)`(RT60 에서 −60 dB), 앞 10~20 ms 는 비웁니다.
  - Tone.js Reverb 도 감쇠 노이즈를 오프라인으로 그려 ConvolverNode 에 넣으며, 기본값은 decay 1.5 s, preDelay 0.01 s 입니다 [원문].
  - 패드용 RT60 2.5 s, 저사양은 1.2 s 나 딜레이로 대신합니다. 컨볼버는 임펄스가 길수록 비쌉니다 [원문 Adenot].
  - 반환 경로에 고역통과 200 Hz + 저역통과 4.5 kHz. 보내기는 패드 0.3, 펄스 0.15, UI 0~0.1, 블립 0.

```ts
function makeIR(c: BaseAudioContext, rt60 = 2.5, pre = 0.015) {
  const sr = c.sampleRate, len = Math.floor(sr * (rt60 + pre)), b = c.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = Math.floor(pre * sr); i < len; i++)
      d[i] = (Math.random() * 2 - 1) * Math.exp(-6.91 * (i / sr - pre) / rt60);
  }
  return b;
}
```

- **핑퐁 딜레이**: 입력 → 왼쪽 지연 → 오른쪽 지연 → 저역통과 2.5 kHz → 되먹임 0.35 → 왼쪽 지연. 두 지연을 `ChannelMerger` 의 0·1 입력에 연결합니다. 지연은 점8분(96 BPM 에서 0.469 s), 보내기 0.15~0.2. 블립에는 쓰지 않습니다.
- **반음 오스티나토**: 조스 주제처럼 반음(E–F) 교대는 '다가오는 위험'의 대표 음형입니다 [원문]. 저역 sawtooth 를 저역통과 600 Hz 로 다듬고, 위험도에 따라 템포를 70 → 120 BPM 으로 올립니다.
- **셰퍼드 상승음**: 옥타브 간격 sine 에 종 모양 음량을 씌우면 끝없이 오르는 착각이 생깁니다(덩케르크, 슈퍼 마리오 64 의 끝없는 계단 [원문]).
  - sine 7개(55 Hz 부터), 10 s 에 한 옥타브 지수 램프, 맨 위 성부를 맨 아래로 돌립니다.
  - 음량은 주기마다 8점 직선 램프로 그립니다(`setValueCurveAtTime` 은 구간이 겹치면 예외 위험) [제안].
  - 규제 시한, 카운트다운, AI 역량 폭주 구간에 씁니다.
- **데이터 펄스**: square → 대역통과 1.8 kHz(Q 4), 16분음표, 음량 0.02~0.05. 감염·연결 수에 비례해 밀도를 올립니다.

### 5.3 화성: 같은 음, 다른 중심 [제안]

- 모든 소리를 흰건반 7음에 둡니다. 효과음은 E 프리지안(E F G A B C D)입니다. 프리지안은 자연단음계의 둘째 음을 반음 낮춘 선법입니다 [원문]. '어둡다'는 인상은 작곡 관례로, 출처 확인은 못 했습니다 [미확인].
- **멸망 설계 모드**는 'AI 의존도·신뢰 → 규제 지연 → 멸망' 흐름과 짝을 맞춥니다.
  - 1단계 '도움이 되는 AI': C 중심. Cmaj7 → Am7 → Fmaj7 → G6, 밝은 패드와 느린 아르페지오.
  - 2단계 '숨김': A 중심. Am(add9) → Fmaj7 → Em7 → Am. 패드 하나를 −15~−30 센트 천천히 어긋나게 해서 맥놀이를 냅니다('감정 위장의 균열').
  - 3~4단계 '실행': E 프리지안. Em → F/E → Em → Dm/F → Em, 반음 오스티나토, 셰퍼드 상승음.
  - 음 집합이 그대로라 조가 바뀐 티 없이 분위기만 어두워집니다. 신뢰가 배신으로 넘어가는 순간을 소리로 보여 줍니다.
  - 마디마다 '오염도 × 0.15' 확률로 집합 밖 음 하나(예: C 화음 위 A♭)를 넣어 '뭔가 이상하다'는 느낌을 냅니다.
- **살아남기(디펜스)**: D 도리안(같은 흰건반). Dm9 → Fmaj7 → C → G 로 '희망이 남은 단조'를 만들어 모드를 구분합니다.

### 5.4 '반복되지 않는' 배치 (에노 방식)

- 성부마다 서로 나누어떨어지지 않는 주기로 되풀이하면 조합이 거의 반복되지 않습니다. Parviainen 의 'Music for Airports' 재현은 17.7, 19.7, 20.0, 21.3, 22.1 s 같은 주기를 씁니다 [원문].
- 이 게임 [제안]: 패드 화음은 8 s 마다 바꿉니다. '빛 음표'(sine 종소리) 세 성부는 13.1 / 17.9 / 23.3 s 주기, 시작 지연 2~9 s 무작위입니다. 다음 음은 순차 70%, 3도 도약 20%, 5도 이상 10% 로 고릅니다.

### 5.5 강도 레이어 (세로 재구성)

- 같은 음악의 층을 더하고 빼서 긴장도를 바꿉니다. Dead Space 2 는 공포 단계별 스테레오 층 4개를 적과의 거리 같은 변수로 섞었습니다 [원문 Wikipedia]. Boris Smus 도 같은 길이의 여러 믹스를 함께 돌리며 게인만 바꾸라고 권합니다(등전력 크로스페이드) [원문].

| 층 | 내용 | 멸망 설계에서 켜는 때 | 살아남기에서 켜는 때 |
|---|---|---|---|
| L0 | 드론 | 늘 | 늘 |
| L1 | 패드 화음 | 늘(중심음은 단계별) | 정비 시간(웨이브 사이) |
| L2 | 데이터 펄스·아르페지오 | 확산 시작 | 웨이브 진행 중 |
| L3 | 반음 스웰 + 심장 박동(저역통과 노이즈 + 60 Hz 와 배음) | 탐지·경보 | 방어선이 밀릴 때 |
| L4 | 반음 오스티나토 + 셰퍼드 상승 | 결정적 노드·마지막 국면 | 붕괴 직전·강적 |

- 강도 i(0~1)에 따른 층 게인은 `smoothstep((i − 시작점) / 0.2)` 입니다. 시작점은 L2 0.3, L3 0.55, L4 0.8 입니다. 올라갈 때 τ 0.8 s, 내려갈 때 τ 2.0 s 로 둬서 긴장이 빨리 오고 천천히 빠지게 합니다 [제안].
- 지금 `World` 의 `phase`(1~4)와 `alert`(0~2)로 먼저 `i = clamp(0.15 + 0.2·(phase−1) + 0.12·alert)` 를 씁니다. 새 AI 위협 체계에서는 '들킴 정도'와 '규제 진행도'를 넣습니다 [제안].
- 침묵도 장치입니다. 큰 사건 직후 1.5 s 동안 음악을 −18 dB 로 내리고 드론만 남깁니다. 결과 화면은 집계 틱 → 등급 화음 순서이고, 멸망 등급은 팡파르가 아닌 서늘한 종결음으로 끝냅니다.

---

## 6. 모바일·안드로이드 WebView·웹

### 6.1 자동 재생 제한과 잠금 해제

- Chrome 71 부터 Web Audio 에도 자동 재생 정책이 적용됩니다. 제스처 전에 만든 AudioContext 는 `suspended` 이고, 제스처 뒤 `resume()` 해야 합니다 [원문].
- MDN: 클릭 처리기 안에서 만들면 `running` 입니다. 미리 만들었다면 `state` 를 보고 `resume()` 합니다 [원문].
- HTML 표준의 '활성화를 일으키는 입력': keydown(Esc 등 제외), mousedown, pointerdown(마우스만), pointerup(마우스가 아닐 때), touchend [원문].
- Capacitor 9 는 WebView 초기화에서 `setMediaPlaybackRequiresUserGesture(false)` 를 설정합니다(로컬 `@capacitor/android` 9.0.0 `Bridge.java` 541행 [원문]). APK 에서는 제스처 없이 `running` 일 가능성이 큽니다 [추론, 실기기 확인 필요].

```ts
const UNLOCK = ['pointerup', 'touchend', 'keydown', 'click'] as const;
function armUnlock() {
  const h = () => { void getCtx().resume().then(() => { if (getCtx().state === 'running') off(); }); };
  const off = () => UNLOCK.forEach(e => document.removeEventListener(e, h, true));
  UNLOCK.forEach(e => document.addEventListener(e, h, { capture: true, passive: true }));
}
// getCtx(): 처음 부를 때 new AudioContext({ latencyHint: 'interactive' }) 생성, 노이즈·IR 준비
// ctx.onstatechange: 소리를 켠 상태인데 running 이 아니면 armUnlock() 다시
```

### 6.2 iOS 사파리(웹판을 아이폰에서 열 때)

- 기본 오디오 세션이 ambient 라 무음 스위치를 켜면 Web Audio 가 안 들립니다. iOS 17 부터 `navigator.audioSession.type = 'playback'` 으로 바꿀 수 있다고 합니다 [요약 — WebKit 버그 트래커].
- W3C Audio Session 초안에서 'playback' 은 다른 재생과 섞이지 않고 다른 소리를 멈출 수 있는 배타적 형식입니다. 'ambient' 는 섞입니다 [원문].
- 게임은 ambient 를 유지하고 "무음 모드에서는 소리가 나지 않습니다"라고 안내하는 편이 낫습니다 [제안].

### 6.3 백그라운드 전환과 볼륨 키

- MDN: 모바일에서 다른 앱으로 넘어가면 `visibilitychange`(hidden)가 옵니다 [원문]. 다만 안드로이드 WebView 에서 이 이벤트가 꼭 오는지는 자료가 엇갈립니다 [요약·상충].
- Capacitor 9 소스 [원문]:
  - `BridgeActivity.onPause` 는 플러그인에 알리기만 하고 `WebView.onPause()` 를 부르지 않습니다.
  - 앱 상태 변경은 onResume(활성)과 onStop(비활성)에서 보냅니다.
  - 그래서 JS 쪽에서 멈추지 않으면 소리가 계속 날 수 있습니다.
- `@capacitor/app`(v9 문서) [원문]:
  - `appStateChange`: Android 에서 Activity 가 다시 시작되거나 멈출 때 옵니다.
  - `pause`·`resume`: Activity 가 일시정지·재개될 때 옵니다.
  - 웹에서는 `visibilitychange` 로 대신합니다.
  - 설치: `npm install @capacitor/app` 후 `npx cap sync`.
- 권장: 두 신호를 다 받아 `suspend()`/`resume()` 하고 스케줄러를 멈추고 다시 돌립니다. `suspend()` 는 오디오 장치를 놓아 CPU·배터리를 아낍니다 [원문 MDN].
- PC 에는 '창이 뒤에 있을 때 소리 끄기' 옵션을 두고 기본은 꺼 둡니다 [제안].
- `Activity.setVolumeControlStream(AudioManager.STREAM_MUSIC)` 은 하드웨어 볼륨 키가 바꿀 스트림을 정합니다 [원문 Android API]. 이걸 안 하면 소리가 없는 순간 볼륨 키가 벨소리를 바꿀 수 있습니다 [추론]. CI 가 만든 `MainActivity.java` 에 `onCreate` 를 덧붙이는 패치를 `android-brand.mjs` 에 넣습니다 [제안].

---

## 7. 성능 예산

- Adenot 의 정리(2016, 일부 낡았을 수 있음 [원문]):
  - 싼 노드: Gain, StereoPanner, Biquad.
  - 보통: Oscillator(파형을 바꿀 때 초기 비용).
  - 비싼 노드: Convolver(임펄스 길이에 비례, 버퍼를 내부 복사), HRTF Panner, Analyser(FFT).
  - 상수는 `.value` 로 바로 넣습니다. 자동화 이벤트가 쌓이면 느려지는 엔진이 있으니 소리마다 새 GainNode 를 씁니다.
  - 저사양에서는 컨볼버 대신 딜레이·올패스·저역통과를 쓰고, 무거운 처리는 OfflineAudioContext 로 미리 굽습니다.
  - 안드로이드 출력 지연은 약 12.5–150 ms 로 기기마다 다릅니다.
- 예산 [제안]: 효과음 동시 16개, 음악 활성 노드 60개 이하, 컨볼버는 공유 1개, Analyser 는 배포판에서 뺍니다.
- 저사양 모드 [제안]: 패드 음당 발진기 3 → 2개, 잔향 RT60 2.5 → 1.2 s(또는 딜레이), 데이터 펄스 끔.
- `latencyHint` 는 기본값 'interactive'(글리치 없는 가장 낮은 지연)를 유지합니다. 'playback' 은 전력을 아끼는 대신 지연이 큽니다 [원문 MDN].
- AudioBuffer 크기는 길이 × 채널 × 4바이트입니다 [원문]. 2.5 s 스테레오 48 kHz 임펄스는 약 0.96 MB 이고, 내부 복사가 더해집니다.
- 노이즈·임펄스는 늘 `ctx.sampleRate` 로 만듭니다. 스케줄러 루프에서 매 틱 배열·클로저를 새로 만들지 않습니다 [제안].

---

## 8. 음량 기준

- 업계 기준(2차 자료만 확인 [요약]):
  - Sony ASWG-R001: 가정용 −24 LKFS ±2, 휴대용 −18 LKFS ±2, true peak −1 dBTP 로 전해집니다.
  - ITU-R BS.2434(2018)도 같은 수치를 일반적인 게임 음량으로 언급한다고 합니다.
  - Meta 는 Quest 앱에 −16 LUFS 를 권하고, 모바일 −16 LUFS 를 인용하는 블로그도 있습니다.
- 이 게임 목표 [제안]: 휴대폰·웹 전체 믹스 −18~−16 LUFS(통합), 피크 −1 dBFS 이하.
- 버스 비율 [제안, 경험칙·출처 미확인]:
  - UI 핵심음 피크 −15~−18 dBFS
  - 음악 평균은 그보다 8~12 dB 아래
  - 말소리는 UI 와 같거나 2~3 dB 아래
  - 큰 사건은 −7 dBFS 이하
- 측정 [제안]: 개발 빌드에서 `MediaStreamAudioDestinationNode` + `MediaRecorder` 로 1분 녹음 → 라우드니스 측정(예: ffmpeg `ebur128`, 설치 여부 확인 필요).
- 첫 소리는 작게, 음악은 3 s 페이드 인으로 시작합니다. 기기 음량을 줄이게 만드는 시작은 피합니다(Microsoft 지침의 취지 [원문]).

---

## 9. 접근성 — 소리 끄기와 따로 조절

- **Game Accessibility Guidelines** [원문]:
  - 기본: 효과음·말소리·배경 음악을 따로 조절하거나 끌 수 있게 합니다.
  - 기본: 소리만으로 필수 정보를 전하지 않습니다. 소리를 끈 채 처음 해 보는 사람이 막히는지 시험합니다.
  - 중급: 말할 때 배경 소리를 낮게 유지합니다.
- **Xbox 접근성 지침 105**(2026-11-13 갱신 [원문]):
  - 음악, 보이스오버, 게임에 중요한 효과음, 배경 효과음, 내레이션, 음성 채팅을 각각 조절·음소거할 수 있게 합니다.
  - 모노 전환을 제공합니다.
  - 3초 넘는 오디오 사건은 멈출 수 있게 합니다.
- 그 밖:
  - Steam 은 음악·효과음·환경음·대사를 따로, 많을수록 좋다고 권합니다 [요약].
  - WCAG 1.4.2(A)는 자동으로 3초 넘게 나는 소리에 멈춤이나 시스템과 별개인 음량 조절을 요구합니다 [요약].
  - MDN 은 재생·음량·음소거 조작을 주고, 켬/끔 버튼은 `role="switch"` 로 표시하라고 권합니다 [원문].
- 이 게임의 설정 [제안]:
  - 전체 / 음악 / 효과음 / 카산드라 목소리: 각각 슬라이더와 음소거
  - 모노로 듣기
  - 창이 뒤에 있을 때 소리 끄기(PC)
  - 상단 바의 '소리 끔' 빠른 단추(첫 화면부터)
  - 저장은 `lr.settings.v1` 에 필드를 더합니다.
- 시각 짝 [제안]: 경보음에는 화면 가장자리의 붉은 맥동, 큰 사건에는 짧은 섬광 띠를 붙입니다(움직임 줄이기면 색 변화만).

---

## 10. 실기기 점검표

1. APK: 탭 전 `ctx.state` 로그, 홈·앱 전환·화면 끄기·전화 수신 때 멈춤과 복귀, 소리가 없을 때 볼륨 키 동작.
2. 웹(PC Chrome, 안드로이드 Chrome, iOS 사파리 무음 스위치 켬·끔): 첫 탭 전 무음, 첫 탭 뒤 재생.
3. 저사양 폰에서 지도 조작 중 음악 끊김 여부. 끊기면 앞당김 500 ms, 저사양 모드.
4. 폰 스피커·이어폰·PC 스피커·블루투스: 저음 소실, 2–5 kHz 찌름, 지연.
5. 소리를 끈 채 한 판(빠지는 정보 없는지), 효과음 폭주(동시 감염 수십 건) 때 제한과 리미터 동작.

---

## 11. 출처 (제목은 원어 그대로)

| # | 제목 / 저자 / 연도 | URL | 검증 |
|---|---|---|---|
| 1 | "A tale of two clocks" / Chris Wilson / web.dev(2013 첫 게재로 알려짐) | https://web.dev/articles/audio-scheduling | 원문 열람(날짜 미확인) |
| 2 | cwilso/metronome README / Chris Wilson | https://github.com/cwilso/metronome | 원문 열람 |
| 3 | "Advanced techniques: Creating and sequencing audio" / MDN | https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Advanced_techniques | 원문 열람 |
| 4 | "Web Audio API best practices" / MDN | https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices | 원문 열람 |
| 5 | "Autoplay guide for media and Web Audio APIs" / MDN | https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay | 원문 열람 |
| 6 | AudioContext·suspend()·DynamicsCompressorNode()·exponentialRampToValueAtTime()·cancelAndHoldAtTime()·visibilitychange / MDN | https://developer.mozilla.org/en-US/docs/Web/API/AudioContext | 원문 열람 |
| 7 | "Web Audio API" Editor's Draft / W3C Audio WG / 2026-11-17 | https://webaudio.github.io/web-audio-api/ | 원문 열람(AudioParam 절) |
| 8 | HTML Living Standard — User activation / WHATWG | https://html.spec.whatwg.org/multipage/interaction.html#activation-triggering-input-event | 원문 열람 |
| 9 | "Autoplay policy in Chrome" / François Beaufort / Chrome for Developers | https://developer.chrome.com/blog/autoplay | 원문 열람 |
| 10 | Chrome 88 timer throttling / Chrome for Developers / 2021 | https://developer.chrome.com/blog/timer-throttling-in-chrome-88 | 원문 열람(저자 미확인) |
| 11 | "Web Audio API performance and debugging notes" / Paul Adenot / 2016 | https://padenot.github.io/web-audio-perf/ | 원문 열람 |
| 12 | "Developing game audio with the Web Audio API" / Boris Smus / web.dev | https://web.dev/articles/webaudio-games | 원문 열람(연도 미확인) |
| 13 | "JavaScript Systems Music" / Tero Parviainen / 2016-07-28 | https://teropa.info/blog/2016/07/28/javascript-systems-music.html | 원문 열람(앞부분) |
| 14 | Tone.js `Reverb.ts` | https://github.com/Tonejs/Tone.js/blob/dev/Tone/effect/Reverb.ts | 원문 열람 |
| 15 | "Sound" (Windows UX Guidelines) / Microsoft / 2020 갱신 | https://learn.microsoft.com/en-us/windows/win32/uxguide/vis-sound | 원문 열람 |
| 16 | "Applying sound to UI" 등 / Material Design 2 | https://m2.material.io/design/sound/applying-sound-to-ui.html | 검색 요약만 |
| 17 | UI 소리 길이 정리 글(저자 불명) | https://skills.sh/doyoonear/skills-and-agents/ui-sound-design | 검색 요약만, 신뢰 낮음 |
| 18 | Celeste 대사 음향 스레드 / Kevin Regamey / 2021-07-17 | https://threadreaderapp.com/thread/1416483583053602816.html | 원문 열람(정리본) |
| 19 | "Springbound Devlog 4: Making critters talk" / Bryce Matsumori / 2025-02-07 | https://brycetown.substack.com/p/springbound-devlog-4-making-critters-talk | 원문 열람 |
| 20 | "How to: Animal Crossing dialogue sounds" / geolojosh / 2022 | https://itch.io/devlog/314373/how-to-animal-crossing-dialogue-sounds | 검색 요약만 |
| 21 | RPG Maker MZ "Flexible Message SE" | https://sirogamesdev.itch.io/flexible-message-se-mz | 검색 요약만 |
| 22 | Wikipedia: "Formant"(Catford 2001 표), "Equal-loudness contour", "Missing fundamental", "Shepard tone", "Phrygian mode", "Jaws (soundtrack)", "Adaptive music" | https://en.wikipedia.org/wiki/ + 각 제목(예: Formant, Equal-loudness_contour, Missing_fundamental, Shepard_tone, Phrygian_mode, Jaws_(soundtrack), Adaptive_music) | 원문 열람 |
| 23 | "Sound Cue Reference for Unreal Engine" / Epic Games | https://dev.epicgames.com/documentation/en-us/unreal-engine/sound-cue-reference-for-unreal-engine | 원문 열람 |
| 24 | "App Capacitor Plugin API"(v9) / Ionic | https://capacitorjs.com/docs/apis/app | 원문 열람 |
| 25 | `@capacitor/android` 9.0.0 소스(Bridge.java, BridgeActivity.java, App.java) | 프로젝트 `node_modules/@capacitor/android` | 원문 열람(로컬) |
| 26 | `Activity.setVolumeControlStream` / Android Developers | https://developer.android.com/reference/android/app/Activity#setVolumeControlStream(int) | 원문 열람 |
| 27 | "Audio Session" Editor's Draft / W3C Media WG / 2024-11-13 | https://w3c.github.io/audio-session/ | 원문 열람 |
| 28 | WebKit Bug 237322 "webaudio api is muted when the iOS ringer is muted" 등 | https://bugs.webkit.org/show_bug.cgi?id=237322 | 검색 요약만 |
| 29 | "Xbox Accessibility Guideline 105" / Microsoft / 2026-11-13 | https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/105 | 원문 열람 |
| 30 | Game Accessibility Guidelines(분리 음량 조절·소리만으로 정보 금지·말할 때 배경 소음) | https://gameaccessibilityguidelines.com/provide-separate-volume-controls-or-mutes-for-effects-speech-and-background-music/ | 원문 열람 |
| 31 | "Accessibility Features" / Steamworks | https://partner.steamgames.com/doc/accessibility_features | 검색 요약만 |
| 32 | "Understanding Success Criterion 1.4.2: Audio Control" / W3C WAI | https://www.w3.org/WAI/WCAG21/Understanding/audio-control.html | 검색 요약만 |
| 33 | Sony ASWG-R001(2차 블로그), ITU-R BS.2434(2018), Meta 음량 문서 | https://voxbooster.com/blog/game-loudness-lufs-compliance-statistics-2026/ | 검색 요약만(원 문서 미확인) |
| 34 | WebView visibilityState 블로그(2025) / Chromium 코드 리뷰 1409693010(2015) | https://lovemewithoutall.github.io/it/visibilityState-eng/ | 원문 열람(결론 상충) |

**확인하지 못한 것**: 언더테일의 실제 대사음 처리, FMOD·Wwise 인스턴스 제한 공식 문서, 'A Tale of Two Clocks'·Smus 글의 첫 게재 날짜, 휴대폰 스피커 저역 한계의 측정 자료(전화기 300 Hz 사례로 대신함), 프리지안의 정서와 버스 음량 비율(관례로만 둠), 안드로이드 WebView 의 visibilitychange 동작과 Capacitor 의 AudioContext 초기 상태(실기기 확인 필요).
