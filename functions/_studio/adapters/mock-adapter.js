/**
 * 무과금 테스트용 가짜 이미지 어댑터 (MockImageAdapter)
 * - 외부 라이브러리 없이 표준 PNG 바이너리(IHDR + uncompressed zlib IDAT + IEND)를 생성합니다.
 * - 프롬프트와 컷 ID를 기반으로 결정적인 웜 레트로 컬러 패널 이미지를 반환하며 비용은 $0입니다.
 */

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < bytes.length; i++) {
    s1 = (s1 + bytes[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  return ((s2 << 16) | s1) >>> 0;
}

function u32be(n) {
  return new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}

function concatBytes(arrays) {
  const total = arrays.reduce((acc, a) => acc + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

function makeChunk(type, data) {
  const typeBytes = new TextEncoder().encode(type);
  const body = concatBytes([typeBytes, data]);
  const crc = u32be(crc32(body));
  return concatBytes([u32be(data.length), body, crc]);
}

function zlibStore(raw) {
  const blocks = [new Uint8Array([0x78, 0x01])]; // zlib header
  let offset = 0;
  while (offset < raw.length) {
    const chunkLen = Math.min(65535, raw.length - offset);
    const isFinal = offset + chunkLen >= raw.length ? 1 : 0;
    const header = new Uint8Array(5);
    header[0] = isFinal;
    header[1] = chunkLen & 0xff;
    header[2] = (chunkLen >>> 8) & 0xff;
    const nlen = ~chunkLen & 0xffff;
    header[3] = nlen & 0xff;
    header[4] = (nlen >>> 8) & 0xff;
    blocks.push(header, raw.subarray(offset, offset + chunkLen));
    offset += chunkLen;
  }
  blocks.push(u32be(adler32(raw)));
  return concatBytes(blocks);
}

function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function generateDeterministicPng(seedText, width = 192, height = 192) {
  const seed = hashSeed(seedText);
  const palette = [
    [244, 241, 230], // warm cream
    [242, 182, 41],  // mustard gold
    [179, 188, 134], // sage olive
    [152, 168, 214], // periwinkle
    [217, 107, 89],  // muted coral
    [28, 26, 22]     // charcoal ink
  ];

  const bg = palette[0];
  const primary = palette[1 + (seed % 4)];
  const secondary = palette[1 + ((seed >>> 3) % 4)];
  const ink = palette[5];

  const stride = 1 + width * 3;
  const raw = new Uint8Array(stride * height);

  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0; // filter: None
    for (let x = 0; x < width; x++) {
      const px = rowOff + 1 + x * 3;
      const isBorder = x < 6 || x >= width - 6 || y < 6 || y >= height - 6;
      const isInnerFrame =
        x >= 18 && x < width - 18 && y >= 18 && y < height - 18 &&
        (x < 21 || x >= width - 21 || y < 21 || y >= height - 21);

      let color = bg;
      if (isBorder || isInnerFrame) {
        color = ink;
      } else if (y > height * 0.62) {
        color = secondary;
      } else {
        const cx = width * (0.35 + ((seed % 30) / 100));
        const cy = height * 0.38;
        const dist = Math.hypot(x - cx, y - cy);
        if (dist < width * 0.2) {
          color = primary;
        }
      }

      raw[px] = color[0];
      raw[px + 1] = color[1];
      raw[px + 2] = color[2];
    }
  }

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = concatBytes([
    u32be(width),
    u32be(height),
    new Uint8Array([8, 2, 0, 0, 0]) // 8-bit RGB
  ]);
  const idat = zlibStore(raw);

  return concatBytes([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", idat),
    makeChunk("IEND", new Uint8Array(0))
  ]);
}

export class MockImageAdapter {
  constructor() {
    this.provider = "mock";
  }

  async generate(req) {
    const model = req.model || "mock-png-v1";
    const seedKey = `${req.panelId || "p01"}|${req.prompt || ""}|${req.seed || 1}`;
    const imageBytes = generateDeterministicPng(seedKey, 256, 256);

    return {
      provider: "mock",
      model,
      mimeType: "image/png",
      imageBytes,
      estimatedCostUsd: 0,
      safetyBlocked: false
    };
  }
}
