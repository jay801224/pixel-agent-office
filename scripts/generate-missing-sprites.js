#!/usr/bin/env node
// Generate the 16 missing furniture sprites that have empty PNGs
// These sprites have metadata coordinates pointing beyond the tileset boundary (Y >= 512)
// so we create them as new pixel art matching the existing art style.
//
// Color palette:
//   K = #391624 (darkest outline/shadow)
//   D = #894666 (dark cushion/mauve)
//   L = #b87989 (light cushion/mauve)
//   G = #a2aaaf (medium gray)
//   S = #617275 (dark gray, shelf frame)
//   H = #d0d2d4 (light gray)
//   X = #e1e3e9 (near white)
//   W = #734934 (dark wood)
//   M = #a17849 (medium wood)
//   Y = #c1a96c (light wood)
//   g = #3c8b5b (dark green)
//   l = #68ba8b (light green)
//   B = #6181b6 (book blue dark)
//   b = #6296e8 (book blue light)
//   R = #9c2e3f (book red dark)
//   r = #d34b58 (book red light)
//   E = #2e5939 (dark foliage)
//   F = #4a8c5c (medium foliage)
//   f = #6db87e (light foliage)
//   P = #dbd5c0 (white pot light)
//   p = #b8b2a0 (white pot mid)
//   q = #8a857a (white pot dark)

const { PNG } = require('pngjs')
const fs = require('fs')
const path = require('path')

const COLORS = {
  '.': null, // transparent
  K: [0x39, 0x16, 0x24],
  D: [0x89, 0x46, 0x66],
  L: [0xb8, 0x79, 0x89],
  G: [0xa2, 0xaa, 0xaf],
  S: [0x61, 0x72, 0x75],
  H: [0xd0, 0xd2, 0xd4],
  X: [0xe1, 0xe3, 0xe9],
  W: [0x73, 0x49, 0x34],
  M: [0xa1, 0x78, 0x49],
  Y: [0xc1, 0xa9, 0x6c],
  g: [0x3c, 0x8b, 0x5b],
  l: [0x68, 0xba, 0x8b],
  B: [0x61, 0x81, 0xb6],
  b: [0x62, 0x96, 0xe8],
  R: [0x9c, 0x2e, 0x3f],
  r: [0xd3, 0x4b, 0x58],
  E: [0x2e, 0x59, 0x39],
  F: [0x4a, 0x8c, 0x5c],
  f: [0x6d, 0xb8, 0x7e],
  P: [0xdb, 0xd5, 0xc0],
  p: [0xb8, 0xb2, 0xa0],
  q: [0x8a, 0x85, 0x7a],
}

function createPng(rows) {
  const height = rows.length
  const width = rows[0].length
  const png = new PNG({ width, height })

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ch = rows[y][x]
      const idx = (y * width + x) * 4
      const color = COLORS[ch]
      if (!color) {
        png.data[idx] = 0
        png.data[idx + 1] = 0
        png.data[idx + 2] = 0
        png.data[idx + 3] = 0
      } else {
        png.data[idx] = color[0]
        png.data[idx + 1] = color[1]
        png.data[idx + 2] = color[2]
        png.data[idx + 3] = 255
      }
    }
  }
  return PNG.sync.write(png)
}

function parseGrid(template) {
  return template
    .trim()
    .split('\n')
    .map((line) => line.trim().split(' '))
}

const BASE = path.join(__dirname, '..', 'webview-ui', 'public', 'assets', 'furniture')

