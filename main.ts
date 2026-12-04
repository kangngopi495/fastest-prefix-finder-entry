// Fastest Prefix Finder — Node 22, satu berkas, hanya modul bawaan.
//
// Membaca /input/<id>.in, menulis /output/<id>.out.
// id = nama berkas masukan tanpa direktori dan tanpa akhiran .in.
// Tidak membaca stdin, tidak mencetak jawaban ke stdout.
//
// Cara pemanggilan yang didukung (id dikenali dari argumen):
//   node main.ts <id>
//   node main.ts /input/<id>.in
//   node main.ts /input/<id>.in /output/<id>.out
//   node main.ts            (tanpa argumen: pakai satu-satunya *.in di /input)
//
// Algoritma: trie per titik kode Unicode. Satu simpul per awalan berbeda,
// tiap simpul menyimpan jumlah baris yang melewatinya dan peta anak-anaknya.
// Tidak ada awalan yang disimpan sebagai string sendiri. Penjelajahan trie
// memakai tumpukan yang dikelola sendiri (tanpa rekursi).

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const MIN_PREFIX = 8;
const MIN_SHARED = 2;
const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function resolvePaths(): { inPath: string; outPath: string } {
  const args = process.argv.slice(2);
  if (args.length >= 2) {
    return { inPath: args[0], outPath: args[1] };
  }
  if (args.length === 1) {
    const a = args[0];
    if (a.endsWith('.in') || a.indexOf('/') !== -1) {
      const id = stripInSuffix(basename(a));
      return { inPath: a, outPath: join(OUTPUT_DIR, id + '.out') };
    }
    const id = stripInSuffix(a);
    return { inPath: join(INPUT_DIR, id + '.in'), outPath: join(OUTPUT_DIR, id + '.out') };
  }
  // MAKEFUN_INPUT_DIR boleh menunjuk langsung ke satu berkas .in,
  // bukan direktori. Pemindaian tanpa argumen hanya menghitung *.in
  // (prompt.txt dan berkas non-.in lain diabaikan).
  let files: string[];
  try {
    files = readdirSync(INPUT_DIR).filter((f) => f.endsWith('.in')).sort();
  } catch {
    files = [];
  }
  if (files.length === 0) {
    if (INPUT_DIR.endsWith('.in')) {
      const id = stripInSuffix(basename(INPUT_DIR));
      return { inPath: INPUT_DIR, outPath: join(OUTPUT_DIR, id + '.out') };
    }
    throw new Error('no .in file found in ' + INPUT_DIR);
  }
  const id = files[0].slice(0, -3);
  return { inPath: join(INPUT_DIR, files[0]), outPath: join(OUTPUT_DIR, id + '.out') };
}

function stripInSuffix(name: string): string {
  return name.endsWith('.in') ? name.slice(0, -3) : name;
}

