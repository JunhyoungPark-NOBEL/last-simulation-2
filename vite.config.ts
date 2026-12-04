import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export const alias = {
  '@lr/sim-core': r('./packages/sim-core/src/index.ts'),
  '@lr/content': r('./packages/content/src/index.ts'),
  '@lr/balance': r('./packages/balance/src/index.ts'),
  '@lr/survival': r('./packages/survival/src/index.ts'),
  '@lr/defense': r('./packages/defense/src/index.ts'),
  '@lr/meta': r('./packages/meta/src/index.ts'),
  '@lr/i18n-jsx': r('./apps/game/src/i18n'),
};

/** 빌드가 끝나면 sw.js 에 캐시 버전과 미리 받아 둘 파일 목록을 써 넣는다. */
function precache(): Plugin {
  return {
    name: 'lastsim-precache',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      if (!dir) throw new Error('오프라인 캐시를 만들 빌드 경로가 필요합니다.');
      const files = [...Object.keys(bundle), 'manifest.webmanifest', ...readdirSync(join(dir, 'icons')).map(f => `icons/${f}`)];
      const assets = Object.fromEntries(files.sort().map(file => [
        file, `sha256-${createHash('sha256').update(readFileSync(join(dir, file))).digest('base64')}`,
      ]));
      const template = readFileSync(join(dir, 'sw.js'), 'utf8');
      const manifest = JSON.stringify(assets);
      const version = createHash('sha256').update(template).update(manifest).digest('hex').slice(0, 16);
      const sw = template
        .replace("const VERSION = 'dev';", `const VERSION = '${version}';`)
        .replace('const ASSETS = {};', `const ASSETS = ${manifest};`);
      writeFileSync(join(dir, 'sw.js'), sw);
    },
  };
}

export default defineConfig({
  root: 'apps/game',
  // 상대 경로: 어느 주소의 하위 폴더에 올려도, 파일로 열어도 동작한다.
  base: './',
  plugins: [
    react({ jsxImportSource: '@lr/i18n-jsx' }),
    {
      name: 'keep-locale-state-shared',
      // The React plugin prebundles its JSX runtime. Keep our local wrapper in the app module
      // graph so settings and rendered strings use the same observable language preference.
      configResolved(config) {
        config.optimizeDeps.include = config.optimizeDeps.include?.filter(id => !id.startsWith('@lr/i18n-jsx/'));
      },
    },
    {
      name: 'payment-mode',
      apply: 'build',
      configResolved(config) {
        if (config.env.VITE_PAYMENTS === 'play') {
          throw new Error('실제 결제 어댑터가 준비되지 않았습니다. 시험 구매판은 VITE_PAYMENTS=test, 상점 없는 판은 off로 빌드하세요.');
        }
      },
    },
    precache(),
  ],
  resolve: { alias },
  optimizeDeps: { include: ['react/jsx-runtime', 'react/jsx-dev-runtime'], exclude: ['@lr/i18n-jsx'] },
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
  preview: { port: 4173, strictPort: true },
  build: {
    outDir: '../../dist', emptyOutDir: true,
    // 그림 도움말은 설치형·파일 하나짜리 판에서도 인터넷 없이 읽을 수 있어야 한다.
    assetsInlineLimit: file => /\/(guide|lobby)-pictures\//.test(file.replaceAll('\\', '/')) ? true : undefined,
  },
});