// ═══════════════════════════════════════════════════════════
// 1. WOODEN_BOOKSHELF_SMALL (32x32, 2x2 tiles, bg=1)
//    A shorter, wider wooden bookshelf based on BOOKSHELF_TALL style
// ═══════════════════════════════════════════════════════════
const WOODEN_BOOKSHELF_SMALL = parseGrid(`
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
S S S . . . . . . . . . . . . . . . . . . . . . . . . . . S S S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S H G H H H H H H H H H H H H H H H H H H H H H H H H H G H S
S H G H H H H H H H H H H H H H H H H H H H H H H H H H G H S
S H G H H H H H H H H H H H H H H H H H H H H H H H H H G H S
S H G X X X X X X X X X X X X X X X X X X X X X X X X X G H S
K G S G G G G G G G G G G G G G G G G G G G G G G G G G S G K
K G K K K K K K K K K K K K K K K K K K K K K K K K K K K K G K
K G K S S S S S S S S S S S S S S S S S S S S S S S S S K G K
K G K S S S S S S S S S S S S S S S S S S S S S S S S S K G K
K G K S G G G G G G G G G G G G G G G G G G G G G G G S K G K
K G K S G G G G G G G G G G G G G G G G G G G G G G G S K G K
K G S G H H H H H H H H H H H H H H H H H H H H H H H S G K
K G K K K K K K K K K K K K K K K K K K K K K K K K K K K K G K
K G K S S S S S S S S S S S S S S S S S S S S S S S S S K G K
K G K S S S S S S S S S S S S S S S S S S S S S S S S S K G K
K G K S G G G G G G G G G G G G G G G G G G G G G G G S K G K
K G K S G G G G G G G G G G G G G G G G G G G G G G G S K G K
K G S G H H H H H H H H H H H H H H H H H H H H H H H S G K
K G K K K K K K K K K K K K K K K K K K K K K K K K K K K K G K
K G K S S S S S S S S S S S S S S S S S S S S S S S S S K G K
K G K S S S S S S S S S S S S S S S S S S S S S S S S S K G K
K G K S G G G G G G G G G G G G G G G G G G G G G G G S K G K
K G K S G G G G G G G G G G G G G G G G G G G G G G G S K G K
K G K G H H H H H H H H H H H H H H H H H H H H H H H K G K
K G K K K K K K K K K K K K K K K K K K K K K K K K K K K K G K
K K K . . . . . . . . . . . . . . . . . . . . . . . . . . K K K
`)

// ═══════════════════════════════════════════════════════════
// 2. FULL_WOODEN_BOOKSHELF_SMALL (32x32) - same but with books
// ═══════════════════════════════════════════════════════════
const FULL_WOODEN_BOOKSHELF_SMALL = parseGrid(`
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
S S S . . . . . . . . . . . . . . . . . . . . . . . . . . S S S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S H G H H H H H H H H H H H H H H H H H H H H H H H H H G H S
S H G H H H H H H H H H H H H H H H H H H H H H H H H H G H S
S H G H H H H H H H H H H H H H H H H H H H H H H H H H G H S
S H G X X X X X X X X X X X X X X X X X X X X X X X X X G H S
K G S G G G G G G G G G G G G G G G G G G G G G G G G G S G K
K G K K K K K K K K K K K K K K K K K K K K K K K K K K K K G K
K G K S K B B K g g K S S S S S K W W K W W K S S S S S K G K
K G K S K B B K g g K S S S S S K W W K W W K S S S S S K G K
K G K S K b b K X X K S G G G S K M M K M M K S G G G S K G K
K G K S K b b K l l K S G G G S K M M K M M K S G G G S K G K
K G S G H H H H H H H H H H H H H H H H H H H H H H H S G K
K G K K K K K K K K K K K K K K K K K K K K K K K K K K K K G K
K G K S S S K R K W W K g g K B B K S S S S S S S S S S K G K
K G K S S S K R K W W K g g K B B K S S S S S S S S S S K G K
K G K S G G K r K M M K X X K b b K S G G G G G G G G S K G K
K G K S G G K r K M M K l l K b b K S G G G G G G G G S K G K
K G S G H H H H H H H H H H H H H H H H H H H H H H H S G K
K G K K K K K K K K K K K K K K K K K K K K K K K K K K K K G K
K G K S S K W W K B B K S S S S S K g g K R K S S S S K G K
K G K S S K W W K B B K S S S S S K g g K R K S S S S K G K
K G K S G K M M K b b K S G G G S K l l K r K S G G S K G K
K G K S G K M M K b b K S G G G S K l l K r K S G G S K G K
K G K G H H H H H H H H H H H H H H H H H H H H H H H K G K
K G K K K K K K K K K K K K K K K K K K K K K K K K K K K K G K
K K K . . . . . . . . . . . . . . . . . . . . . . . . . . K K K
`)