function main(): void {
  const { inPath, outPath } = resolvePaths();
  const buf = readFileSync(inPath);

  // --- Trie: satu simpul per awalan berbeda ---
  // counts[i]   = jumlah baris yang melewati simpul i
  // children[i] = peta titik kode -> simpul anak
  // parent[i]   = simpul induk (-1 untuk akar)
  // charFromParent[i] = titik kode dari induk ke simpul i
  const counts: number[] = [0];
  const children: Map<number, number>[] = [new Map()];
  const parent: number[] = [-1];
  const charFromParent: number[] = [-1];

  function newNode(p: number, cp: number): number {
    const idx = counts.length;
    counts.push(0);
    children.push(new Map());
    parent.push(p);
    charFromParent.push(cp);
    return idx;
  }

  // --- Bangun trie, satu kali baca buffer ---
  // Baris dipisah pada byte 0x0A. Baris baru terakhir mengakhiri baris
  // terakhir dan tidak memulai baris baru; tanpa baris baru di akhir,
  // sisa byte tetap satu baris. Berkas kosong = nol baris.
  let node = 0;
  let i = 0;
  const n = buf.length;
  while (i < n) {
    node = 0;
    // Satu baris: byte [i, lineEnd), lineEnd di byte 0x0A atau n.
    let lineEnd = i;
    while (lineEnd < n && buf[lineEnd] !== 0x0a) lineEnd++;
    let j = i;
    while (j < lineEnd) {
      const b0 = buf[j];
      let cp: number;
      if (b0 < 0x80) {
        cp = b0;
        j += 1;
      } else if (
        b0 >= 0xc2 && b0 < 0xe0 &&
        j + 1 < lineEnd && (buf[j + 1] & 0xc0) === 0x80
      ) {
        cp = ((b0 & 0x1f) << 6) | (buf[j + 1] & 0x3f);
        j += 2;
      } else if (
        b0 >= 0xe0 && b0 < 0xf0 &&
        j + 2 < lineEnd &&
        (buf[j + 1] & 0xc0) === 0x80 && (buf[j + 2] & 0xc0) === 0x80
      ) {
        cp = ((b0 & 0x0f) << 12) | ((buf[j + 1] & 0x3f) << 6) | (buf[j + 2] & 0x3f);
        j += 3;
      } else if (
        b0 >= 0xf0 && b0 < 0xf5 &&
        j + 3 < lineEnd &&
        (buf[j + 1] & 0xc0) === 0x80 && (buf[j + 2] & 0xc0) === 0x80 &&
        (buf[j + 3] & 0xc0) === 0x80
      ) {
        cp =
          ((b0 & 0x07) << 18) | ((buf[j + 1] & 0x3f) << 12) |
          ((buf[j + 2] & 0x3f) << 6) | (buf[j + 3] & 0x3f);
        j += 4;
      } else {
        // Byte malformed (tidak mungkin pada UTF-8 valid): perlakukan
        // byte itu sendiri sebagai satu titik kode agar tetap maju.
        cp = b0;
        j += 1;
      }
      const kids = children[node];
      let child = kids.get(cp);
      if (child === undefined) {
        child = newNode(node, cp);
        kids.set(cp, child);
      }
      node = child;
      counts[node]++;
    }
    i = lineEnd + 1;
  }

  // --- Cari awalan terbaik: DFS pre-order iteratif ---
  // Anak dikunjungi dalam urutan titik kode naik, sehingga awalan-awalan
  // terunjungi dalam urutan titik kode (awalan yang merupakan awalan dari
  // awalan lain dikunjungi lebih dulu). Karena itu, untuk jumlah dan
  // panjang yang sama, yang pertama dikunjungi adalah yang terkecil, dan
  // aturan penggantian cukup: jumlah lebih besar, atau jumlah sama dan
  // panjang lebih besar. Tidak perlu perbandingan leksikografis eksplisit.
  let bestNode = -1;
  let bestCount = 0;
  let bestDepth = 0;

  // Tumpukan entri [simpul, kedalaman]; anak didorong terbalik agar yang
  // terkecil keluar lebih dulu.
  const stackNode: number[] = [0];
  const stackDepth: number[] = [0];
  while (stackNode.length > 0) {
    const cur = stackNode.pop() as number;
    const depth = stackDepth.pop() as number;
    const count = counts[cur];
    if (depth >= MIN_PREFIX && count >= MIN_SHARED) {
      if (count > bestCount || (count === bestCount && depth > bestDepth)) {
        bestNode = cur;
        bestCount = count;
        bestDepth = depth;
      }
    }
    const kids = children[cur];
    if (kids.size > 0) {
      const keys = Array.from(kids.keys()).sort((a, b) => a - b);
      for (let k = keys.length - 1; k >= 0; k--) {
        stackNode.push(kids.get(keys[k]) as number);
        stackDepth.push(depth + 1);
      }
    }
  }

  // --- Rekonstruksi awalan terbaik dari rantai induk ---
  let out: string;
  if (bestNode === -1) {
    out = '\n0\n';
  } else {
    const cps: number[] = new Array<number>(bestDepth);
    let cur = bestNode;
    for (let d = bestDepth - 1; d >= 0; d--) {
      cps[d] = charFromParent[cur];
      cur = parent[cur];
    }
    const parts: string[] = new Array<string>(bestDepth);
    for (let d = 0; d < bestDepth; d++) parts[d] = String.fromCodePoint(cps[d]);
    out = parts.join('') + '\n' + bestCount + '\n';
  }

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, out, 'utf8');
}

main();
