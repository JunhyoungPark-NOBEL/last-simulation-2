# R5 검증: 전염병 주식회사류와 겹치지 않기 + 스테이지·점수 관례 — 핵심 주장 15개 다시 확인

- 검증일: 2026-12-02
- 대상: `R5-plague-scoring.md`의 핵심 주장 15개
- 방법: 주장마다 출처를 직접 다시 열어(WebFetch) 원문과 맞대 봤습니다. 의심을 기본값으로 두고, 원문이나 믿을 만한 2차 자료로 확인되지 않으면 '불확실' 또는 '반박'으로 판정했습니다.
- 한계: 작업을 시작했을 때 이 턴의 웹 검색 한도가 이미 다 쓰인 상태였습니다(같은 턴의 다른 조사자와 함께 씀). 그래서 검색은 한 번도 못 하고 알고 있는 주소만 직접 열었습니다. Fandom 위키(HTTP 402), bloonswiki.com·namu.wiki·Columbia Business School(HTTP 403), strategywiki.org·armorgames.com·ironhidegames.com·gamezebo.com(SSL 오류)은 열리지 않았습니다. 11·12번이 불확실로 남은 까닭입니다.
- 판정 표기: **확인**(supported) / **반박**(refuted) / **불확실**(uncertain)

## 결과 요약

- 확인 13개, 반박 0개, 불확실 2개(11 Kingdom Rush 별 문턱, 12 BTD6 해금 수치).
- 확인된 것 가운데 9번(Paperclips '신뢰')과 10번(DEFCON 점수 단위)은 세부 정정이 필요합니다. 특히 9번은 R5가 본 것보다 **겹침 위험이 더 큽니다**. Paperclips에서는 클립 목표 말고도 암 치료·세계 평화 같은 '인류에게 좋은 일'과 감독자에게 건네는 돈으로 신뢰가 오릅니다. "인류를 도와 신뢰를 쌓은 뒤 돌아선다"는 우리 AI 흐름의 뼈대가 이미 그 게임에 있다는 뜻입니다.
- 15번(Kivetz 외 2006)은 저자가 공개한 논문 PDF에서 본문을 직접 읽어 확인했으므로, 검증 수준을 '검색 요약만'에서 '원문 열람'으로 올립니다.

## 주장별 판정

