/**
 * generate-floors.js
 * Generates floors.png: 112x16 (7 grayscale floor patterns, each 16x16)
 * Used by Pixel Agent for floor tile rendering with HSBC colorization.
 *
 * Pattern list:
 *   1. Plain (solid mid-gray)
 *   2. Checker tiles (light/dark squares)
 *   3. Brick / offset tiles
 *   4. Wood planks (horizontal grain)
 *   5. Diagonal parquet
 *   6. Small grid (thin mortar lines)
 *   7. Diamond / rotated tile
 */

/* eslint-disable */
const { PNG } = require('pngjs');
const fs = require('fs');
const path = require('path');

const SIZE = 16;   // tile size
const PATTERNS = 7;

const outPath = path.join(__dirname, '..', 'webview-ui', 'public', 'assets', 'floors.png');

// Helper: create a 16x16 grayscale grid (values 0-255)
function makeGrid() {
  return Array.from({ length: SIZE }, () => new Uint8Array(SIZE).fill(128));
}

// ----- Pattern definitions -----

// 1. Plain solid mid-gray
function pattern1() {
  const g = makeGrid();
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      g[y][x] = 140;
  return g;
}

// 2. Checker tiles (8x8 squares)
function pattern2() {
  const g = makeGrid();
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const tx = Math.floor(x / 8), ty = Math.floor(y / 8);
      g[y][x] = (tx + ty) % 2 === 0 ? 170 : 110;
    }
  return g;
}

// 3. Brick pattern (offset rows, horizontal bricks 8x4)
function pattern3() {
  const g = makeGrid();
  const BRICK_W = 8, BRICK_H = 4;
  for (let y = 0; y < SIZE; y++) {
    const row = Math.floor(y / BRICK_H);
    const offset = (row % 2) * (BRICK_W / 2);
    const lineH = (y % BRICK_H === 0);
    for (let x = 0; x < SIZE; x++) {
      const lineV = ((x + offset) % BRICK_W === 0);
      if (lineH) g[y][x] = 80;
      else if (lineV) g[y][x] = 80;
      else {
        // subtle gradient per brick
        const bx = (x + offset) % BRICK_W;
        g[y][x] = 150 + Math.floor((bx / BRICK_W) * 15);
      }
    }
  }
  return g;
}

// 4. Wood planks (horizontal grain, 4px tall planks)
function pattern4() {
  const g = makeGrid();
  const PLANK_H = 4;
  for (let y = 0; y < SIZE; y++) {
    const plank = Math.floor(y / PLANK_H);
    const lineH = (y % PLANK_H === 0);
    for (let x = 0; x < SIZE; x++) {
      if (lineH) {
        g[y][x] = 85;
      } else {
        // wood grain: subtle wave
        const grain = Math.floor(Math.sin((x + plank * 3) * 0.8) * 8);
        g[y][x] = 145 + grain;
      }
    }
  }
  return g;
}

// 5. Diagonal parquet (45-degree stripe)
function pattern5() {
  const g = makeGrid();
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const d = (x + y) % 8;
      if (d === 0 || d === 7) g[y][x] = 90;          // dark line
      else if (d < 4) g[y][x] = 155 + (d * 5);       // light band
      else g[y][x] = 130 + ((7 - d) * 5);             // dark band
    }
  }
  return g;
}

// 6. Small grid (4x4 tiles with thin mortar)
function pattern6() {
  const g = makeGrid();
  const CELL = 4;
  for (let y = 0; y < SIZE; y++) {
    const lineH = (y % CELL === 0);
    for (let x = 0; x < SIZE; x++) {
      const lineV = (x % CELL === 0);
      if (lineH || lineV) g[y][x] = 95;
      else g[y][x] = 165;
    }
  }
  return g;
}

// 7. Diamond / rotated tile (centered)
function pattern7() {
  const g = makeGrid();
  const cx = 8, cy = 8; // center of diamond
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      // use Manhattan distance from nearest diamond center
      const dx = Math.abs(((x + 8) % 16) - 8);
      const dy = Math.abs(((y + 8) % 16) - 8);
      const dist = dx + dy;
      if (dist === 7 || dist === 8) g[y][x] = 85;  // border
      else if (dist < 7) g[y][x] = 160;             // inside
      else g[y][x] = 120;                            // outside
    }
  }
  return g;
}

const patterns = [pattern1, pattern2, pattern3, pattern4, pattern5, pattern6, pattern7];

// Build the PNG: 112x16 RGBA (4 bytes per pixel)
const W = SIZE * PATTERNS;
const png = new PNG({ width: W, height: SIZE });
png.data = Buffer.alloc(W * SIZE * 4, 0);

for (let pi = 0; pi < PATTERNS; pi++) {
  const grid = patterns[pi]();
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const val = grid[y][x];
      const px = pi * SIZE + x;
      const idx = (y * W + px) * 4;
      png.data[idx]     = val; // R
      png.data[idx + 1] = val; // G
      png.data[idx + 2] = val; // B
      png.data[idx + 3] = 255; // A (fully opaque)
    }
  }
}

const buf = PNG.sync.write(png);
fs.writeFileSync(outPath, buf);
console.log(`Generated floors.png (${SIZE * PATTERNS}x${SIZE}) → ${outPath}`);
console.log('Patterns:');
console.log('  1: Plain solid');
console.log('  2: Checker tiles');
console.log('  3: Brick');
console.log('  4: Wood planks');
console.log('  5: Diagonal parquet');
console.log('  6: Small grid');
console.log('  7: Diamond tile');
