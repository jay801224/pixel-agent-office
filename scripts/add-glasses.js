/**
 * Add glasses to char_3.png (white-hair character)
 * Run: node scripts/add-glasses.js
 */

import fs from 'fs';
import path from 'path';
import { PNG } from 'pngjs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CHAR_FILE = path.join(__dirname, '..', 'webview-ui', 'public', 'assets', 'characters', 'char_3.png');
const FRAME_W = 16;
const FRAME_H = 32;
const PAD_TOP = 8;

// Glasses color — dark frame
const GR = 35, GG = 25, GB = 45, GA = 255;

function setPixel(png, x, y) {
  if (x < 0 || x >= png.width || y < 0 || y >= png.height) return;
  const idx = (y * png.width + x) * 4;
  png.data[idx] = GR;
  png.data[idx + 1] = GG;
  png.data[idx + 2] = GB;
  png.data[idx + 3] = GA;
}

function getPixel(png, x, y) {
  const idx = (y * png.width + x) * 4;
  return { r: png.data[idx], g: png.data[idx+1], b: png.data[idx+2], a: png.data[idx+3] };
}

function isSkin(p) { return p.a > 128 && p.r > 200 && p.g > 160 && p.b > 100; }
function isEyeOrDark(p) { return p.a > 128 && p.r < 100 && p.g < 100 && p.b < 100; }
function isOpaque(p) { return p.a > 128; }

/**
 * Find the "eye row" — the row with the classic two-dark-cluster pattern (##EE##EE##).
 * For front-facing: two groups of dark pixels separated by non-dark in the middle of the face.
 * scanStart/scanEnd define the Y range to search.
 */
function findEyeRow(png, bx, by, scanStart, scanEnd) {
  for (let sy = scanStart; sy <= scanEnd; sy++) {
    // Count dark pixels in the central face area (x=3..12)
    let darkPositions = [];
    let skinCount = 0;
    for (let sx = 2; sx < 14; sx++) {
      const p = getPixel(png, bx + sx, by + sy);
      if (isEyeOrDark(p)) darkPositions.push(sx);
      if (isSkin(p)) skinCount++;
    }
    // Eye row pattern: 2-4 dark pixels, and they form two separate clusters (left eye, right eye)
    // with a gap of at least 2 pixels between clusters
    if (darkPositions.length >= 2 && darkPositions.length <= 6) {
      const gap = darkPositions[darkPositions.length - 1] - darkPositions[0];
      if (gap >= 4) {  // Eyes are spread apart
        return sy;
      }
    }
  }
  return -1;
}

/**
 * Find face bounds (leftmost and rightmost opaque pixel) at a given row
 */
function faceBounds(png, bx, by, sy) {
  let left = 99, right = 0;
  for (let sx = 0; sx < FRAME_W; sx++) {
    const p = getPixel(png, bx + sx, by + sy);
    if (isOpaque(p)) {
      left = Math.min(left, sx);
      right = Math.max(right, sx);
    }
  }
  return { left, right };
}

// Restore from backup
const BACKUP = CHAR_FILE + '.bak';
if (fs.existsSync(BACKUP)) {
  fs.copyFileSync(BACKUP, CHAR_FILE);
  console.log('Restored from backup');
} else {
  fs.copyFileSync(CHAR_FILE, BACKUP);
  console.log('Saved backup');
}

const buffer = fs.readFileSync(CHAR_FILE);
const png = PNG.sync.read(buffer);
console.log(`Loaded: ${png.width}×${png.height}`);

// Frame types: 0=walk1, 1=walk2(standing), 2=walk3, 3=type1, 4=type2, 5=read1, 6=read2
// Walk frames: head at normal position, eyes around y=5-6
// Type/read frames: head tilted down, eyes around y=10-11

for (let dir = 0; dir < 3; dir++) {
  if (dir === 1) continue; // back of head — no glasses visible

  for (let frame = 0; frame < 7; frame++) {
    const bx = frame * FRAME_W;
    const by = dir * FRAME_H + PAD_TOP;
    const isWalk = frame <= 2;

    if (dir === 0) {
      // Front-facing: find eye row with two-cluster pattern
      const scanStart = isWalk ? 3 : 8;  // walk: eyes high, type/read: eyes low (head tilted)
      const scanEnd = isWalk ? 8 : 13;
      const eyeRowY = findEyeRow(png, bx, by, scanStart, scanEnd);

      if (eyeRowY < 0) {
        console.log(`dir=0 f=${frame}: NO EYE ROW FOUND (scan ${scanStart}-${scanEnd})`);
        continue;
      }

      // Get face bounds at eye row
      const { left: faceLeft, right: faceRight } = faceBounds(png, bx, by, eyeRowY);
      if (faceRight - faceLeft < 3) continue;

      const ey = by + eyeRowY;
      // Place glasses: left lens, bridge, right lens
      const ll = faceLeft + 1;
      const rl = faceRight - 1;
      const bridge = Math.floor((ll + rl) / 2);
      setPixel(png, bx + ll, ey);
      setPixel(png, bx + rl, ey);
      setPixel(png, bx + bridge, ey);
      console.log(`dir=0 f=${frame}: y=${eyeRowY} L=${ll} B=${bridge} R=${rl}`);

    } else {
      // Side-facing (dir=2): find the row with dark pixels at the far right of the face
      // Side eyes are typically at x=13-14 area
      const scanStart = isWalk ? 3 : 3;  // side frames don't tilt as much
      const scanEnd = isWalk ? 7 : 7;
      let eyeRowY = -1;
      let eyeX = 0;

      for (let sy = scanStart; sy <= scanEnd; sy++) {
        // Look for dark pixels (eyes) on the right side of the face
        for (let sx = FRAME_W - 1; sx >= FRAME_W - 5; sx--) {
          const p = getPixel(png, bx + sx, by + sy);
          if (isEyeOrDark(p)) {
            // Check there's skin to the left (it's a face, not just hair)
            let hasSkinLeft = false;
            for (let check = sx - 3; check < sx; check++) {
              if (check >= 0 && isSkin(getPixel(png, bx + check, by + sy))) hasSkinLeft = true;
            }
            if (hasSkinLeft && eyeRowY < 0) {
              eyeRowY = sy;
              eyeX = sx;
            }
          }
        }
      }

      if (eyeRowY < 0) {
        console.log(`dir=2 f=${frame}: NO EYE ROW FOUND`);
        continue;
      }

      const ey = by + eyeRowY;
      // Side glasses: 2 pixels at the eye position
      setPixel(png, bx + eyeX, ey);
      setPixel(png, bx + eyeX - 1, ey);
      console.log(`dir=2 f=${frame}: y=${eyeRowY} x=${eyeX-1}-${eyeX}`);
    }
  }
}

const outBuffer = PNG.sync.write(png);
fs.writeFileSync(CHAR_FILE, outBuffer);
console.log('\nDone!');
