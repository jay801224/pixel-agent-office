#!/usr/bin/env node
// Generate POOL_TABLE_VERTICAL (32x48) — a 90° rotation of the horizontal pool table.
// The vertical version is 2x3 tiles (32px wide, 48px tall).
//
// Color palette (matching existing POOL_TABLE):
//   A = #5c3a1e (dark wood frame)
//   B = #9b6b3e (medium wood frame)
//   C = #7b4f2a (wood frame mid)
//   D = #1a1a1a (pockets/black)
//   E = #2e8b57 (rail cushion green)
//   F = #2080b0 (felt light blue accent)
//   G = #1e6b3e (darker green)
//   H = #1a6b9b (felt main blue-green)
//   T = #0e4f75 (felt darker area)
//   I = #dd6622 (ball: orange)
//   J = #cc2222 (ball: red)
//   K = #f0e8d0 (ball: cream/cue ball)
//   L = #f0f0f0 (ball: white)
//   M = #222222 (ball: 8-ball)
//   N = #ddbb22 (ball: yellow)
//   P = #2244cc (ball: blue)
//   R = #772299 (ball: purple)
//   Q = #d4b87a (cue stick)
//   S = #c8a86e (cue stick lighter)
//   U = #3a2510 (shadow under table)

const { PNG } = require('pngjs')
const fs = require('fs')
const path = require('path')

const COLORS = {
  '.': null, // transparent
  A: [0x5c, 0x3a, 0x1e],
  B: [0x9b, 0x6b, 0x3e],
  C: [0x7b, 0x4f, 0x2a],
  D: [0x1a, 0x1a, 0x1a],
  E: [0x2e, 0x8b, 0x57],
  F: [0x20, 0x80, 0xb0],
  G: [0x1e, 0x6b, 0x3e],
  H: [0x1a, 0x6b, 0x9b],
  T: [0x0e, 0x4f, 0x75],
  I: [0xdd, 0x66, 0x22],
  J: [0xcc, 0x22, 0x22],
  K: [0xf0, 0xe8, 0xd0],
  L: [0xf0, 0xf0, 0xf0],
  M: [0x22, 0x22, 0x22],
  N: [0xdd, 0xbb, 0x22],
  P: [0x22, 0x44, 0xcc],
  R: [0x77, 0x22, 0x99],
  Q: [0xd4, 0xb8, 0x7a],
  S: [0xc8, 0xa8, 0x6e],
  U: [0x3a, 0x25, 0x10],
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

// Build the 32x48 grid programmatically for pixel-accurate placement.
//
// Column layout (symmetric):
//   0-2:   transparent margin (3px)
//   3:     outer wood frame A (or D at pocket rows)
//   4:     cushion E
//   5:     inner rail G
//   6-25:  playing surface (20px)
//   26:    inner rail G
//   27:    cushion E
//   28:    outer wood frame A (or D at pocket rows)
//   29-31: transparent margin (3px)
//
// Row layout:
//   0-1:   transparent
//   2:     shadow above table
//   3-4:   top rail (wood frame, pockets at corners+center)
//   5:     top cushion green band
//   6:     top inner cushion / accent
//   7:     blue accent stripe
//   8-38:  main felt (with balls, cue stick)
//   39:    blue accent stripe bottom
//   40:    bottom inner cushion
//   41:    bottom cushion green band
//   42-43: bottom rail (wood frame, pockets)
//   44:    front edge / table base
//   45:    front face highlight
//   46:    shadow under table
//   47:    transparent

const W = 32
const H = 48

// Initialize all transparent
const grid = []
for (let y = 0; y < H; y++) {
  grid[y] = new Array(W).fill('.')
}

function set(y, x, c) {
  if (y >= 0 && y < H && x >= 0 && x < W) {
    grid[y][x] = c
  }
}

function fillRect(y1, x1, y2, x2, c) {
  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++) {
      set(y, x, c)
    }
  }
}

// === Row 2: Shadow hint above table ===
fillRect(2, 4, 2, 27, 'U')

// === Rows 3-4: Top short rail (wood frame) ===
fillRect(3, 3, 3, 28, 'A')  // outer dark wood
fillRect(4, 3, 4, 28, 'A')  // second rail row
fillRect(4, 4, 4, 27, 'B')  // lighter wood inset

// Top pockets (corner + center)
set(3, 3, 'D'); set(3, 4, 'D')     // top-left corner pocket
set(4, 3, 'D'); set(4, 4, 'D')
set(3, 27, 'D'); set(3, 28, 'D')   // top-right corner pocket
set(4, 27, 'D'); set(4, 28, 'D')
set(3, 15, 'D'); set(3, 16, 'D')   // center pocket
set(4, 15, 'D'); set(4, 16, 'D')