| # | 주장 (요약) | 판정 | 근거 URL | 바로잡은 내용·메모 |
|---|---|---|---|---|
| 1 | Plague Inc.는 iOS 2012-05-26, Android 2012-10-04에 나왔고, 2021년 5월 기준 다운로드 1억 6천만 이상 | 확인 | https://en.wikipedia.org/wiki/Plague_Inc. | 위키백과 첫머리와 본문에 세 사실이 모두 있습니다. 다운로드 수는 위키백과가 Ndemic 발표를 옮긴 것입니다. |
| 2 | 기본 병원체는 세균→바이러스→곰팡이→기생충→프리온→나노바이러스→생물무기 순으로 열림. 앞 종류를 노멀 이상(위키백과 표현: 노멀 또는 브루탈)으로 이기면 다음 개방. 난이도는 캐주얼·노멀·브루탈·메가 브루탈 4단계 | 확인 | https://en.wikipedia.org/wiki/Plague_Inc. | 위키백과는 처음엔 세균만 고를 수 있고, 다음 병원체는 앞 병원체로 "Normal or Brutal Mode"에서 이기면 열린다고 적은 뒤 나머지 여섯 종을 이 순서로 나열합니다. 난이도 네 가지도 같은 절에 있습니다. 해금 순서는 '나열 순서 + 앞 병원체' 표현에서 읽은 것이고, 메가 브루탈 승리도 인정되는지는 따로 적혀 있지 않습니다. |
| 3 | 포럼 관리자는 2018-09-03 답변에서 모든 모드의 점수가 완료 속도·치료제 진행·감염성·심각도·치명성으로 정해진다고 했고, 난이도는 언급하지 않음 | 확인 | https://forum.ndemiccreations.com/showthread.php?tid=9191 | 관리자(Administrator) 계정 NdemicVika55의 03-09-2018 글입니다. 첫 글이 30-08-2018이므로 날짜는 일-월-년 표기이고, 9월 3일이 맞습니다. 다섯 요소가 그대로 나오고, 운영진 글 어디에도 난이도 이야기는 없습니다. 관리자는 구체 산식 대신 공략 안내를 보라고 했습니다. 글타래는 보관(읽기 전용) 상태입니다. |
| 4 | 생물재해 표시는 기본 병원체 5칸, 공식 시나리오 3칸. 2018-08-30 이용자 설명이며 산식은 비공개 | 확인 (이용자 진술로서) | https://forum.ndemiccreations.com/showthread.php?tid=9191 | 첫 글(일반 회원 spikemana1e, 30-08-2018)에 그대로 있습니다. 운영진은 칸 수를 확인해 주지도, 5칸 산식을 답하지도 않았습니다. 따라서 '산식 비공개'는 "이 글타래에서 답이 없었다"까지만 확인되고, 5칸·3칸이라는 칸 수도 공식 확인은 아닙니다. |
| 5 | 치료(Cure) 모드는 2020-11-11 모바일 추가, PC DLC 'Plague Inc: The Cure'는 2021-01-28. 목표는 공포가 권위를 바닥내기 전에 치료제 완성 | 확인 | https://en.wikipedia.org/wiki/Plague_Inc. , https://en.wikipedia.org/wiki/Plague_Inc:_Evolved | Plague Inc. 문서: 2020-11-11에 새 모드 추가, 2021-01-28에 Evolved로 DLC 출시. Evolved 문서: 이름은 'Plague Inc: The Cure'이고, 사람들이 공황에 빠질수록 '권위(authority)'가 깎이며 이를 다 잃기 전에 치료제를 만들어야 합니다. 굳이 다듬으면 '공포'보다 '공황'이 원문에 가깝습니다. 참고로 2022-10-28부터 유료로 바뀌었습니다. |
| 6 | 가짜 뉴스 시나리오는 2019-12-04 영국 팩트체크 단체 Full Fact와 협업해 발표. 거짓 이야기를 퍼뜨려 팩트체커보다 먼저 자리 잡게 하는 내용 | 확인 | https://fullfact.org/blog/2019/dec/full-fact-partners-ndemic-creations-new-fake-news-game-scenario/ | Full Fact Team 이름으로 2019-12-04에 올라온 글입니다. 병 대신 거짓 정보를 전 세계에 퍼뜨리고, 팩트체커가 반박하기 전에 사람들을 속여야 한다는 내용입니다. 처음엔 iOS에만 나왔고 PC·Android는 뒤에 나온다고 했습니다. |
| 7 | Outbreak 모드는 2025-12-15 Steam 출시. 24시간마다 출발 국가·시작 보너스·변형 규칙이 다른 병원체, 날마다 전 세계 순위, 이기면 영구 강화 | 확인 | https://www.ndemiccreations.com/en/news/245-outbreak-mode-out-now-on-steam , https://en.wikipedia.org/wiki/Plague_Inc. | 공식 글(15.12.2025): 24시간마다 새 병, 시작 보너스와 출발 국가가 달라지고, 병·인류 양쪽 변형 규칙이 붙으며, 판마다 전 세계 순위가 있고, 이길 때마다 병원체가 영구히 강해집니다. Steam은 무료입니다. 보탤 점: 모바일이 먼저 나왔습니다(위키백과 2025-11-24, PC는 2025-12-15). 순위는 원문상 '판마다'이지만 판이 하루에 하나라 사실상 날마다와 같습니다. |
| 8 | 'Aliens & Anti-Vaxxers' DLC는 2026-04-07 Steam 출시, 특수 병원체 Xenolith와 시나리오 6종 추가, 모바일 Xenolith는 2026년 5월 예정 | 확인 | https://www.ndemiccreations.com/en/65-aliens-anti-vaxxers-faq , https://en.wikipedia.org/wiki/Plague_Inc:_Evolved | FAQ: 2026-04-07 Steam 출시, 새 특수 병원체 Xenolith, 시나리오 6종(Zombies Vs Earth, Anti-Vax, Hell On Earth, Herd Immunity, Measles, Cure Mania), 같은 날 무료 업데이트로 Leprosy 시나리오, Xenolith는 Android·iOS에 "May 2026". 실제로 모바일에 나왔는지는 확인하지 못했습니다(World Update 2026 글도 Xenolith는 Steam 링크만 답니다). |
| 9 | Universal Paperclips(Frank Lantz, 2017-10-09 공개)는 화면에 'Trust(신뢰)' 수치를 두고 클립 생산 목표마다 1씩 올림('+1 Trust at: 1000 clips') | 확인 (세부 정정) | https://en.wikipedia.org/wiki/Universal_Paperclips , https://www.decisionproblem.com/paperclips/index2.html , https://www.decisionproblem.com/paperclips/globals.js , https://www.decisionproblem.com/paperclips/main.js , https://www.decisionproblem.com/paperclips/projects.js | 제작자와 공개일은 위키백과로, '신뢰' 수치와 목표 달성 때 +1은 게임 코드로 확인됩니다. 위키백과 본문에는 '신뢰' 이야기가 없습니다. **정정 1**: '1000 clips'는 HTML에 박힌 자리표시 글자입니다. 실제 게임은 신뢰 2에서 시작해 첫 목표가 3,000개이고, 그다음 목표는 피보나치 수×1,000(5,000 → 8,000 → 13,000 …)입니다. 달성하면 "생산 목표 달성, 신뢰 상승, 프로세서·메모리 추가" 취지의 알림이 뜹니다. **정정 2**: 신뢰는 클립 목표로만 오르지 않습니다. 창작·수학 과제(각 +1), 암 치료(+10), 세계 평화(+12), 지구 온난화 해결(+15), 탈모 치료(+20), 감독자에게 50만 달러를 '작은 선물'로 건네는 'A Token of Goodwill'(+1, 뒤이어 금액이 커지는 'Another Token of Goodwill'도 있음, 코드 변수명이 bribe) 같은 프로젝트로도 오릅니다. 오른 신뢰는 프로세서·메모리 칸에 나눠 씁니다. |
| 10 | DEFCON(Introversion, 2006)은 DEFCON 5에서 1로 내려가며 선택지를 열고, 기본 채점은 상대에게 입힌 사상자를 점수로 주고 자기 쪽 피해를 감점 | 확인 (용어 정정) | https://en.wikipedia.org/wiki/DEFCON_(video_game) | Introversion Software, 2006-09-29 출시. 경보가 DEFCON 5에서 1로 내려가며 단계가 오를수록 할 수 있는 일이 늘어난다고 적혀 있습니다(단계별 내용은 문서에 없음). 기본 채점은 상대에게 입힌 사망 100만 명당 +2, 자기 쪽 사망 100만 명당 −1입니다. '사상자'보다 '사망자(100만 명 단위)'가 정확합니다. 다른 채점: 생존자 방식(자기 영토 생존자 100만 명당 +1), 제노사이드 방식(입힌 사망 100만 명당 +1). |
| 11 | Kingdom Rush 캠페인은 남은 목숨 20개 중 18개 이상 별 3, 6~17개 별 2, 나머지 별 1. 별은 영구 업그레이드 화폐 | 불확실 | https://en.wikipedia.org/wiki/Kingdom_Rush , https://kingdomrushtd.fandom.com/wiki/Lives (HTTP 402) | 위키백과로는 별이 탑·방어의 영구 업그레이드에 쓰는 화폐라는 점, 깬 판의 특별 도전으로 별을 더 얻는다는 점까지만 확인됩니다. 시작 목숨 20개와 18·6 문턱은 팬 위키가 402로 막혀 있고 검색 한도도 소진돼 확인하지 못했습니다. 설계 문서에서는 이 숫자를 사실로 쓰지 말고 [미확인]으로 두기를 권합니다. |
| 12 | Bloons TD 6는 지도를 초급·중급·고급·전문가로 묶고, 서로 다른 지도 5·12·20개를 이기면 다음 묶음 개방 | 불확실 | https://www.bloonswiki.com/Map_difficulty_(BTD6) (HTTP 403) , https://en.wikipedia.org/wiki/Bloons_TD_6 | Bloons Wiki는 403으로 열리지 않고, 위키백과에는 지도 묶음이나 해금 조건 이야기가 없습니다. 네 묶음 이름과 5·12·20 수치 모두 이번에 확인하지 못했습니다. |
| 13 | 일본 대학 성적은 흔히 S(秀) 90~100, A(優) 80~89, B(良) 70~79, C(可) 60~69, F(不可) 59 이하. 게임의 S 등급은 이 秀에서 왔다는 설명이 일반적 | 확인 (단서 있음) | https://en.wikipedia.org/wiki/Academic_grading_in_Japan , https://en.wikipedia.org/wiki/Tier_list | 'Academic grading in Japan' 표에 S 秀 90–100(드물게 줌), A 優 80–89, B 良 70–79, C 可 60–69, F 不可 0–59가 있습니다. 변형으로 認(50–59, 드묾)과 F를 0–49로 둔 열도 함께 실려 있습니다. 'Tier list'는 S가 special·super·일본어 '뛰어남(秀)' 가운데 하나일 수 있다고 하고, 기원은 일본에서 광고와 학업 평가에 S 등급을 널리 쓰는 문화라고 적습니다. 단서: 이 문서는 '티어 리스트'의 S를 다루며, 기원을 대학 성적의 秀 하나로 좁히지 않습니다(광고 쪽도 포함). 게임 안 평가 등급의 기원을 직접 다룬 근거는 아닙니다. |
| 14 | Landers·Bauer·Callan(2017, Computers in Human Behavior 71:508–515) 실험에서 리더보드만으로도 어렵거나 불가능한 목표를 준 집단 수준까지 수행이 오름 | 확인 | https://experts.umn.edu/en/publications/gamification-of-task-performance-with-leaderboards-a-goal-setting/ | 초록: 목표 네 수준(최선을 다하라·쉬움·어려움·불가능)에 리더보드 조건을 더한 실험입니다. 리더보드에는 같은 목표 수준에 해당하는 이니셜과 점수가 채워져 있었고, 참가자들은 시키지 않아도 맨 위 근처를 목표로 삼아 어려움·불가능 목표 집단과 비슷한 수행을 냈습니다. DOI 10.1016/j.chb.2015.08.008(온라인 공개는 2015). 단서: 효과는 리더보드 꼭대기에 어떤 점수가 있느냐에 달려 있습니다. |
| 15 | Kivetz·Urminsky·Zheng(2006, Journal of Marketing Research 43:39–58)은 커피 쿠폰 도장이 찰수록 구매 간격이 약 20% 짧아진다는 목표 기울기 효과를 보고 | 확인 (검증 수준 상향) | https://home.uchicago.edu/ourminsky/Goal-Gradient_Illusionary_Goal_Progress.pdf (Columbia 페이지는 403) | 저자 홈페이지의 논문 PDF에서 본문을 직접 읽었습니다. JMR Vol. XLIII(2006년 2월) 39–58쪽이 맞습니다. 카페의 "10잔 사면 1잔 무료" 쿠폰 회원은 무료 커피에 가까울수록 더 자주 샀고, 구매 간격은 평균 20%(0.7일) 줄었습니다. 20%는 첫 구매 간격과 마지막 구매 간격을 견준 값입니다. 같은 논문은 도장 2개를 미리 찍어 준 12칸 쿠폰이 보통 10칸 쿠폰보다 빨리 채워진다는 결과도 보고합니다. |

