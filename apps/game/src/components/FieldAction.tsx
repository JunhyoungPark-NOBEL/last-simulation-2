import type { ReactElement } from 'react';
import type { FacilityModelId } from '@lr/defense';

// A still of the model in action. The incoming lane runs from right to left.
const actions: Record<FacilityModelId, ReactElement> = {
  firstAid: <g stroke="#ffdf93">
    <path d="m69 42 42 22" strokeWidth="3"/><path d="m71 39 63 19" strokeWidth="2" strokeDasharray="7 4"/>
  </g>,
  vaccine: <g>
    <path d="m68 43 38 16" stroke="#513c36" strokeWidth="7"/><path d="m69 43 33 13" stroke="#facda0" strokeWidth="3"/>
    <path d="m106 55 10 4 5-5 2 8 7 3-9 4-2 6-4-8-9-2 5-4Z" fill="#ffe7ad" stroke="#dc834d"/>
  </g>,
  sequencer: <g>
    <path d="m71 43 41 18 6 4 9-9 4 4 10-1" stroke="#31536b" strokeWidth="6"/>
    <path d="m71 43 41 18 6 4 9-9 4 4 10-1" stroke="#b4f8fc" strokeWidth="2.5"/>
  </g>,
  ambulance: <g>
    <path d="m72 42 40 19" stroke="#ffd1a5" strokeDasharray="8 3" strokeWidth="2.5"/>
    <ellipse cx="119" cy="65" rx="14" ry="8" stroke="#fff1c0" strokeWidth="3"/>
    <ellipse cx="119" cy="65" rx="28" ry="15" stroke="#f49f68" strokeWidth="2.5"/>
  </g>,
  diagKit: <g stroke="#a5f1dc">
    <path d="m59 39 65 2q9 18-2 34Z" fill="#70d9c6" fillOpacity=".18"/>
    <path d="M89 40q6 10 2 15m17-16q10 15 3 26" strokeWidth="2.3"/>
  </g>,
  sewageKit: <g stroke="#b1f5dd">
    <path d="m66 44 24 7-8 17Z" fill="#78d5c6" fillOpacity=".27"/>
    <path d="m138 59-21 5-16 4" strokeDasharray="2 4" strokeWidth="2.5"/>
    <path d="M110 61a10 10 0 1 1 1 13m8-15v7l4 2" strokeWidth="2"/>
  </g>,
  thermalCam: <g stroke="#ffbf78">
    <path d="m65 43 44 18" strokeDasharray="3 4"/>
    <path d="M105 61v-7h8m11 0h8v7m0 9v7h-8m-11 0h-8v-7" strokeWidth="2.8"/>
    <path d="m114 69 4-10 4 8" strokeWidth="1.8"/>
  </g>,
  drone: <g stroke="#c7f4e5">
    <path d="m79 31 19 38q23 7 49-9l-62-30Z" fill="#77dcca" fillOpacity=".24"/>
    <path d="m106 65 4 3 7-9m18 0 3 3 6-8" strokeWidth="2.5"/>
  </g>,
  suit: <g>
    <path d="m101 55 8 25" stroke="#30343c" strokeWidth="8"/><path d="m101 55 8 25" stroke="#ffd577" strokeWidth="5" strokeDasharray="5 2"/>
    <path d="M114 78h12m-12 0v-3m12 3v-3" stroke="#ffde8b" strokeWidth="2.2"/>
  </g>,
  gate: <g stroke="#ffdb8a">
    <path d="m99 52 4 12m2 4 4 12" stroke="#30343c" strokeWidth="9"/>
    <path d="m99 52 4 12m2 4 4 12" strokeWidth="5" strokeDasharray="4 2"/>
    <path d="m100 66 42-9" strokeWidth="1.6"/><path d="m128 51-8 2m11 17-8 2" strokeWidth="2.5"/>
  </g>,
  netSwitch: <g>
    <path d="m95 58 7 21" stroke="#78dcca" strokeWidth="5"/>
    <path d="M142 49q-5-12-18-8t-13 13" stroke="#ffda8b" strokeDasharray="4 3" strokeWidth="1.8"/>
    <path d="M107 61v-6h7m8 0h7v6m0 9v6h-7m-8 0h-7v-6" stroke="#96efd8" strokeWidth="2.3"/>
  </g>,
  airFilter: <g stroke="#c5adf8">
    <path d="m85 62 64-12 6 16-64 14Z" fill="#9982d7" fillOpacity=".28"/>
    <path d="M97 60q8 5 7 17m8-20q8 4 7 16m9-20q7 4 7 16" strokeWidth="2.4"/>
  </g>,
};

export function FieldAction({ model }: { model: FacilityModelId }) {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round" data-field-model={model}>
    <g fill="#f9ae6b" stroke="#3b342f" strokeWidth="2">
      {model === 'vaccine'
        ? <path d="m107 63 7-9 10 1 7 8-4 9-12 2-7-5Z" />
        : <path d="m111 66 7-6 7 3-1 7-8 2Z"/>}
      <path d={model === 'gate' ? 'm115 54 6-5 7 2-1 6-6 2Z' : 'm135 62 6-6 7 3-1 6-7 2Z'}/>
    </g>
    {actions[model]}
  </g>;
}
