import { useId } from 'react';
import { geoOrthographic, geoPath } from 'd3-geo';
import { atlasLand } from './atlasLand';
import './modeIllustration.css';

const earthFace = geoPath(geoOrthographic().rotate([-68, -26, -16]).translate([149, 78]).scale(46))(atlasLand) ?? '';

function Orrery({ id }: { id: string }) {
  return <>
    <defs>
      <radialGradient id={id + 'sea'} cx="32%" cy="23%" r="88%">
        <stop stopColor="#a45b45"/><stop offset=".46" stopColor="#633b42"/><stop offset="1" stopColor="#241f31"/>
      </radialGradient>
      <linearGradient id={id + 'land'} x2=".8" y2=".9" gradientUnits="objectBoundingBox">
        <stop stopColor="#f4cc85"/><stop offset=".5" stopColor="#bf8261"/><stop offset="1" stopColor="#715052"/>
      </linearGradient>
      <linearGradient id={id + 'bronze'} x2=".24" y2="1">
        <stop stopColor="#ffdb99"/><stop offset=".35" stopColor="#ac7050"/><stop offset=".7" stopColor="#654047"/><stop offset="1" stopColor="#c78b64"/>
      </linearGradient>
      <pattern id={id + 'engraving'} width="3.5" height="3.5" patternUnits="userSpaceOnUse" patternTransform="rotate(37)">
        <path d="M.5 0v3.5" stroke="#4d303b" strokeWidth=".6"/>
      </pattern>
      <clipPath id={id + 'sphere'}><circle cx="149" cy="78" r="46"/></clipPath>
    </defs>
    <g stroke="#a98877" strokeWidth=".65" fill="none" opacity=".58">
      <path d="M35 133l20-21 19-2 11-16m95-72 23-12 15 7 19-5m-26 99 16 9 6 13 15 1"/>
      <circle cx="203" cy="10" r="1.6"/><circle cx="85" cy="94" r="1"/><circle cx="233" cy="133" r="1.2"/>
      <path d="M82 80a68 68 0 0 1 79-69m8 2a68 68 0 0 1 47 59" strokeDasharray="2 4"/>
    </g>
    <g fill="#f4d4aa">
      <path d="M64 31l1.3 4.1 4 1-4 1.1-1.3 4-1.1-4-4-1.1 4-1zM224 44l.8 2.9 2.8.8-2.8.8-.8 3-.9-3-2.6-.8 2.6-.8z"/>
      <circle cx="89" cy="18" r=".8"/><circle cx="190" cy="29" r="1"/><circle cx="51" cy="72" r=".8"/>
    </g>
    <ellipse cx="144" cy="158" rx="67" ry="5" fill="#0d111e" opacity=".7"/>
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="m122 151 16-17 2-18 9-2-2 23 20 15-6 3-18-12-14 10z" fill={`url(#${id}bronze)`} stroke="#332632" strokeWidth="2"/>
      <path d="m141 121 1 17-10 9m13-8 14 10" fill="none" stroke="#e6ac72" strokeWidth="1"/>
      <path d="m95 153 39-9 26 1 31 9-37 9-33-1z" fill="#603e40" stroke="#ba8561"/>
      <path d="m95 153 25 6 33 1 38-6-1 4-36 9-35-1-23-7z" fill="#382e36" stroke="#6f4a48"/>
      <path d="m104 153 32-6 23 1 21 5-26 5-29-1z" fill="#976648"/>
      <path d="m114 153 22-4 22 1 12 3-16 3-26-1z" fill="#674541"/>
      <path d="M109 110c-41-19-21-71 7-85 25-13 58-10 80 11l-3 4c-17-16-42-20-63-13-30 10-48 46-27 68l10 9z" fill={`url(#${id}bronze)`} stroke="#54383c" strokeWidth="1"/>
      <path d="M102 103c-29-27-13-60 15-76m57-2 15 8" fill="none" stroke="#e4b17d"/>
      <path d="M74 103c-5-14 27-42 74-62 45-19 86-20 90-6" fill="none" stroke="#a7795e" strokeWidth="2.4"/>
      <circle cx="149" cy="78" r="47" fill="#241e2a" stroke="#f2c588" strokeWidth="1.9"/>
      <circle cx="149" cy="78" r="46" fill={`url(#${id}sea)`}/>
      <g clipPath={`url(#${id}sphere)`}>
        <g stroke="#eac39e" strokeWidth=".55" opacity=".45" fill="none" transform="rotate(19 149 78)">
          <ellipse cx="149" cy="78" rx="18" ry="46"/><ellipse cx="149" cy="78" rx="36" ry="46"/>
          <path d="M99 74q51 18 100-4m-92 21q40 16 84-3m-87-32q42 14 92-2"/>
        </g>
        <path d={earthFace} fill={`url(#${id}land)`} stroke="#eac198" strokeWidth=".5"/>
        <path d={earthFace} fill={`url(#${id}engraving)`} opacity=".62"/>
        <g stroke="#ffddae" strokeWidth="1" fill="none" opacity=".9">
          <path d="M107 68q35-33 71-4-24-14-46 19"/>
          <circle cx="178" cy="64" r="4.8" opacity=".6"/><circle cx="132" cy="83" r="6" opacity=".45"/>
        </g>
        <circle cx="178" cy="64" r="1.6" fill="#fff0b5"/><circle cx="132" cy="83" r="2.1" fill="#ffdfb0"/>
      </g>
      <path d="M74 103c6 16 50 9 93-12s76-45 71-56" fill="none" stroke="#432d35" strokeWidth="5.5"/>
      <path d="M74 103c6 16 50 9 93-12s76-45 71-56" fill="none" stroke="#e6b37b" strokeWidth="2.8"/>
      <path d="M82 109q20 6 53-7m61-27q27-17 35-28" stroke="#ffe5a4" strokeWidth=".9" fill="none"/>
      <path d="M103 103c17 20 39 25 58 19 30-8 48-39 40-67l-3-10 5-4c16 32 4 70-24 85-29 18-61 11-81-17z" fill={`url(#${id}bronze)`} stroke="#714a44"/>
      <path d="M104 112c28 26 65 22 87-2m5-7 4-9" fill="none" stroke="#f0b987"/>
      <path d="m102 107 93-74" stroke="#f6d8a3" strokeWidth="1" strokeDasharray="3 4" opacity=".55"/>
      <g fill="#725043" stroke="#dfaf7d"><circle cx="101" cy="108" r="5.4"/><circle cx="197" cy="35" r="4.2"/></g>
      <path d="m98 109 6-3m91-70 4-2" stroke="#f9d8a5"/>
      <g transform="translate(216 61) rotate(-30)">
        <path d="M-5-2h10v4H-5z" fill="#f4c987" stroke="#523a37"/><path d="M-9 0H-5m10 0h4m-13-3-3-2m10 6 2 2" stroke="#e7be91"/>
      </g>
    </g>
  </>;
}

