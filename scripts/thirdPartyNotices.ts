import { readFileSync } from 'node:fs';

// Modules with runtime code or map data in the optimized web bundle, plus
// Capacitor components shipped by the Android wrapper. Tooling stays out.
const web = ['react', 'react-dom', 'scheduler', 'd3-array', 'd3-geo', 'topojson-client', 'world-atlas', 'vite'];
const android = ['@capacitor/android', '@capacitor/core', '@capacitor/app'];

function npmNotices(packages: string[]): string {
  const groups = new Map<string, string[]>();
  for (const name of packages) {
    const dir = new URL(`../node_modules/${name}/`, import.meta.url);
    const metadata = JSON.parse(readFileSync(new URL('package.json', dir), 'utf8'));
    // Only the Vite module-preload polyfill runs in a player's browser.
    const text = name === 'vite'
      ? readFileSync(new URL('LICENSE.md', dir), 'utf8').split(/^# Licenses of bundled dependencies/m)[0]
      : readFileSync(new URL('LICENSE', dir), 'utf8');
    const license = text.trim().replaceAll('\r\n', '\n');
    const sources = groups.get(license) ?? [];
    sources.push(`${name} ${metadata.version} — https://www.npmjs.com/package/${name}/v/${metadata.version}`);
    groups.set(license, sources);
  }
  return [...groups].map(([license, sources]) => `${sources.join('\n')}\n\n${license}`).join('\n\n');
}

export function thirdPartyNotices(): string {
  const libraries = readFileSync(new URL('./licenses/android-runtime.txt', import.meta.url), 'utf8');
  return [
    'Last Simulation 2 — Third-party notices',
    'Game and map',
    npmNotices(web),
    'The land geometry in world-atlas is derived from Natural Earth 4.1.0, in the public domain.\nhttps://www.naturalearthdata.com/',
    'Entrance scan sound: edited and mixed with thud2.wav and thud3.wav from Metal Impact Sounds by BMacZero (CC0 1.0 Universal).\nhttps://opengameart.org/content/metal-impact-sounds\nhttps://creativecommons.org/publicdomain/zero/1.0/',
    'Additional components of the Android app',
    npmNotices(android),
    libraries.trimEnd(),
  ].join('\n\n') + '\n';
}
