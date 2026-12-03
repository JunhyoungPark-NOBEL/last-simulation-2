/*
 * dist/ 의 빌드 결과를 파일 하나로 묶는다 → release/라스트시뮬레이션2.html
 * 서버 없이 더블클릭(또는 휴대폰 브라우저의 "파일 열기")만으로 실행된다.
 * `npm run build` 의 마지막 단계로 자동 실행된다.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIST = `${ROOT}dist/`;
const OUT_DIR = `${ROOT}release/`;
const OUT = `${OUT_DIR}라스트시뮬레이션2.html`;

const text = (rel) => readFileSync(DIST + rel.replace(/^\.?\//, ''), 'utf8');
const dataUri = (rel, mime) => `data:${mime};base64,${readFileSync(DIST + rel.replace(/^\.?\//, '')).toString('base64')}`;

let html = text('index.html');
let scripts = 0;
let styles = 0;

// 스타일과 스크립트를 문서 안으로 넣는다. (치환 함수 형태를 써서 본문의 `$` 가 해석되지 않게 한다.)
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => {
  styles++;
  return `<style>\n${text(href)}\n</style>`;
});
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
  scripts++;
  // 스크립트 본문 안의 닫는 태그·주석 여는 표식이 HTML 로 해석되지 않게 한다.
  const js = text(src).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  return `<script type="module">\n${js}\n</script>`;
});

// 파일 하나로는 쓸 수 없는 연결(설치 정보, 미리 받기)은 빼고, 아이콘은 문서 안에 싣는다.
html = html
  .replace(/\s*<link rel="manifest"[^>]*>/g, '')
  .replace(/\s*<link rel="modulepreload"[^>]*>/g, '')
  .replace(/\s*<link rel="apple-touch-icon"[^>]*>/g, '')
  .replace(/<link rel="icon"([^>]*)href="([^"]+)"([^>]*)>/g, (_, a, href, b) => `<link rel="icon"${a}href="${dataUri(href, 'image/png')}"${b}>`);

if (scripts !== 1 || styles !== 1) {
  console.error(`묶기 실패: 스크립트 ${scripts}개, 스타일 ${styles}개를 찾았습니다 (각 1개여야 합니다).`);
  process.exit(1);
}
if (/(?:src|href)="\.?\/?assets\//.test(html)) {
  console.error('묶기 실패: 아직 바깥 파일을 가리키는 연결이 남아 있습니다.');
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, html);
console.log(`release/라스트시뮬레이션2.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB (파일 하나로 실행)`);