// Roof centres follow the lines of the raised, diamond-shaped city blocks.
const blocks = [
  [141, 89, 11, 23], [159, 90, 9, 29], [181, 96, 10, 20],
  [116, 101, 12, 25], [135, 102, 8, 36], [154, 107, 12, 49], [177, 111, 11, 31], [196, 117, 9, 21],
  [105, 116, 9, 13], [124, 117, 11, 22], [142, 123, 11, 30], [162, 128, 9, 18], [180, 130, 11, 23],
  [123, 131, 7, 10], [141, 137, 9, 16], [157, 140, 7, 12],
] as const;

function District() {
  return <>{blocks.map(([x, base, r, height], i) => {
    const y = base - height;
    const eave = r * .43;
    return <g key={i} strokeWidth=".65" strokeLinejoin="round">
      <path d={`M${x-r} ${y}l${r} ${eave}v${height}l-${r} -${eave}z`} fill={i % 3 ? '#315b60' : '#3c6a6d'} stroke="#173b46"/>
      <path d={`M${x} ${y+eave}l${r} -${eave}v${height}l-${r} ${eave}z`} fill="#21464f" stroke="#183842"/>
      <path d={`M${x-r} ${y}l${r} -${eave} ${r} ${eave} -${r} ${eave}z`} fill={i % 4 ? '#7d9d91' : '#b2b69a'} stroke="#bdd4b2"/>
      {Array.from({ length: Math.floor((height - 3) / 6) }, (_, floor) => <g key={floor} fill="none" strokeWidth="1.35">
        <path d={`M${x-r+2} ${y+5+floor*6}l${r-4} ${eave*.62}`} stroke={(floor+i) % 4 ? '#78a69e' : '#efcf8b'} strokeDasharray="2.1 2"/>
        <path d={`M${x+2} ${y+eave+4+floor*6}l${r-4} -${eave*.68}`} stroke={(floor+i) % 3 ? '#4f7776' : '#bca77c'} strokeDasharray="2.1 2"/>
      </g>)}
      {i === 5 && <g><path d="m149 57 5 2 5-2v-4l-5-2-5 2z" fill="#b9c6aa" stroke="#466c6a"/><path d="M154 53V39" stroke="#e1d5a7" strokeWidth="1.3"/><circle cx="154" cy="39" r="1.6" fill="#ffe7b4"/></g>}
    </g>;
  })}</>;
}

