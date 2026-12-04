/*
 * 앱 아이콘 그림과 PNG 쓰기. 외부 도구 없이 Node 만으로 돈다.
 * 그림: 어두운 바탕 위의 지구, 그리고 한 점의 발원지.
 * make-icons.mjs(웹 아이콘)와 android-brand.mjs(Android 앱 아이콘)가 함께 쓴다.
 */
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { geoOrthographic, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';

// ── PNG 쓰기 ──
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
};

/** pixel(u, v) → [r, g, b, a] (0~1). 3×3 초표본으로 가장자리를 다듬는다. */
export function png(size, pixel) {
  const SS = 3;
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const p = pixel((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
          r += p[0] * p[3];
          g += p[1] * p[3];
          b += p[2] * p[3];
          a += p[3];
        }
      }
      const o = y * stride + 1 + x * 4;
      raw[o] = a ? Math.round((r / a) * 255) : 0;
      raw[o + 1] = a ? Math.round((g / a) * 255) : 0;
      raw[o + 2] = a ? Math.round((b / a) * 255) : 0;
      raw[o + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 채널당 8비트
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── 그림 ──
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v) => Math.max(0, Math.min(1, v));
const over = (dst, src, alpha) => mix(dst, src, clamp(alpha));

const BG_IN = hex('#182b3a');
const BG_OUT = hex('#07111f');
const SEA_LIT = hex('#2a5270');
const RIM = hex('#a6cacc');
const EMBER = hex('#ff9860');
const EMBER_HOT = hex('#ffde9a');
const ramp = (a, b) => Array.from({ length: 256 }, (_, i) => mix(a, b, i / 255));
const ocean = ramp(hex('#0b2237'), SEA_LIT);
const continents = ramp(hex('#365967'), hex('#a5c3bd'));

// 무대의 지구본에 쓰는 1:110m 해안선을 같은 정사영으로 투영한다.
// 가장 큰 아이콘의 3배 초표본까지 덮는 마스크를 한 번만 만들어 모든 해상도가 공유한다.
const maskSize = 1280;
const projection = geoOrthographic().rotate([-40, -26]).translate([maskSize / 2, maskSize / 2])
  .scale(maskSize / 2).precision(.65);

function landMask() {
  const atlasFile = new URL(import.meta.resolve('world-atlas/land-110m.json'));
  const atlas = JSON.parse(readFileSync(atlasFile, 'utf8'));
  const rows = Array.from({ length: maskSize }, () => []);
  let firstX, firstY, lastX, lastY;
  function edge(x, y) {
    const start = Math.max(0, Math.ceil(Math.min(lastY, y) - .5));
    const end = Math.min(maskSize, Math.ceil(Math.max(lastY, y) - .5));
    for (let row = start; row < end; row++) {
      const fraction = (row + .5 - lastY) / (y - lastY);
      rows[row].push(lastX + (x - lastX) * fraction);
    }
    lastX = x;
    lastY = y;
  }
  // Polygon rings only. Each pair of crossings bounds one land span, including islands and holes.
  geoPath(projection, {
    moveTo(x, y) { firstX = lastX = x; firstY = lastY = y; },
    lineTo: edge,
    closePath() { edge(firstX, firstY); },
  })(feature(atlas, atlas.objects.land));
  const mask = new Uint8Array(maskSize * maskSize);
  for (let row = 0; row < maskSize; row++) {
    const xs = rows[row].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const start = Math.max(0, Math.ceil(xs[i] - .5));
      const end = Math.min(maskSize, Math.ceil(xs[i + 1] - .5));
      mask.fill(1, row * maskSize + start, row * maskSize + end);
    }
  }
  return mask;
}
const land = landMask();
const [markerX, markerY] = projection([67, 29]).map(v => 2 * v / maskSize - 1);

export function draw({ bleed, radius }) {
  const R = radius ?? (bleed ? 0.325 : 0.4);
  const corner = 0.225;
  return (u, v) => {
    // 바탕: 둥근 사각형 (maskable 은 가득 채운다)
    let alpha = 1;
    if (!bleed) {
      const dx = Math.max(0, Math.abs(u - 0.5) - (0.5 - corner));
      const dy = Math.max(0, Math.abs(v - 0.5) - (0.5 - corner));
      if (Math.hypot(dx, dy) > corner) alpha = 0;
    }
    let c = mix(BG_IN, BG_OUT, clamp(Math.hypot(u - 0.5, v - 0.34) / 0.75));

    const x = (u - .5) / R, y = (v - .5) / R;
    const d = Math.hypot(x, y);
    if (d > 1) {
      if (d < 1.12) c = over(c, SEA_LIT, .42 * (1 - (d - 1) / .12) ** 2);
    } else {
      const z = Math.sqrt(Math.max(0, 1 - d * d));
      const light = Math.round(255 * clamp(.29 - .42 * x - .55 * y + .52 * z));
      const mx = Math.min(maskSize - 1, Math.floor((x + 1) * maskSize / 2));
      const my = Math.min(maskSize - 1, Math.floor((y + 1) * maskSize / 2));
      c = (land[my * maskSize + mx] ? continents : ocean)[light];
      if (d > .984) c = over(c, RIM, .5 * (d - .984) / .016);
      const beacon = Math.hypot(x - markerX, y - markerY);
      if (beacon < .071) c = mix(EMBER_HOT, EMBER, beacon / .071);
      else if (beacon < .13) c = over(c, EMBER, .76 * clamp(1 - Math.abs(beacon - .112) / .018));
    }
    return [c[0], c[1], c[2], alpha];
  };
}

/** 한 가지 색으로 채운 작은 그림 (시작 화면 바탕용) */
export function solid(size, color) {
  const c = hex(color);
  return png(size, () => [c[0], c[1], c[2], 1]);
}
