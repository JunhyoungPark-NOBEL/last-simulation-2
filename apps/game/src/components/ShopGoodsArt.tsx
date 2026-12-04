import { useId } from 'react';
import { Glyph } from './Glyphs';

const ink = '#162631';
const colors = {
  ticket: ['#D6F0FE', '#78B8E2', '#468BC0'],
  special: ['#FFF1AE', '#EDB24F', '#C17A32'],
  plans: ['#84C5EA', '#5498C2', '#3778A6'],
  notes: ['#66BAB2', '#378C86', '#246A6A'],
  funds: ['#AED4A7', '#7FB389', '#57896E'],
};
type Goods = keyof typeof colors;

// The notches are cut out of the paper as well as the dark lower edge.
const ticketEdge = 'M4 3H63Q65 3 65 5V10C59 10 59 17 65 17V22Q65 24 63 24H4Q2 24 2 22V17C8 17 8 10 2 10V5Q2 3 4 3Z';

function Ticket({ foil, large, face }: { foil: boolean; large: boolean; face: string }) {
  const edge = foil ? '#926032' : '#395F79';
  const accent = foil ? '#7F4827' : '#275E82';
  const light = foil ? '#FFF4C1' : '#DFF6FF';
  return <g>
    {large && <g strokeWidth={1.6}>
      <path d={ticketEdge} transform="translate(15 12) rotate(13 33 15)" fill={edge} />
      <path d={ticketEdge} transform="translate(13 16) rotate(8 33 15)" fill={light} />
      <path d={ticketEdge} transform="translate(14 19) rotate(3 33 15)" fill={edge} />
      <path d="M17 41L60 44M60 43L62 27" fill="none" stroke={light} strokeWidth={1} />
    </g>}
    <g transform={large ? 'translate(11 27) rotate(-12 32 15)' : 'translate(14 20) rotate(-12 32 15)'}>
      <path d={ticketEdge} transform="translate(0 3)" fill={edge} />
      <path d={ticketEdge} fill={face} />
      <path d="M5 7V5H60M5 21H9" fill="none" stroke={light} strokeWidth={1.3} />
      <path d="M12 6V21M49 6V21" fill="none" stroke={accent} strokeWidth={1.5} strokeDasharray="1.6 2.6" />
      <g stroke="none">
        <path d="M54 7h2v12h-2zm4 0h1v12h-1z" fill={accent} />
        {foil ? <>
          <path d="M16 5h12L18 22h-4zm20 0h4l-9 17h-4z" fill={light} opacity={.56} />
          <path d="M30.5 5.7l8 7.7-8 7.8-8-7.8z" fill={accent} />
          <path d="M30.5 8.1l1.7 3.7 4 1.6-4 1.6-1.7 3.8-1.7-3.8-4-1.6 4-1.6z" fill={light} />
          <path d="M17 12.3l2-1.7 2 1.7-2 1.8zm23.5 1.2l2-1.7 2 1.7-2 1.8z" fill={accent} />
        </> : <>
          <path d="M30.5 5.6l9.7 4.8v6.8l-9.7 4.1-9.7-4.1v-6.8z" fill={accent} />
          <path d="M22 10.6l8.5 3.8 8.5-3.8m-8.5 3.8V20" fill="none" stroke={light} strokeWidth={1.4} />
          <path d="M17 11h2v5h-2zm26 0h2v5h-2z" fill={accent} />
        </>}
      </g>
    </g>
  </g>;
}