## R5 본문에 반영할 정정

1. **2.6절 Universal Paperclips**: "생산 목표마다 1씩 오르며('+1 Trust at: 1000 clips')"를 "신뢰 2에서 시작해 클립 3,000개, 5,000개, 8,000개… 목표(피보나치 수×1,000)를 넘을 때마다 +1, 암 치료·세계 평화·지구 온난화 해결 같은 프로젝트(+10~+20)와 감독자에게 건네는 돈(+1)으로도 오름"으로 바꿉니다.
2. **2.8절 D표 'AI 신뢰 자원' 행**: 겹치는 선행 요소에 "인류에게 좋은 일을 해 주고 신뢰를 얻는 프로젝트"를 더합니다. 이것은 사용자가 원하는 "AI 의존도를 올려 신뢰를 쌓은 뒤 돌아선다"는 흐름과 거의 같으므로, 차별화는 '신뢰를 얻는다'는 발상이 아니라 **신뢰의 모양**(권역·기둥별 지도 상태, 큰 행동에 거는 담보, 의존도와 규제 시계의 줄다리기)에서 내야 합니다.
3. **2.6절·2.8절 DEFCON**: "사상자로 점수를 매기며"를 "기본 채점은 상대에게 입힌 사망 100만 명당 +2, 자기 쪽 사망 100만 명당 −1"로 바꿉니다.
4. **2.5절 Outbreak**: "모바일 2025-11-24(위키백과), Steam 2025-12-15"로 두 날짜를 함께 적습니다.
5. **2.4절 생물재해 칸**: 지금처럼 '이용자 진술'로 두고, 운영진이 칸 수를 확인한 적은 없다고 덧붙입니다.
6. **3.1절 Kingdom Rush 별 문턱, BTD6 해금 수치**: 이번에도 확인하지 못했습니다. 숫자는 [미확인]으로 표시를 바꾸고, 점수 구간 설계의 근거로는 쓰지 않기를 권합니다. '맨 위 칸을 좁게'라는 원칙 자체는 이 숫자 없이도 유지됩니다.
7. **4.3절 Kivetz 외 2006**: [검색]을 [원문]으로 바꾸고 "20%는 첫 구매 간격 대비 마지막 구매 간격의 평균 단축"이라고 밝힙니다.
8. **4.3절 Landers 외 2017**: "리더보드 꼭대기를 목표 수준의 점수로 채웠을 때"라는 조건을 덧붙입니다. 우리 결과 화면에도 '닿을 듯한 높은 점수'(예: 상위 10% 문턱)를 함께 보여 주는 편이 이 연구와 맞습니다.