function City({ id }: { id: string }) {
  return <>
    <defs>
      <linearGradient id={id + 'base'} x2=".3" y2="1"><stop stopColor="#67877a"/><stop offset=".5" stopColor="#3d655e"/><stop offset="1" stopColor="#344f52"/></linearGradient>
      <radialGradient id={id + 'dome'} cx=".52" cy=".87" r=".8"><stop offset=".65" stopColor="#64eacb" stopOpacity=".015"/><stop offset=".89" stopColor="#70e5cc" stopOpacity=".11"/><stop offset="1" stopColor="#bbffe4" stopOpacity=".38"/></radialGradient>
    </defs>
    <g fill="none" stroke="#8cb2a1" opacity=".45" strokeWidth=".65">
      <path d="m31 151 21-6 11 3 32-10m-43 15 18-4 9 2 20-7m94 5 18 8 31-9m-25 13 11-3 8 2 15-5m-58-99 19-6 18 6 19-6"/>
      <path d="m53 129 9-4m138-80 26-8m-11 13 18-6" strokeDasharray="4 3"/>
    </g>
    <ellipse cx="150" cy="142" rx="88" ry="16" fill="#0d242d" opacity=".7"/>
    <path d="m61 114 77-33 93 29v13l-69 38-37-2-64-32z" fill="#22414a" stroke="#43636a" strokeLinejoin="round"/>
    <path d="m61 114 77-36 93 32-70 40-32-1z" fill={`url(#${id}base)`} stroke="#8a9e8e" strokeWidth="1.2"/>
    <path d="m66 115 55 27 11 2 28 1 64-35m-57 37 3 4 47-26" fill="none" stroke="#b5b899" strokeWidth=".8"/>
    <g fill="none" stroke="#aec0a4" opacity=".64" strokeWidth="1.3">
      <path d="m80 115 54-27 71 26-50 27zm19-12 71 28m-48-40 70 27m-75 13 54-30m-32 37 53-29"/>
    </g>
    <path d="M70 113c4-45 38-87 79-87 40 0 76 37 82 84" fill={`url(#${id}dome)`}/>
    <g fill="none" stroke="#a3ecd3" opacity=".46" strokeWidth=".7">
      <path d="M70 113c4-45 38-87 79-87 40 0 76 37 82 84"/>
      <path d="M83 78q64 26 134-5m-110-32q44 14 82 2m-60-13q-33 31-32 69m68-72q39 30 45 74" strokeDasharray="8 3"/>
    </g>
    <District/>
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path d="M70 112c2-44 39-88 79-88 47 0 77 42 83 85" stroke="#97d7bd" strokeWidth="1.2"/>
      <path d="M75 88a87 87 0 0 1 48-58m41-5c15 3 29 12 38 21" stroke="#c6f4d4" strokeWidth="1.7"/>
      <path d="M69 113c10 14 50 24 84 23 39-1 69-10 79-27" stroke="#8edfc2" strokeWidth=".9" strokeDasharray="2 3"/>
    </g>
    {[ [70,114], [199,130], [231,109] ].map(([x, y]) => <g key={x} transform={`translate(${x} ${y})`}>
      <path d="m-5 3 5-2 5 2v3l-5 2-5-2z" fill="#bbc4a0" stroke="#325b5b" strokeWidth=".8"/>
      <path d="M-2 3v-9l2-2 2 2v9z" fill="#446967" stroke="#a2c7a8" strokeWidth=".7"/>
      <circle cy="-7" r="2.3" fill="#dbf9c8"/>
    </g>)}
    <g fill="#d6e6ca"><path d="m79 38 1 3.4 3.4 1-3.4 1-1 3.4-1-3.4-3.4-1 3.4-1z"/><circle cx="99" cy="28" r="1"/><circle cx="211" cy="37" r=".9"/></g>
  </>;
}