// ═══════════════════════════════════════════════════════════
// 3. WHITE_BOOKSHELF_1 (32x32) - white/gray bookshelf, empty
// ═══════════════════════════════════════════════════════════
const WHITE_BOOKSHELF_1 = parseGrid(`
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
G G G . . . . . . . . . . . . . . . . . . . . . . . . . . G G G
G X G G G G G G G G G G G G G G G G G G G G G G G G G G G G X G
G X H X X X X X X X X X X X X X X X X X X X X X X X X X H X G
G X H X X X X X X X X X X X X X X X X X X X X X X X X X H X G
G X H X X X X X X X X X X X X X X X X X X X X X X X X X H X G
G X H X X X X X X X X X X X X X X X X X X X X X X X X X H X G
S H G H H H H H H H H H H H H H H H H H H H H H H H H G H S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S H S G G G G G G G G G G G G G G G G G G G G G G G G G S H S
S H S G G G G G G G G G G G G G G G G G G G G G G G G G S H S
S H S G H H H H H H H H H H H H H H H H H H H H H H H S H S
S H S G H H H H H H H H H H H H H H H H H H H H H H H S H S
S H G H X X X X X X X X X X X X X X X X X X X X X X X G H S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S H S G G G G G G G G G G G G G G G G G G G G G G G G G S H S
S H S G G G G G G G G G G G G G G G G G G G G G G G G G S H S
S H S G H H H H H H H H H H H H H H H H H H H H H H H S H S
S H S G H H H H H H H H H H H H H H H H H H H H H H H S H S
S H G H X X X X X X X X X X X X X X X X X X X X X X X G H S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S H S G G G G G G G G G G G G G G G G G G G G G G G G G S H S
S H S G G G G G G G G G G G G G G G G G G G G G G G G G S H S
S H S G H H H H H H H H H H H H H H H H H H H H H H H S H S
S H S G H H H H H H H H H H H H H H H H H H H H H H H S H S
S H S H X X X X X X X X X X X X X X X X X X X X X X X S H S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S S S . . . . . . . . . . . . . . . . . . . . . . . . . . S S S
`)

// ═══════════════════════════════════════════════════════════
// 4. FULL_WHITE_BOOKSHELF_1 (32x32) - white bookshelf with books
// ═══════════════════════════════════════════════════════════
const FULL_WHITE_BOOKSHELF_1 = parseGrid(`
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
G G G . . . . . . . . . . . . . . . . . . . . . . . . . . G G G
G X G G G G G G G G G G G G G G G G G G G G G G G G G G G G X G
G X H X X X X X X X X X X X X X X X X X X X X X X X X X H X G
G X H X X X X X X X X X X X X X X X X X X X X X X X X X H X G
G X H X X X X X X X X X X X X X X X X X X X X X X X X X H X G
G X H X X X X X X X X X X X X X X X X X X X X X X X X X H X G
S H G H H H H H H H H H H H H H H H H H H H H H H H H G H S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S H S G S B B S g g S G G G G G S W W S W W S G G G G S H S
S H S G S B B S g g S G G G G G S W W S W W S G G G G S H S
S H S G S b b S X X S G H H H S S M M S M M S G H H H S H S
S H S G S b b S l l S G H H H S S M M S M M S G H H H S H S
S H G H X X X X X X X X X X X X X X X X X X X X X X X G H S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S H S G G S R S W W S g g S B B S G G G G G G G G G G S H S
S H S G G S R S W W S g g S B B S G G G G G G G G G G S H S
S H S G H S r S M M S X X S b b S G H H H H H H H H S H S
S H S G H S r S M M S l l S b b S G H H H H H H H H S H S
S H G H X X X X X X X X X X X X X X X X X X X X X X X G H S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S H S G S W W S B B S G G G G S g g S R S G G G G G S H S
S H S G S W W S B B S G G G G S g g S R S G G G G G S H S
S H S G S M M S b b S G H H S S l l S r S G H H H S H S
S H S G S M M S b b S G H H S S l l S r S G H H H S H S
S H S H X X X X X X X X X X X X X X X X X X X X X X X S H S
S H S S S S S S S S S S S S S S S S S S S S S S S S S S S S H S
S S S . . . . . . . . . . . . . . . . . . . . . . . . . . S S S
`)