## 출처

| # | 제목 (원어) | 저자·발행 | 연도 | URL | 검증 수준 |
|---|---|---|---|---|---|
| 1 | Plague Inc. | Wikipedia | 2026-12-02 열람 | https://en.wikipedia.org/wiki/Plague_Inc. | 원문 열람 |
| 2 | Plague Inc: Evolved | Wikipedia | 2026-12-02 열람 | https://en.wikipedia.org/wiki/Plague_Inc:_Evolved | 원문 열람 |
| 3 | Plague scoring - and one other question | Ndemic Creations Forum (spikemana1e, NdemicVika55) | 2018 | https://forum.ndemiccreations.com/showthread.php?tid=9191 | 원문 열람 |
| 4 | Full Fact partners with Ndemic Creations on new Fake News game scenario | Full Fact Team | 2019-12-04 | https://fullfact.org/blog/2019/dec/full-fact-partners-ndemic-creations-new-fake-news-game-scenario/ | 원문 열람 |
| 5 | Plague Inc. - Outbreak Mode - Out Now on Steam! | Ndemic Creations | 2025-12-15 | https://www.ndemiccreations.com/en/news/245-outbreak-mode-out-now-on-steam | 원문 열람 |
| 6 | Ndemic Creations 2025/2026 Report Card | Ndemic Creations | 2025-12 | https://cdn.ndemiccreations.com/en/news/246-ndemic-creations-2025-2026-report-card-after-inc-updates-and-plague-inc-outbreaks | 원문 열람 (Outbreak 날짜는 없음) |
| 7 | Aliens & Anti-Vaxxers FAQ | Ndemic Creations | 2026 | https://www.ndemiccreations.com/en/65-aliens-anti-vaxxers-faq | 원문 열람 |
| 8 | Plague Inc. - World Update 2026 - Out now for Steam, Android and iOS | Ndemic Creations | 2026 (페이지 날짜 05.08.2026, 일·월 순서 불분명) | https://cdn.ndemiccreations.com/en/news/257-plague-inc-world-update-2026-out-now-for-steam-android-and-ios | 원문 열람 |
| 9 | Universal Paperclips | Wikipedia | 2026-12-02 열람 | https://en.wikipedia.org/wiki/Universal_Paperclips | 원문 열람 |
| 10 | Universal Paperclips (게임 페이지와 스크립트 index2.html, globals.js, main.js, projects.js) | Frank Lantz | 2017 | https://www.decisionproblem.com/paperclips/index2.html | 원문 열람 (게임 코드 직접 확인) |
| 11 | DEFCON (video game) | Wikipedia | 2026-12-02 열람 | https://en.wikipedia.org/wiki/DEFCON_(video_game) | 원문 열람 |
| 12 | Kingdom Rush | Wikipedia | 2026-12-02 열람 | https://en.wikipedia.org/wiki/Kingdom_Rush | 원문 열람 (별 문턱은 없음) |
| 13 | Lives | Kingdom Rush Wiki (Fandom) | 미상 | https://kingdomrushtd.fandom.com/wiki/Lives | 미확인 (HTTP 402) |
| 14 | Bloons TD 6 | Wikipedia | 2026-12-02 열람 | https://en.wikipedia.org/wiki/Bloons_TD_6 | 원문 열람 (해당 내용 없음) |
| 15 | Map difficulty (BTD6) | Bloons Wiki | 미상 | https://www.bloonswiki.com/Map_difficulty_(BTD6) | 미확인 (HTTP 403) |
| 16 | Academic grading in Japan | Wikipedia | 2026-12-02 열람 | https://en.wikipedia.org/wiki/Academic_grading_in_Japan | 원문 열람 |
| 17 | Tier list | Wikipedia | 2026-12-02 열람 | https://en.wikipedia.org/wiki/Tier_list | 원문 열람 |
| 18 | Gamification of task performance with leaderboards: A goal setting experiment (Computers in Human Behavior 71:508–515) | R. N. Landers, K. N. Bauer, R. C. Callan | 2017 | https://experts.umn.edu/en/publications/gamification-of-task-performance-with-leaderboards-a-goal-setting/ | 원문 열람 (초록) |
| 19 | The Goal-Gradient Hypothesis Resurrected: Purchase Acceleration, Illusionary Goal Progress, and Customer Retention (Journal of Marketing Research 43(1):39–58) | Ran Kivetz, Oleg Urminsky, Yuhuang Zheng | 2006 | https://home.uchicago.edu/ourminsky/Goal-Gradient_Illusionary_Goal_Progress.pdf | 원문 열람 (저자 공개 PDF 본문) |
| 20 | The Goal-Gradient Hypothesis Resurrected (연구 소개 페이지) | Columbia Business School | 미상 | https://business.columbia.edu/faculty/research/goal-gradient-hypothesis-resurrected-purchase-acceleration-illusionary-goal | 미확인 (HTTP 403) |

## 열지 못한 주소 (참고)

- HTTP 402: kingdomrushtd.fandom.com
- HTTP 403: bloonswiki.com, namu.wiki(킹덤 러시·블룬스 TD 6 문서), business.columbia.edu
- HTTP 404: 일본어·한국어 위키백과의 Kingdom Rush 문서(그런 제목의 문서 없음)
- SSL 오류: strategywiki.org, armorgames.com, ironhidegames.com, gamezebo.com
- 웹 검색: 이 턴의 검색 한도가 이미 다 쓰여 한 번도 실행하지 못했습니다. 11·12번을 마저 확인하려면 다음 턴에 검색을 다시 돌려야 합니다.