function Survey({ mode }: { mode: 'destroy' | 'survive' }) {
  return <svg className="mode-illustration-ground" viewBox="0 0 410 245" preserveAspectRatio="none">
    {mode === 'destroy' ? <>
      <g fill="none" stroke="#d2ac94" strokeWidth=".65" opacity=".35">
        <path d="M-25 156Q38 33 199-18M-15 171Q48 41 215-13" strokeDasharray="25 5 3 4"/>
        <path d="M-5 109 22 100 47 69 77 62 95 37 146 42 179 22m-135 47 19 13 13-20"/>
        <path d="M-10 146Q70 113 144 120m-151 36q83-35 161-27" opacity=".48"/>
      </g>
      <g fill="#d8b99e" opacity=".67">
        {[[22,100],[47,69],[77,62],[95,37],[146,42],[179,22],[63,82],[87,102],[118,77],[30,31],[137,15],[159,67]].map(([x,y], i) =>
          <circle key={i} cx={x} cy={y} r={i % 3 ? .85 : 1.25}/>)}
        <path d="m94.9 33 .75 3.2 3 .7-3 .7-.75 3.1-.7-3.1-3.1-.7 3.1-.7z"/>
      </g>
      <path d="m0 235 79-21 24 2 54-14 22 1 59-19m-127 45 58-14 14 1 24-5" stroke="#a17f75" strokeWidth=".65" fill="none" opacity=".24"/>
    </> : <>
      <g fill="none" stroke="#9cb6a7" strokeWidth=".65" opacity=".32">
        <path d="M-13 38q25 1 42-12t39-14l19-8M-9 49q26-3 43-16t38-14l27-14M-8 62q27-5 48-22t37-14l17-8 13-9M-10 72q35-10 55-25t34-14l11-5"/>
        <path d="m-7 121 21-9 13 1 27-11 13 1 26-10 10 1 21-7 24 3m-142 35 16-6 14 1 30-12 6 1 21-8"/>
      </g>
      <path d="M-4 128l19-7v-7l5-2 4 1v7l6-2v-15l8-3 3 2v12l10-3v-8l5-2 3 1v6l17-6 5 2 30-11 16 1 24-7 15 2 19-4v22L0 174z" fill="#668481" opacity=".17"/>
      <g fill="none" stroke="#99a99b" strokeWidth=".8" opacity=".29">
        <path d="m-10 136 44-15 12 1 11-4 21-2 37-13 13 2 26-8m-162 51 33-13 12 1 4-2m-28 18 35-12 15 1 20-7"/>
        <path d="m3 209 70 15 31-5 27 4 52-9 27 1m-184-1 42 9 16-2 34 5 27-5" opacity=".55"/>
      </g>
    </>}
  </svg>;
}

export function ModeIllustration({ mode }: { mode: 'destroy' | 'survive' }) {
  const id = 'mode' + useId().replace(/:/g, '');
  return <span className={'mode-illustration mode-illustration-' + mode} aria-hidden="true">
    <Survey mode={mode}/>
    <svg className="mode-illustration-scene" viewBox="17 2 236 170" preserveAspectRatio="xMaxYMid meet" focusable="false">
      {mode === 'destroy' ? <Orrery id={id}/> : <City id={id}/>}
    </svg>
  </span>;
}
