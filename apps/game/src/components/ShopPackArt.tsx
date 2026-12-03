import { useId } from 'react';

type Paint = (name: string) => string;
const ink = '#171e27';

/** 접힌 야전 지도, 말랑한 캔버스 덮개와 가죽 버클. */
function FieldSatchel({ paint }: { paint: Paint }) {
  return <>
    <path d="M55 52 Q44 36 57 28 Q76 15 119 23 L134 40" fill="none" stroke={ink} strokeWidth="9" />
    <path d="M55 50 Q47 36 59 30 Q80 19 117 25 L131 39" fill="none" stroke="#94724b" strokeWidth="4.6" />
    <path d="M62 32 69 23 Q89 17 106 20 L111 25 Q82 24 65 36Z" fill="#493a31" strokeWidth="1.8" />
    <path d="m101 42 8-19 12 3 9-4 14 6-10 23Z" fill="#e5d7ab" strokeWidth="2.4" />
    <path d="m117 28-5 14m16-16-6 17" fill="none" stroke="#b7a981" strokeWidth="1.6" />
    <path d="m111 34 6-2 6 6 10-5" fill="none" stroke="#7a9985" strokeWidth="1.8" />

    <path d="M41 53 Q40 47 48 43 L119 32 Q135 30 147 35 L157 45 Q163 54 165 82 Q166 91 157 97 L140 106 66 115 Q50 115 47 106 Q39 91 41 53Z"
      fill={paint('canvas')} strokeWidth="3.5" />
    <path d="M134 44 Q149 36 156 45 Q163 58 164 82 Q165 90 157 95 L140 105 Q145 87 136 54Z" fill="#687151" />
    <path d="M140 54 Q153 48 157 54 L160 79 Q155 83 146 85 M147 91 158 86" stroke="#424a3d" strokeWidth="1.5" fill="none" />
    <path d="M44 70 Q44 96 54 106 L65 111 137 101 Q133 106 122 109 L65 115 Q49 113 47 106Z" fill="#586147" strokeWidth="1.5" />
    <path d="m54 76 12 7-8 6m70-14-8 6 10 6" fill="none" stroke="#7a7c56" strokeWidth="1.6" />
    <path d="M40 54 Q39 46 50 42 L121 32 Q136 30 143 36 Q137 41 138 48 L140 63 Q141 70 134 74 L64 86 Q48 87 45 80Z"
      fill={paint('flap')} strokeWidth="3.2" />
    <path d="M44 52 Q45 47 53 46 L119 36 Q129 34 134 35" fill="none" stroke="#ede6bb" strokeWidth="2.8" />
    <path d="M49 65 51 75 Q54 81 62 81 L132 69" fill="none" stroke="#666a43" strokeWidth="1.3" strokeDasharray="3 3" />

    <path d="m59 43 9-2 8 35 1 17-3 5-6-1-3-19Z M111 35l9-2 9 31 2 18-3 5-7-1-2-20Z"
      fill={paint('hide')} strokeWidth="2.2" />
    <path d="m63 46 6 26m46-34 8 24" fill="none" stroke="#e7bf7c" strokeWidth="1.4" />
    <g fill={paint('hardware')} strokeWidth="1.7">
      <path d="m64 73 12-2 2 12-12 2Z" /><path d="m118 63 12-2 2 12-12 2Z" />
    </g>
    <path d="m68 78 7-1m47-9 7-1" stroke="#54402d" strokeWidth="2.8" />
    <path d="m78 86 31-5 3 14 Q111 98 106 99 L84 103 Q80 102 80 99Z" fill="#a2a278" strokeWidth="2" />
    <path d="m78 86 31-5 1 5-14 6-16-1Z" fill="#c0bc8b" strokeWidth="1.6" />
    <circle cx="95" cy="89.7" r="1.8" fill="#c79b56" strokeWidth="1" />
    <path d="m48 73-8 3 1 19 6 4 6-4-2-16Z" fill="#88724d" strokeWidth="2.1" />
  </>;
}