// === Row 5: Top cushion band (green) ===
fillRect(5, 3, 5, 28, 'E')
set(5, 3, 'A'); set(5, 28, 'A')  // wood frame continues at edges

// === Row 6: Inner cushion / darker green ===
fillRect(6, 3, 6, 28, 'G')
set(6, 3, 'A'); set(6, 4, 'E'); set(6, 27, 'E'); set(6, 28, 'A')

// === Row 7: Blue accent stripe at top ===
fillRect(7, 6, 7, 25, 'F')
set(7, 3, 'A'); set(7, 4, 'E'); set(7, 5, 'G')
set(7, 26, 'G'); set(7, 27, 'E'); set(7, 28, 'A')

// === Rows 8-38: Main felt area ===
for (let y = 8; y <= 38; y++) {
  fillRect(y, 6, y, 25, 'H')
  set(y, 3, 'A'); set(y, 4, 'E'); set(y, 5, 'G')
  set(y, 26, 'G'); set(y, 27, 'E'); set(y, 28, 'A')
}

// Side pockets on long edges (midpoint ~row 22-23)
set(22, 3, 'D'); set(23, 3, 'D')
set(22, 28, 'D'); set(23, 28, 'D')

// === Row 39: Blue accent stripe at bottom ===
fillRect(39, 6, 39, 25, 'F')
set(39, 3, 'A'); set(39, 4, 'E'); set(39, 5, 'G')
set(39, 26, 'G'); set(39, 27, 'E'); set(39, 28, 'A')

// === Row 40: Bottom inner cushion ===
fillRect(40, 5, 40, 26, 'G')
set(40, 3, 'A'); set(40, 4, 'E'); set(40, 27, 'E'); set(40, 28, 'A')

// === Row 41: Bottom cushion band ===
fillRect(41, 4, 41, 27, 'E')
set(41, 3, 'A'); set(41, 28, 'A')

// === Rows 42-43: Bottom short rail (wood frame) ===
fillRect(42, 3, 42, 28, 'A')
fillRect(42, 4, 42, 27, 'B')
fillRect(43, 3, 43, 28, 'A')

// Bottom pockets (corner + center)
set(42, 3, 'D'); set(42, 4, 'D')
set(43, 3, 'D'); set(43, 4, 'D')
set(42, 27, 'D'); set(42, 28, 'D')
set(43, 27, 'D'); set(43, 28, 'D')
set(42, 15, 'D'); set(42, 16, 'D')
set(43, 15, 'D'); set(43, 16, 'D')

// === Row 44: Table front edge/base ===
fillRect(44, 3, 44, 28, 'C')
set(44, 3, 'A'); set(44, 28, 'A')

// === Row 45: Front face subtle highlight ===
fillRect(45, 4, 45, 27, 'A')

// === Row 46: Shadow under table ===
fillRect(46, 5, 46, 26, 'U')

// =============================================
// Billiard balls — triangle rack in upper area
// =============================================
// Row of 1 (top of triangle)
set(12, 15, 'N')   // yellow

// Row of 2
set(14, 14, 'P')   // blue
set(14, 16, 'J')   // red

// Row of 3 (center row with 8-ball)
set(16, 13, 'I')   // orange
set(16, 15, 'M')   // 8-ball
set(16, 17, 'R')   // purple

// Row of 4
set(18, 12, 'K')   // cream
set(18, 14, 'J')   // red
set(18, 16, 'N')   // yellow
set(18, 18, 'L')   // white

// Cue ball — lower on the table, separated from rack
set(31, 15, 'L')   // cue ball (white)

// Cue stick — diagonal line from lower-right
set(33, 19, 'Q')
set(34, 20, 'Q')
set(35, 21, 'S')
set(36, 22, 'S')

// =============================================
// Validate dimensions
// =============================================
if (grid.length !== 48) {
  console.error(`ERROR: Expected 48 rows, got ${grid.length}`)
  process.exit(1)
}
for (let i = 0; i < grid.length; i++) {
  if (grid[i].length !== 32) {
    console.error(`ERROR: Row ${i} has ${grid[i].length} columns, expected 32`)
    process.exit(1)
  }
}

const outPath = path.join(
  __dirname,
  '..',
  'webview-ui',
  'public',
  'assets',
  'furniture',
  'decor',
  'POOL_TABLE_VERTICAL.png'
)

try {
  const buf = createPng(grid)
  fs.writeFileSync(outPath, buf)
  console.log(
    `OK  POOL_TABLE_VERTICAL (${grid[0].length}x${grid.length}) → ${outPath}`
  )
} catch (err) {
  console.error(`FAIL: ${err.message}`)
  process.exit(1)
}