function Plans({ large, face }: { large: boolean; face: string }) {
  return <g>
    {large && <g transform="rotate(10 58 30)">
      <path d="M22 20L68 10Q73 10 75 16L77 22 29 33Q21 34 19 28Q17 22 22 20Z" fill="#416E91" />
      <path d="M23 20L69 10Q73 10 74 14L26 25Z" fill="#A6D9EE" strokeWidth={1.2} />
      <ellipse cx={24} cy={26} rx={5} ry={6} transform="rotate(-22 24 26)" fill="#C1E4ED" />
      <path d="M22 23q5-1 5 4t-4 2" fill="none" stroke="#527C94" strokeWidth={1.4} />
    </g>}
    <g transform={large ? 'translate(-2 5)' : 'translate(-2 2)'}>
      <path d="M25 17L62 8Q68 7 69 13L76 39Q77 43 73 45L32 54 26 45Z" fill="#316789" />
      <path d="M24 16L62 7Q67 7 68 12L74 37Q76 41 72 42L31 51 27 43Z" fill={face} />
      <g fill="none" stroke="#D3EFF5">
        <path d="M35 18l27-6 6 23-27 7z" strokeWidth={1} opacity={.8} />
        <path d="M37 25l27-6m-25 13 27-6m-24-10 6 23m3-25 6 23m3-26 6 23" strokeWidth={.8} opacity={.45} />
        <path d="M41 21l13-3 1.5 6 5.5-1.5 2 8-7 1.5-1 3-10 2zM46 29l6-1.5-1-4" strokeWidth={1.65} />
        <path d="M60 38l8-2m-6-1 1 4m3-5 1 4" strokeWidth={1} />
      </g>
      <path d="M18 22Q16 15 22 13Q28 11 31 17L39 44Q38 50 33 53L27 54Z" fill="#70AECF" />
      <path d="M23 16Q26 14 28 18L35 41" fill="none" stroke="#B8E1ED" strokeWidth={2.4} />
      <ellipse cx={32} cy={48} rx={7} ry={5.5} transform="rotate(-20 32 48)" fill="#BCDDE5" />
      <path d="M28 48q1-4 5-3t2 4q-2 2-4 0" fill="none" stroke="#416782" strokeWidth={1.5} />
    </g>
    {large && <g strokeWidth={1.35}>
      <path d="M53 50l22-9 1.8 3.8-22.6 9.1-5.8.2z" fill="#DAAA54" />
      <path d="M52.6 50.3l1.6 3.6-5.8.2z" fill="#F1DFC0" />
      <path d="M75 41l3-1.2 1.8 3.8-3 1.2Z" fill="#B9C8D0" />
    </g>}
  </g>;
}

function Notes({ large, face }: { large: boolean; face: string }) {
  return <g>
    {large && <g transform="rotate(7 45 33)" strokeWidth={1.6}>
      <path d="M26 17L57 12 71 44Q72 47 69 48L38 55 23 22Q21 18 26 17Z" fill="#254D52" />
      <path d="M39 51l28-6M39 53l24-5" fill="none" stroke="#CBC7A8" strokeWidth={1.1} />
    </g>}
    <g transform={large ? 'translate(-3 -2) rotate(-5 48 32)' : 'rotate(-3 48 32)'}>
      <path d="M28 14L55 9Q58 8 59 11L71 45Q72 48 69 49L39 56Q36 57 35 53L23 20Q22 16 28 14Z" fill="#275659" />
      <path d="M26 17L56 11 69 44Q71 46 68 47L38 54Z" fill="#EBE2BF" />
      <path d="M39 51l26-6m-23 3 23-5" fill="none" stroke="#AEA38D" strokeWidth={.95} />
      <path d="M29 12L54 7Q57 6 58 9L70 40Q71 43 68 44L39 50Q36 51 34 48L22 17Q22 14 26 13Z" fill={face} />
      <path d="M27 13l13 36-3 1-2-1-13-33 1-2z" fill="#285459" strokeWidth={1.2} />
      <path d="M31 15l20-4m-12 34 24-5" fill="none" stroke="#94CEC0" strokeWidth={1} />
      <path d="M50.5 8.2l3.8-.8 13.5 36.7-3.8.9z" fill="#294C4B" strokeWidth={1} />
      <path d="M40 21l8-1.8 3.4 9.7-8 1.8z" fill="#C5D5AE" strokeWidth={1.1} />
      <path d="M42.7 27.2l1.4-3.3 2.3 1 1.7-2.5" fill="none" stroke="#477367" strokeWidth={1} />
      <path d="M54 47l4.6-1 2.2 5.5-2.6-.5-2 1.4z" fill="#DBA554" strokeWidth={1} />
      <path d="M29 22l2.2-.5m-.4 5 2.2-.5" stroke="#B5CBC1" strokeWidth={1.3} />
    </g>
  </g>;
}

