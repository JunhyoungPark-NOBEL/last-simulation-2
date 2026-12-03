/*
 * `npx cap add android` 로 만든 Android 프로젝트에 앱 아이콘과 시작 화면 색을 입힌다.
 * Android 프로젝트는 저장소에 두지 않고 빌드할 때마다 새로 만들기 때문에, 이 스크립트가 매번 꾸밈을 다시 입힌다.
 *   node scripts/android-brand.mjs android
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { draw, png, solid } from './icon-art.mjs';

const BG = '#07111f';
const root = process.argv[2] ?? 'android';
const res = join(root, 'app', 'src', 'main', 'res');
if (!existsSync(res)) {
  console.error(`Android 리소스 폴더가 없습니다: ${res}`);
  process.exit(1);
}

// Android's launcher uses the device language before the WebView starts.
const titles = {
  ko: '라스트 시뮬레이션 2', en: 'Last Simulation II', es: 'Última simulación II',
  zh: '终末模拟 2', ja: 'ラストシミュレーション 2',
};
for (const [locale, title] of Object.entries(titles)) {
  const dir = join(res, 'values-' + locale);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'game_title.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <string name="app_name">${title}</string>\n  <string name="title_activity_main">${title}</string>\n</resources>\n`);
}

// 앱 아이콘: 적응형 아이콘의 앞 그림(108dp, 가운데 66dp 가 안전 영역)과 옛 방식 아이콘(48dp)
const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, k] of Object.entries(DENSITY)) {
  const dir = join(res, `mipmap-${name}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'ic_launcher_foreground.png'), png(Math.round(108 * k), draw({ bleed: true, radius: 0.235 })));
  const legacy = png(Math.round(48 * k), draw({ bleed: false }));
  writeFileSync(join(dir, 'ic_launcher.png'), legacy);
  writeFileSync(join(dir, 'ic_launcher_round.png'), legacy);
}
console.log('앱 아이콘: mipmap-* 5벌');

// 적응형 아이콘의 바탕색
const bgXml = join(res, 'values', 'ic_launcher_background.xml');
if (existsSync(bgXml)) {
  const xml = readFileSync(bgXml, 'utf8');
  writeFileSync(bgXml, xml.replace(/(<color name="ic_launcher_background">)[^<]*(<\/color>)/, `$1${BG}$2`));
  console.log('아이콘 바탕색: values/ic_launcher_background.xml');
}

// 시작 화면: 기본으로 들어 있는 그림을 게임 바탕색으로 바꾼다 (첫 화면이 뜨기 전에 흰 화면이 번쩍이지 않게)
const dark = solid(16, BG);
let splashes = 0;
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name === 'splash.png') {
      writeFileSync(p, dark);
      splashes++;
    }
  }
};
walk(res);
console.log(`시작 화면: splash.png ${splashes}개`);