// ═══════════════════════════════════════════════════════════
// 5. TABLE_WOOD_LG (32x64, 2x4, bg=1)
//    A large wooden table (conference-style)
// ═══════════════════════════════════════════════════════════
const TABLE_WOOD_LG = parseGrid(`
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
W W W W W W W W W W W W W W W W W W W W W W W W W W W W W W W W
W Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y W
K M M M M M M M M M M M M M M M M M M M M M M M M M M M M M M K
K K K K K K K K K K K K K K K K K K K K K K K K K K K K K K K K
. K W W K K . . . . . . . . . . . . . . . . . . . . K K W W K .
. K M W K K . . . . . . . . . . . . . . . . . . . . K K W M K .
. K K K K K . . . . . . . . . . . . . . . . . . . . K K K K K .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. K W W K K . . . . . . . . . . . . . . . . . . . . K K W W K .
. K M W K K . . . . . . . . . . . . . . . . . . . . K K W M K .
. K K K K K . . . . . . . . . . . . . . . . . . . . K K K K K .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. K W W K K . . . . . . . . . . . . . . . . . . . . K K W W K .
. K M W K K . . . . . . . . . . . . . . . . . . . . K K W M K .
. K K K K K . . . . . . . . . . . . . . . . . . . . K K K K K .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
`)

// ═══════════════════════════════════════════════════════════
// 6-8. PLANT_1/2/3 (16x32, 1x2, bg=1) — potted plants (brown pot)
// ═══════════════════════════════════════════════════════════
const PLANT_1 = parseGrid(`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . g . . . . . . . .
. . . . . . g F g . . . . . . .
. . . . . g F f F g . . . . . .
. . . . g F f l f F g . . . . .
. . . . g F l l l F g . . . . .
. . . . . g F f F g . . . . . .
. . . . . . g F g . . . . . . .
. . . . . . g F g . . . . . . .
. . . . . . E E E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . W W W . . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M Y M W . . . . . .
. . . . . W M Y M W . . . . . .
. . . . . . W W W . . . . . . .
. . . . . . K K K . . . . . . .
. . . . . . . . . . . . . . . .
`)

const PLANT_2 = parseGrid(`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . g . . . . . . . .
. . . . . . g F g . . . . . . .
. . . . . g F f F g . . . . . .
. . . . g f l l l f g . . . . .
. . . g F f l l l f F g . . . .
. . . g F l l l l l F g . . . .
. . . . g F f l f F g . . . . .
. . . . . g g F g g . . . . . .
. . . . . . g F g . . . . . . .
. . . . . . E F E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . W W W . . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M Y M W . . . . . .
. . . . . W M Y M W . . . . . .
. . . . . . W W W . . . . . . .
. . . . . . K K K . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
`)

