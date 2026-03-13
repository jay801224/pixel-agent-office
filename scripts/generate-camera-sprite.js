#!/usr/bin/env node
// Generate a WALL_CAMERA sprite (16x32, 1x2 tiles)
// A Zowietek POVZoom-style streaming camera mounted on the wall, facing south
//
// Color palette:
//   . = transparent
//   K = #391624 (darkest outline)
//   Z = #1a1a1a (camera body dark)
//   z = #333333 (camera body lighter)
//   L = #1a4466 (lens glass)
//   l = #555555 (lens ring)
//   T = #22cc44 (LED indicator)
//   t = #4488ff (lens highlight)
//   G = #a2aaaf (mount bracket)
//   S = #617275 (mount bracket dark)

const { PNG } = require('pngjs')
const fs = require('fs')
const path = require('path')

const COLORS = {
  '.': null, // transparent
  K: [0x39, 0x16, 0x24],
  Z: [0x1a, 0x1a, 0x1a],
  z: [0x33, 0x33, 0x33],
  L: [0x1a, 0x44, 0x66],
  l: [0x55, 0x55, 0x55],
  T: [0x22, 0xcc, 0x44],
  t: [0x44, 0x88, 0xff],
  G: [0xa2, 0xaa, 0xaf],
  S: [0x61, 0x72, 0x75],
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

// WALL_CAMERA (16x32)
// Top tile (rows 0-15): wall mount bracket high up
// Bottom tile (rows 16-31): camera body with circular lens
const WALL_CAMERA = parseGrid(`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . S G S . . . . . .
. . . . . . . S G S . . . . . .
. . . . . . . S G S . . . . . .
. . . . . . . S G S . . . . . .
. . . . . . . S G S . . . . . .
. . . . . . K z z z K . . . . .
. . . . . K z z z z z K . . . .
. . . . K z z z l l z z K T . .
. . . . K z z l l l l z K . . .
. . . . K z l l L t l z z K . .
. . . . K z l l L L l z z K . .
. . . . K z z l l l l z z K . .
. . . . K z z z l l z z z K . .
. . . . . K z z z z z z K . . .
. . . . . . K z z z z K . . . .
. . . . . . . K K K K . . . . .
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
`)

const BASE = path.join(__dirname, '..', 'webview-ui', 'public', 'assets', 'furniture')
const outPath = path.join(BASE, 'wall', 'WALL_CAMERA.png')

try {
  const buf = createPng(WALL_CAMERA)
  fs.writeFileSync(outPath, buf)
  console.log(`OK  WALL_CAMERA (${WALL_CAMERA[0].length}x${WALL_CAMERA.length}) -> ${outPath}`)
} catch (err) {
  console.error(`FAIL WALL_CAMERA: ${err.message}`)
  process.exit(1)
}
