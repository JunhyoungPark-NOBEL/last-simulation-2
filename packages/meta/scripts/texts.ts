/** 화면에 나오는 문장을 한눈에 본다 (검수용):  npx tsx packages/meta/scripts/texts.ts */
import { BOXES, CURRENCIES, GEAR, LEADERS, SCIENTISTS, SLOTS, boxOdds, modText } from '../src/index';
for (const s of SLOTS) console.log(`[칸] ${s.name} · ${s.main} · ${s.role}`);
for (const g of GEAR) console.log(`[장비] ${g.name} (${g.slot}) — ${g.blurb} | ${g.effects.map((e) => modText(e.mod)).join(' / ')}`);
for (const s of SCIENTISTS) console.log(`[과학자] ${s.person} · ${s.role} · ${s.field} — ${s.blurb} | ${s.effects.map((e) => `★${e.stars} ${modText(e.mod)}`).join(' / ')}`);
for (const l of LEADERS) console.log(`[지도자] ${l.name} — ${l.blurb} | ${l.abilityName}: ${l.abilityDesc} | 효과 ${modText({ ...l.passive.mod, v: l.passive.byStars[0] } as never)} · ★3 ${modText(l.extra)}`);
for (const c of CURRENCIES) console.log(`[재화] ${c.name} (${c.short}) — ${c.desc}`);
for (const b of BOXES) {
  const o = boxOdds(b.id);
  console.log(`[보급] ${b.name} — ${b.blurb} | ${o.grades.map((g) => `${g.gradeName} ${g.text} (실제 ${g.effText})`).join(', ')}`);
  console.log(`        ${o.pity.map((p) => p.text).join(' · ')} · ${o.guarantee10.text} · ${o.spark.text}`);
}
console.log(boxOdds('gear').notes.join('\n'));