/** 모서리마다 완충재가 있는 원정 케이스. 파란 외장과 가운데의 황동 잠금쇠가 한눈에 읽힌다. */
function ExpeditionCase({ paint }: { paint: Paint }) {
  return <>
    <path d="m109 42 2-19 21 1 6-6 24 2-8 32Z" fill="#bc9863" strokeWidth="2.6" />
    <path d="m119 41 2-24 29-2 7 7-1 22Z" fill="#d6dedc" strokeWidth="2" />
    <path d="m150 15-1 8 8-1m-31 5 14-1m-15 6 21-2" fill="none" stroke="#728b97" strokeWidth="1.7" />
    <path d="M56 47 55 34 Q55 29 60 27 L91 21 Q95 21 99 25 L106 36 99 39 92 29 63 34 64 45Z" fill="#364757" strokeWidth="3" />
    <path d="m62 29 27-5 5 2" fill="none" stroke="#9eaeb5" strokeWidth="2" />

    <path d="m30 51 23-12 83-12 34 12 3 9 1 41-8 9-36 14-83-7-11-7Z" fill="#2a475b" strokeWidth="3.5" />
    <path d="m35 52 91 5 8 7-2 40-7 7-79-7-9-6Z" fill={paint('enamel')} />
    <path d="m126 57 41-16 5 6 2 41-7 9-36 13 2-45Z" fill={paint('blueSide')} />
    <path d="m30 51 23-12 83-12 34 12-43 20Z" fill={paint('blueTop')} strokeWidth="2.8" />
    <path d="m47 49 11-6 74-11 21 7-29 12Z" fill="#6697ad" stroke="#314f62" strokeWidth="1.5" />
    <path d="m53 46 74-11m-59 12 70-11" fill="none" stroke="#aed1d8" strokeWidth="1.5" />
    <path d="m34 61 94 7 43-17m-41 17 1 7" fill="none" stroke="#1d3441" strokeWidth="3.2" />
    <path d="m38 64 90 7m8-6 31-11" fill="none" stroke="#8bc1cf" strokeWidth="1.5" />
    <path d="m49 76 67 6-1 18-65-6Z" fill="#3c6c86" strokeWidth="1.4" />
    <path d="m54 80 8 1-1 10-7-1Zm13 1 8 1-1 10-7-1Zm34 3 8 1-1 10-7-1Z" fill="#294e66" stroke="#2b5168" strokeWidth="1" />
    <path d="m142 71 21-8 1 16-22 9Z" fill="#213e50" strokeWidth="1.5" />
    <path d="m147 72 12-5m-12 10 12-5" stroke="#82a8b8" fill="none" strokeWidth="1.7" />
    <g fill="#384c59" strokeWidth="2.5">
      <path d="m30 51 10-5 8 2-6 7 1 12-10-1Z" /><path d="m119 55 12-1 10-4 2 7-11 7-9-1Z" />
      <path d="m161 40 8-2 5 9-2 11-7 2 1-12Z" />
      <path d="m36 89 9 1 3 8 9 2 1 6-13-1-9-7Z" />
      <path d="m118 99 10-2 8-4-1 10-9 9-12-2Z" /><path d="m166 83 8-3v10l-7 9-7 2 2-10Z" />
    </g>
    <path d="m70 59 20 1 3 4-1 12-4 4-14-1-4-5Z" fill="#283742" strokeWidth="2.3" />
    <path d="m73 60 16 1-1 11-3 3-10-1-2-3Z" fill={paint('hardware')} strokeWidth="2" />
    <path d="m77 64 8 1m-7 5 5 .5" stroke="#825b30" strokeWidth="1.9" />
    <g fill="#a6b7b9" strokeWidth=".9"><circle cx="39" cy="58" r="1.8" /><circle cx="127" cy="60" r="1.8" /><circle cx="127" cy="105" r="1.8" /></g>
  </>;
}

