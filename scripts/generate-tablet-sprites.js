#!/usr/bin/env node
// Generate wall-mounted scoreboard tablet sprites (ON and OFF states)
// Samsung Galaxy Tab A9 style tablet showing a billiards scoreboard
//
// Size: 16x32 (1x2 tiles) — same as wall clock
// Category: wall, canPlaceOnWalls: true
// groupId: SCOREBOARD_TABLET, orientation: front
//
// Color palette:
//   . = transparent
//   Z = #1a1a1a (bezel/frame dark)
//   z = #111111 (screen off / deep black)
//   0 = #1a1a2e (screen background navy)
//   1 = #2a2a3e (screen lighter area)
//   2 = #3a3a5a (divider line)
//   T = #e1e3e9 (white text/scores)
//   G = #a2aaaf (mount bracket gray)
//   S = #617275 (dark gray for mount detail)
//   5 = #0f0f28 (score panel header bg)
//   B = #8888cc (P1 header blue)
//   R = #cc8888 (P2 header red)
//   g = #22cc44 (LED green)

const { PNG } = require('pngjs')
const fs = require('fs')
const path = require('path')

const COLORS = {
  '.': null, // transparent
  Z: [0x1a, 0x1a, 0x1a],
  z: [0x11, 0x11, 0x11],
  '0': [0x1a, 0x1a, 0x2e],
  '1': [0x2a, 0x2a, 0x3e],
  '2': [0x3a, 0x3a, 0x5a],
  T: [0xe1, 0xe3, 0xe9],
  G: [0xa2, 0xaa, 0xaf],
  S: [0x61, 0x72, 0x75],
  '5': [0x0f, 0x0f, 0x28],
  B: [0x88, 0x88, 0xcc],
  R: [0xcc, 0x88, 0x88],
  g: [0x22, 0xcc, 0x44],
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

const BASE = path.join(__dirname, '..', 'webview-ui', 'public', 'assets', 'furniture', 'wall')

// ═══════════════════════════════════════════════════════════
// SCOREBOARD_TABLET_ON (16x32)
// Compact wall-mounted tablet showing billiards scoreboard
// Mount bracket at top, tablet body in lower portion
// Screen: P1 score | divider | P2 score, LED indicator
// ═══════════════════════════════════════════════════════════
const SCOREBOARD_TABLET_ON = parseGrid(`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . Z Z Z Z Z Z Z Z Z . . .
. . . . Z Z Z Z Z Z Z Z Z . . .
. . . . Z 0 0 0 0 2 0 0 0 Z . . .
. . . . Z 5 B 0 0 2 0 0 R Z . . .
. . . . Z 0 0 0 0 2 0 0 0 Z . . .
. . . . Z 0 T T 0 2 0 T T Z . . .
. . . . Z 0 T 0 T 2 T 0 T Z . . .
. . . . Z 0 T 0 T 2 T 0 T Z . . .
. . . . Z 0 T 0 T 2 T 0 T Z . . .
. . . . Z 0 T T 0 2 0 T T Z . . .
. . . . Z 0 0 0 0 0 0 0 0 Z . . .
. . . . Z 0 1 1 1 0 1 1 1 Z . . .
. . . . Z 0 0 0 0 0 0 0 0 Z . . .
. . . . Z Z Z Z g Z Z Z Z Z . . .
. . . . Z Z Z Z Z Z Z Z Z . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
`)

// ═══════════════════════════════════════════════════════════
// SCOREBOARD_TABLET_OFF (16x32)
// Same tablet with screen off - uniform dark screen
// ═══════════════════════════════════════════════════════════
const SCOREBOARD_TABLET_OFF = parseGrid(`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . Z Z Z Z Z Z Z Z Z . . .
. . . . Z Z Z Z Z Z Z Z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z z z z z z z z z Z . . .
. . . . Z Z Z Z Z Z Z Z Z Z . . .
. . . . Z Z Z Z Z Z Z Z Z . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
`)

// ═══════════════════════════════════════════════════════════
// Write both sprites
// ═══════════════════════════════════════════════════════════
const sprites = [
  { name: 'SCOREBOARD_TABLET_ON', data: SCOREBOARD_TABLET_ON },
  { name: 'SCOREBOARD_TABLET_OFF', data: SCOREBOARD_TABLET_OFF },
]

let ok = 0
let fail = 0
for (const s of sprites) {
  const outPath = path.join(BASE, s.name + '.png')
  try {
    const buf = createPng(s.data)
    fs.writeFileSync(outPath, buf)
    console.log(`OK  ${s.name} (${s.data[0].length}x${s.data.length}) -> ${outPath}`)
    ok++
  } catch (err) {
    console.error(`FAIL ${s.name}: ${err.message}`)
    fail++
  }
}

console.log(`\nDone: ${ok} OK, ${fail} failed`)