const PLANT_3 = parseGrid(`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . g . . . . . . . . . .
. . . . g F g . . . g . . . . .
. . . . g f g . . g F g . . . .
. . . g F f F g . g f F g . . .
. . . g f l f g g F f l g . . .
. . . . g l l f f l l g . . . .
. . . . . g f l l f g . . . . .
. . . . . . g l l g . . . . . .
. . . . . . g F g . . . . . . .
. . . . . . E F E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . W W W . . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M M M W . . . . . .
. . . . . W M Y M W . . . . . .
. . . . . W M Y M W . . . . . .
. . . . . . W W W . . . . . . .
. . . . . . K K K . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
`)

// ═══════════════════════════════════════════════════════════
// 9-11. WHITE_PLANT_1/2/3 (16x32) — same foliage, white/cream pot
// ═══════════════════════════════════════════════════════════
const WHITE_PLANT_1 = parseGrid(`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . g . . . . . . . .
. . . . . . g F g . . . . . . .
. . . . . g F f F g . . . . . .
. . . . g F f l f F g . . . . .
. . . . g F l l l F g . . . . .
. . . . . g F f F g . . . . . .
. . . . . . g F g . . . . . . .
. . . . . . g F g . . . . . . .
. . . . . . E E E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . q q q . . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p P p q . . . . . .
. . . . . q p P p q . . . . . .
. . . . . . q q q . . . . . . .
. . . . . . K K K . . . . . . .
. . . . . . . . . . . . . . . .
`)

const WHITE_PLANT_2 = parseGrid(`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . g . . . . . . . .
. . . . . . g F g . . . . . . .
. . . . . g F f F g . . . . . .
. . . . g f l l l f g . . . . .
. . . g F f l l l f F g . . . .
. . . g F l l l l l F g . . . .
. . . . g F f l f F g . . . . .
. . . . . g g F g g . . . . . .
. . . . . . g F g . . . . . . .
. . . . . . E F E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . q q q . . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p P p q . . . . . .
. . . . . q p P p q . . . . . .
. . . . . . q q q . . . . . . .
. . . . . . K K K . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
`)

const WHITE_PLANT_3 = parseGrid(`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . g . . . . . . . . . .
. . . . g F g . . . g . . . . .
. . . . g f g . . g F g . . . .
. . . g F f F g . g f F g . . .
. . . g f l f g g F f l g . . .
. . . . g l l f f l l g . . . .
. . . . . g f l l f g . . . . .
. . . . . . g l l g . . . . . .
. . . . . . g F g . . . . . . .
. . . . . . E F E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . E g E . . . . . . .
. . . . . . q q q . . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p p p q . . . . . .
. . . . . q p P p q . . . . . .
. . . . . q p P p q . . . . . .
. . . . . . q q q . . . . . . .
. . . . . . K K K . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
`)

// ═══════════════════════════════════════════════════════════
// 12. CHAIR_CUSHIONED_LG_FRONT (32x16, 2x1) — 2-seat couch front
// ═══════════════════════════════════════════════════════════
const CHAIR_CUSHIONED_LG_FRONT = parseGrid(`
. . . D D D D D D D D D D D D D D D D D D D D D D D D D D D . .
. . D L L L L L L L L L L L L L L L L L L L L L L L L L L L D .
. . D L L L L L L L L L L L L L L L L L L L L L L L L L L L D .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K K D D D D D D D D D D D D D K D D D D D D D D D D D K K .
. . D L L L L L L L L L L L L L L D L L L L L L L L L L L L D .
. . D L L L L L L L L L L L L L L D L L L L L L L L L L L L D .
. . D L L L L L L L L L L L L L L D L L L L L L L L L L L L D .
. . D L L L L L L L L L L L L L L D L L L L L L L L L L L L D .
. . D L L L L L L L L L L L L L L D L L L L L L L L L L L L D .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K K K K K K K K K K K K K K K K K K K K K K K K K K K K K K .
. . K G K K K K K K K K K K K K K K K K K K K K K K K K K K G K .
. . K K K . . . . . . . . . . . . . . . . . . . . . . . K K K .
`)