/** 두꺼운 흑연색 금고 문과 돌출된 계기. 금속 모따기와 눈금으로 재질을 구분한다. */
function ScientificVault({ paint }: { paint: Paint }) {
  return <>
    <path d="m46 98 14 1 3 11-13 1-5-5Zm72 6 16-4 1 12-13 4-5-4Zm33-9 11-5-1 11-9 4Z" fill="#293038" strokeWidth="2.6" />
    <path d="m36 46 10-13 27-12 62-4 28 11 8 11 1 43-8 12-34 15-74 3-15-11-5-14Z"
      fill="#343941" strokeWidth="3.7" />
    <path d="m46 33 27-12 62-4 28 11-35 16Z" fill={paint('graphiteTop')} />
    <path d="m128 44 35-16 8 11-1 43-7 10-32 16-7-10Z" fill={paint('graphite')} />
    <path d="m42 43 8-9 67 3 13 9 3 49-8 12-68 3-14-10-5-15Z" fill={paint('goldRim')} strokeWidth="2.8" />
    <path d="m48 48 7-7 58 2 11 8 3 41-7 10-60 2-11-8-4-16Z" fill="#293640" strokeWidth="2.8" />
    <path d="m54 48 59 1 6 5 3 34-4 9-56 2-8-6-3-15Z" fill={paint('graphite')} stroke="#5a6266" strokeWidth="1.7" />
    <path d="m53 35 62 3 11 8m-79 5-2 26m10 26 7 4 52-2" fill="none" stroke="#fff0b2" strokeWidth="2" />
    <path d="m71 25 55-5 15 5-13 6-50 2Z" fill="#303e49" strokeWidth="1.5" />
    <path d="m80 26 41-4m-33 7 38-3" stroke="#abb6b3" strokeWidth="1.5" />
    <path d="m157 31 5-1 6 9-31 15-4-6Z" fill={paint('hardware')} strokeWidth="2.1" />
    <path d="m137 61 26-12v25l-26 14Z" fill="#1c272e" stroke="#58616a" strokeWidth="1.6" />
    <path d="m142 65 16-8m-16 15 16-8m-15 15 15-7" fill="none" stroke="#78888c" strokeWidth="2.5" />
    <path d="m138 97 26-13-2 7-25 13Z" fill="#a67c44" strokeWidth="1.6" />
    <path d="m47 58 10-1 1 11-10 1Zm2 22 10-1 1 11-10 1Z" fill={paint('hardware')} strokeWidth="2" />

    <g transform="translate(88 71) rotate(-5) scale(1 .94)">
      <circle r="26" fill="#151d26" strokeWidth="2.5" />
      <circle cy="-1" r="24.5" fill={paint('goldRim')} strokeWidth="1.8" />
      <circle cy="-1" r="18.8" fill="#253239" strokeWidth="1.6" />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={i % 3 === 0 ? 'M0 -17V-14' : 'M0 -17V-15'}
        transform={`rotate(${i * 30} 0 -1)`} stroke={i % 3 === 0 ? '#ffe3a0' : '#9fa8a3'} strokeWidth={i % 3 === 0 ? 2 : 1.3} />)}
      <circle cy="-1" r="11.6" fill={paint('hardware')} strokeWidth="1.8" />
      <path d="m-7 5-1-4L5-12l6-1 1 6L0 5Z" fill="#be944f" strokeWidth="1.7" />
      <path d="m-6 2 12-12 3-1" fill="none" stroke="#ffe7a1" strokeWidth="1.8" />
      <circle cy="-1" r="3.5" fill="#33424a" strokeWidth="1.1" />
    </g>
    <path d="m114 55 4 .2m-2 38 4-.2" stroke="#7bd9d0" strokeWidth="2.4" />
  </>;
}

const finishes = {
  canvas: ['#c8c397', '#a39f71', '#737652'],
  flap: ['#e0d4a3', '#beb486', '#909369'],
  hide: ['#d5aa75', '#a77b4e', '#795939'],
  hardware: ['#ffdf91', '#dab166', '#99713b'],
  enamel: ['#83b3c4', '#58859c', '#365e78'],
  blueSide: ['#5d8aa4', '#3c647c', '#294759'],
  blueTop: ['#b2ced0', '#8fb3c4', '#6f98aa'],
  graphiteTop: ['#a0a5a0', '#717c7d', '#56616b'],
  graphite: ['#57626a', '#3b464e', '#222c35'],
  goldRim: ['#ffdf95', '#e9b85d', '#a57239'],
};

export function ShopPackArt({ id }: { id: string }) {
  const prefix = useId().replace(/:/g, '');
  const paint = (name: string) => `url(#${prefix}-${name})`;
  return <svg className="shop-pack-art" viewBox="0 0 200 125" aria-hidden="true" focusable="false">
    <defs>{Object.entries(finishes).map(([name, colors]) => (
      <linearGradient key={name} id={`${prefix}-${name}`} x1="0" y1="0" x2=".32" y2="1">
        <stop stopColor={colors[0]} /><stop offset=".52" stopColor={colors[1]} /><stop offset="1" stopColor={colors[2]} />
      </linearGradient>
    ))}</defs>
    <ellipse cx="103" cy="108.5" rx="67" ry="7" fill="#0a1017" opacity=".23" />
    <g stroke={ink} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      {id === 'pack_adv' ? <ScientificVault paint={paint} /> :
        id === 'pack_mid' ? <ExpeditionCase paint={paint} /> : <FieldSatchel paint={paint} />}
    </g>
  </svg>;
}