function Funds({ large, face }: { large: boolean; face: string }) {
  return <g>
    {large && <g transform="translate(1 -4)" strokeWidth={1.6}>
      <path d="M19 30l39-12 20 6v6L39 44l-20-7z" fill="#557764" />
      <path d="M19 30l39-12 20 6-39 14z" fill="#A2BF90" />
      <path d="M38 24l8-2 19 7-8 3z" fill="#D6C99D" />
      <path d="M23 34l15 5m7-.1 27-9" fill="none" stroke="#9DB196" strokeWidth={1} />
    </g>}
    <g transform={large ? 'translate(-2 5) rotate(-5 48 33)' : 'rotate(-4 48 33)'}>
      <path d="M17 31l44-14 18 10v10L36 52 17 42z" fill="#4E735F" />
      <path d="M17 31l19 10v11L17 42z" fill="#6D8C70" />
      <g strokeWidth={1.1} fill="none">
        <path d="M19 36l15 7.7m-15-4.2 15 7.7m6-4.8 35-11.7m-34 15 34-11.5" stroke="#A9B99C" />
      </g>
      <path d="M17 30l43-14 19 10-43 15z" fill={face} />
      <path d="M23 30l36-11.5q1.5 2.3 5 1.6l8 4.4q-2.5.9-1 2.3L38 38q-2-2-5-1.6z" fill="none" stroke="#578266" strokeWidth={1.15} />
      <ellipse cx={47} cy={28} rx={10.7} ry={4.6} transform="rotate(-17 47 28)" fill="#679576" stroke="#4F7D60" strokeWidth={1} />
      <path d="M33 25l9.5-3 19 10.3-9.5 3.3z" fill="#E3D8B3" strokeWidth={1.2} />
      <path d="M52 35.6l9.5-3.3v10.3L52 46z" fill="#B3A987" strokeWidth={1.15} />
      <path d="M37 25l3.5-1 16 8.5-3 1z" fill="#C8BB94" stroke="none" />
      <ellipse cx={47.6} cy={28.8} rx={3.2} ry={1.65} fill="#729078" stroke="none" />
    </g>
  </g>;
}

export function CurrencyIcon({ id, glyph, size = 16 }: { id?: string; glyph: string; size?: number }) {
  if (!id || !Object.hasOwn(colors, id)) return <Glyph name={glyph} size={size} />;
  const ticket = id === 'ticket' || id === 'special';
  const width = Math.round(size * (ticket ? 1.55 : 1.35));
  return <span className="currency-art" style={{ width, height: size }} aria-hidden="true">
    {ticket && size <= 24 ? <WalletTicket special={id === 'special'}/> : <ShopGoodsArt id={id} />}
  </span>;
}

/** The small ticket keeps the crate artwork's tear-off stub and central stamp. */
function WalletTicket({ special }: { special: boolean }) {
  const ink = special ? '#613d20' : '#193d59';
  const paper = special ? '#edbd62' : '#92ccef';
  const light = special ? '#ffecb1' : '#dbf3ff';
  return <svg className="shop-goods-art" viewBox="0 0 34 22" aria-hidden="true" focusable="false">
    <g transform="rotate(-9 17 11)" strokeLinejoin="round">
      <path d="M2 4h30v5a2.3 2.3 0 0 0 0 4v5H2v-5a2.3 2.3 0 0 0 0-4Z" fill={paper} stroke={ink} strokeWidth="1.5"/>
      <path d="M3.5 5.4H30" stroke={light} strokeWidth="1.5" />
      <path d="M24 5v2.5m0 2v3.5m0 2v2" stroke={ink} strokeWidth="1.4" />
      {special ? <path d="m13 5.7 1.9 3.5 3.9 1.8-3.9 1.8-1.9 3.5-1.9-3.5L7.3 11l3.8-1.8Z" fill={ink} /> :
        <g fill="none" stroke={ink} strokeWidth="1.45"><ellipse cx="13" cy="11" rx="4.7" ry="4.4"/><path d="M8.3 11h9.4M13 6.6c-2.2 2.2-2.2 6.6 0 8.8 2.2-2.2 2.2-6.6 0-8.8Z"/></g>}
    </g>
  </svg>;
}

export function ShopGoodsArt({ id, large = false }: { id: string; large?: boolean }) {
  const paint = useId();
  const goods = id.split('_')[0] as Goods;
  if (!Object.hasOwn(colors, goods)) return null;
  const [shine, mid, shade] = colors[goods];
  const face = `url(#${paint})`;
  return <svg className="shop-goods-art" viewBox={large ? '0 0 96 62' : '12 4 72 54'} aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={paint} x1="0%" y1="0%" x2="80%" y2="100%">
        <stop stopColor={shine} />
        <stop offset=".52" stopColor={mid} />
        <stop offset="1" stopColor={shade} />
      </linearGradient>
    </defs>
    <ellipse cx={48} cy={large ? 54 : 51} rx={large ? 29 : 22} ry={3.3} fill="#101B22" opacity={.18} />
    <g stroke={ink} strokeWidth={1.9} strokeLinejoin="round" strokeLinecap="round">
      {(goods === 'ticket' || goods === 'special') && <Ticket foil={goods === 'special'} large={large} face={face} />}
      {goods === 'plans' && <Plans large={large} face={face} />}
      {goods === 'notes' && <Notes large={large} face={face} />}
      {goods === 'funds' && <Funds large={large} face={face} />}
    </g>
  </svg>;
}