// ═══════════════════════════════════════════════════════════
// 13. CHAIR_CUSHIONED_LG_BACK (32x16, 2x1)
// ═══════════════════════════════════════════════════════════
const CHAIR_CUSHIONED_LG_BACK = parseGrid(`
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . D D D D D D D D D D D D D D D D D D D D D D D D D D D . .
. . D L L L L L L L L L L L L L L L L L L L L L L L L L L L D .
. . D L L L L L L L L L L L L L L L L L L L L L L L L L L L D .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K D D D D D D D D D D D D D D D D D D D D D D D D D D D K .
. . K K K K K K K K K K K K K K K K K K K K K K K K K K K K K K .
. . K G K K K K K K K K K K K K K K K K K K K K K K K K K K G K .
. . K K K . . . . . . . . . . . . . . . . . . . . . . . K K K .
`)

// ═══════════════════════════════════════════════════════════
// 14. CHAIR_CUSHIONED_LG_RIGHT (16x32, 1x2) — armrest on left
// ═══════════════════════════════════════════════════════════
const CHAIR_CUSHIONED_LG_RIGHT = parseGrid(`
. . . D D . . . . . . . . . . .
. . D L L D . . . . . . . . . .
. . D L L D . . . . . . . . . .
. . D L L D . . . . . . . . . .
. . D L L D D D D D D D D . . .
. . D L L D L L L L L L L D . .
. . D L L D L L L L L L L D . .
. . D L L D L L L L L L L D . .
. . K D D K L L L L L L L D . .
. . K D D K L L L L L L L D . .
. . K D D D L L L L L L L D . .
. . K D D D L L L L L L L D . .
. . K D D D D D D D D D D K . .
. . K K K K K K K K K K K K . .
. . K G K K K K K K K K G K . .
. . K K K . . . . . . K K K . .
. . . D D . . . . . . . . . . .
. . D L L D . . . . . . . . . .
. . D L L D . . . . . . . . . .
. . D L L D . . . . . . . . . .
. . D L L D D D D D D D D . . .
. . D L L D L L L L L L L D . .
. . D L L D L L L L L L L D . .
. . D L L D L L L L L L L D . .
. . K D D K L L L L L L L D . .
. . K D D K L L L L L L L D . .
. . K D D D L L L L L L L D . .
. . K D D D L L L L L L L D . .
. . K D D D D D D D D D D K . .
. . K K K K K K K K K K K K . .
. . K G K K K K K K K K G K . .
. . K K K . . . . . . K K K . .
`)

// ═══════════════════════════════════════════════════════════
// 15. CHAIR_CUSHIONED_LG_LEFT (16x32, 1x2) — armrest on right
// ═══════════════════════════════════════════════════════════
const CHAIR_CUSHIONED_LG_LEFT = parseGrid(`
. . . . . . . . . . . D D . . .
. . . . . . . . . . D L L D . .
. . . . . . . . . . D L L D . .
. . . . . . . . . . D L L D . .
. . . D D D D D D D D L L D . .
. . D L L L L L L L D L L D . .
. . D L L L L L L L D L L D . .
. . D L L L L L L L D L L D . .
. . D L L L L L L L K D D K . .
. . D L L L L L L L K D D K . .
. . D L L L L L L L D D D K . .
. . D L L L L L L L D D D K . .
. . K D D D D D D D D D D K . .
. . K K K K K K K K K K K K . .
. . K G K K K K K K K K G K . .
. . K K K . . . . . . K K K . .
. . . . . . . . . . . D D . . .
. . . . . . . . . . D L L D . .
. . . . . . . . . . D L L D . .
. . . . . . . . . . D L L D . .
. . . D D D D D D D D L L D . .
. . D L L L L L L L D L L D . .
. . D L L L L L L L D L L D . .
. . D L L L L L L L D L L D . .
. . D L L L L L L L K D D K . .
. . D L L L L L L L K D D K . .
. . D L L L L L L L D D D K . .
. . D L L L L L L L D D D K . .
. . K D D D D D D D D D D K . .
. . K K K K K K K K K K K K . .
. . K G K K K K K K K K G K . .
. . K K K . . . . . . K K K . .
`)

