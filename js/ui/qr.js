// QR 코드 그리기 (버전 5, 오류 복원 L, 바이트 방식: 영문 주소 106자까지)
const SIZE = 37, DATA = 108, ECC = 26;

function reedSolomon(data) {
  const mul = (a, b) => { let r = 0; for (; b; b >>= 1) { if (b & 1) r ^= a; a = (a << 1) ^ (a & 128 ? 0x11d : 0); } return r; };
  let gen = [1], root = 1;
  for (let i = 0; i < ECC; i++) {
    const next = new Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => { next[j] ^= g; next[j + 1] ^= mul(g, root); });
    gen = next; root = mul(root, 2);
  }
  const rem = [...data, ...new Array(ECC).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rem[i]; gen.forEach((g, j) => { rem[i + j] ^= mul(g, f); }); }
  return rem.slice(data.length);
}

/** 켜진 칸은 true인 37×37 배열 */
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > 106) throw new Error('주소가 너무 깁니다.');
  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('') + '0000';
  bits = bits.slice(0, DATA * 8); bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  const stream = [...data, ...reedSolomon(data)].map((b) => b.toString(2).padStart(8, '0')).join('');

  const m = Array.from({ length: SIZE }, () => new Array(SIZE).fill(null));
  const put = (r, c, v) => { if (r >= 0 && c >= 0 && r < SIZE && c < SIZE) m[r][c] = v; };
  for (const [r0, c0] of [[3, 3], [3, SIZE - 4], [SIZE - 4, 3]]) for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) { const d = Math.max(Math.abs(r), Math.abs(c)); put(r0 + r, c0 + c, d !== 2 && d !== 4); }
  for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) put(30 + r, 30 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < SIZE - 8; i++) { m[6][i] = i % 2 === 0; m[i][6] = i % 2 === 0; }

  // 형식 정보: 오류 복원 L(01), 마스크 0
  let f = 0b01000 << 10; for (let i = 14; i >= 10; i--) if (f & (1 << i)) f ^= 0x537 << (i - 10);
  f = ((0b01000 << 10) | f) ^ 0x5412;
  const bit = (i) => !!((f >> i) & 1);
  for (let i = 0; i <= 5; i++) m[i][8] = bit(i);
  m[7][8] = bit(6); m[8][8] = bit(7); m[8][7] = bit(8);
  for (let i = 9; i < 15; i++) m[8][14 - i] = bit(i);
  for (let i = 0; i < 8; i++) m[8][SIZE - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) m[SIZE - 15 + i][8] = bit(i);
  m[SIZE - 8][8] = true;

  let k = 0, up = true;
  for (let c = SIZE - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let i = 0; i < SIZE; i++) {
      const r = up ? SIZE - 1 - i : i;
      for (const x of [c, c - 1]) if (m[r][x] === null) m[r][x] = (stream[k++] === '1') !== ((r + x) % 2 === 0);
    }
    up = !up;
  }
  return m;
}
export function qrSvg(text) {
  const m = qrMatrix(text), n = SIZE + 8;
  const d = m.flatMap((row, r) => row.map((v, c) => (v ? `M${c + 4} ${r + 4}h1v1h-1z` : ''))).join('');
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="휴대폰 연결 QR 코드"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