// ═══════════════════════════════════════════════════════════
// 16. COFFEE_TABLE_LG (32x32, 2x2, bg=1)
// ═══════════════════════════════════════════════════════════
const COFFEE_TABLE_LG = parseGrid(`
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
W W W W W W W W W W W W W W W W W W W W W W W W W W W W W W W W
W Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y M M M M M M M M M M M M M M M M M M M M M M M M M M M M Y W
W Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y Y W
K M M M M M M M M M M M M M M M M M M M M M M M M M M M M M M K
K K K K K K K K K K K K K K K K K K K K K K K K K K K K K K K K
. K W W K K . . . . . . . . . . . . . . . . . . . . K K W W K .
. K M W K K . . . . . . . . . . . . . . . . . . . . K K W M K .
. K K K K K . . . . . . . . . . . . . . . . . . . . K K K K K .
. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
`)

// ═══════════════════════════════════════════════════════════
// Write all sprites
// ═══════════════════════════════════════════════════════════
const sprites = [
  { name: 'WOODEN_BOOKSHELF_SMALL', dir: 'storage', data: WOODEN_BOOKSHELF_SMALL },
  { name: 'FULL_WOODEN_BOOKSHELF_SMALL', dir: 'storage', data: FULL_WOODEN_BOOKSHELF_SMALL },
  { name: 'WHITE_BOOKSHELF_1', dir: 'storage', data: WHITE_BOOKSHELF_1 },
  { name: 'FULL_WHITE_BOOKSHELF_1', dir: 'storage', data: FULL_WHITE_BOOKSHELF_1 },
  { name: 'TABLE_WOOD_LG', dir: 'desks', data: TABLE_WOOD_LG },
  { name: 'PLANT_1', dir: 'decor', data: PLANT_1 },
  { name: 'PLANT_2', dir: 'decor', data: PLANT_2 },
  { name: 'PLANT_3', dir: 'decor', data: PLANT_3 },
  { name: 'WHITE_PLANT_1', dir: 'decor', data: WHITE_PLANT_1 },
  { name: 'WHITE_PLANT_2', dir: 'decor', data: WHITE_PLANT_2 },
  { name: 'WHITE_PLANT_3', dir: 'decor', data: WHITE_PLANT_3 },
  { name: 'CHAIR_CUSHIONED_LG_FRONT', dir: 'chairs', data: CHAIR_CUSHIONED_LG_FRONT },
  { name: 'CHAIR_CUSHIONED_LG_BACK', dir: 'chairs', data: CHAIR_CUSHIONED_LG_BACK },
  { name: 'CHAIR_CUSHIONED_LG_RIGHT', dir: 'chairs', data: CHAIR_CUSHIONED_LG_RIGHT },
  { name: 'CHAIR_CUSHIONED_LG_LEFT', dir: 'chairs', data: CHAIR_CUSHIONED_LG_LEFT },
  { name: 'COFFEE_TABLE_LG', dir: 'desks', data: COFFEE_TABLE_LG },
]

let ok = 0
let fail = 0
for (const s of sprites) {
  const outPath = path.join(BASE, s.dir, s.name + '.png')
  try {
    const buf = createPng(s.data)
    fs.writeFileSync(outPath, buf)
    console.log(`OK  ${s.name} (${s.data[0].length}x${s.data.length}) → ${outPath}`)
    ok++
  } catch (err) {
    console.error(`FAIL ${s.name}: ${err.message}`)
    fail++
  }
}

console.log(`\nDone: ${ok} OK, ${fail} failed`)
