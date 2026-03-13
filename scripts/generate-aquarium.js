#!/usr/bin/env node
// Generate a 16x32 pixel art aquarium PNG
// Usage: node scripts/generate-aquarium.js

const { PNG } = require("pngjs");
const fs = require("fs");
const path = require("path");

const WIDTH = 16;
const HEIGHT = 32;

const png = new PNG({ width: WIDTH, height: HEIGHT });

// Color palette (hex -> RGBA)
function hexToRGBA(hex, alpha = 255) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return [r, g, b, alpha];
}

// Colors
const TRANSPARENT = [0, 0, 0, 0];
const OUTLINE = hexToRGBA("#1a1a2e");          // Dark outline
const STAND_DARK = hexToRGBA("#4a3728");       // Dark wood stand
const STAND_MID = hexToRGBA("#6b4f3a");        // Mid wood stand
const STAND_LIGHT = hexToRGBA("#7d5e4a");      // Light wood stand/highlight
const STAND_SHADOW = hexToRGBA("#3a2a1c");     // Shadow under stand
const GLASS_OUTLINE = hexToRGBA("#3a6b8a");    // Glass edge (darker blue)
const GLASS_LEFT = hexToRGBA("#8ec8e8");       // Glass left highlight
const GLASS_RIGHT = hexToRGBA("#6aabbf");      // Glass right side
const WATER_TOP = hexToRGBA("#4a9ec8");        // Water surface (lighter)
const WATER_MID = hexToRGBA("#3a7ea8");        // Water middle
const WATER_DEEP = hexToRGBA("#2a6088");       // Water deep
const WATER_BOTTOM = hexToRGBA("#1e4a6a");     // Water bottom (darkest)
const SAND_LIGHT = hexToRGBA("#c8a868");       // Sandy bottom
const SAND_DARK = hexToRGBA("#a88848");        // Darker sand
const PLANT_DARK = hexToRGBA("#2a7a3a");       // Dark plant
const PLANT_MID = hexToRGBA("#3a9a4a");        // Mid green plant
const PLANT_LIGHT = hexToRGBA("#5aba5a");      // Light green plant tip
const FISH_ORANGE = hexToRGBA("#e87830");      // Orange fish body
const FISH_RED = hexToRGBA("#c85020");         // Fish darker
const FISH_EYE = hexToRGBA("#1a1a2e");         // Fish eye (same as outline)
const FISH2_BODY = hexToRGBA("#e8c030");       // Yellow fish
const FISH2_DARK = hexToRGBA("#c8a020");       // Yellow fish darker
const LIGHT_GLOW = hexToRGBA("#e8e8f0");       // Light at top
const LIGHT_FRAME = hexToRGBA("#5a5a6a");      // Light frame
const BUBBLE1 = hexToRGBA("#a0d8f0");          // Bubble
const GLASS_SHINE = hexToRGBA("#c0e8f8");      // Glass reflection/shine

// Set pixel at (x, y)
function setPixel(x, y, color) {
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return;
  const idx = (y * WIDTH + x) * 4;
  png.data[idx] = color[0];
  png.data[idx + 1] = color[1];
  png.data[idx + 2] = color[2];
  png.data[idx + 3] = color[3];
}

// Fill entire image with transparent
for (let y = 0; y < HEIGHT; y++) {
  for (let x = 0; x < WIDTH; x++) {
    setPixel(x, y, TRANSPARENT);
  }
}

// === LIGHT AT TOP (rows 4-5) ===
// Small hood light on top of tank
setPixel(5, 4, LIGHT_FRAME);
setPixel(6, 4, LIGHT_FRAME);
setPixel(7, 4, LIGHT_FRAME);
setPixel(8, 4, LIGHT_FRAME);
setPixel(9, 4, LIGHT_FRAME);
setPixel(10, 4, LIGHT_FRAME);
setPixel(5, 5, LIGHT_FRAME);
setPixel(6, 5, LIGHT_GLOW);
setPixel(7, 5, LIGHT_GLOW);
setPixel(8, 5, LIGHT_GLOW);
setPixel(9, 5, LIGHT_GLOW);
setPixel(10, 5, LIGHT_FRAME);

// === GLASS TANK (rows 6-24) ===
// Top rim of tank (row 6)
for (let x = 3; x <= 12; x++) {
  setPixel(x, 6, OUTLINE);
}

// Tank body rows 7-23
for (let y = 7; y <= 23; y++) {
  // Left glass edge
  setPixel(3, y, OUTLINE);
  setPixel(4, y, GLASS_LEFT);
  // Right glass edge
  setPixel(12, y, OUTLINE);
  setPixel(11, y, GLASS_RIGHT);

  // Interior - fill with water gradient
  let waterColor;
  if (y <= 8) {
    waterColor = WATER_TOP;
  } else if (y <= 13) {
    waterColor = WATER_MID;
  } else if (y <= 19) {
    waterColor = WATER_DEEP;
  } else {
    waterColor = WATER_BOTTOM;
  }

  for (let x = 5; x <= 10; x++) {
    setPixel(x, y, waterColor);
  }
}

// Water surface line (subtle lighter line at top of water)
setPixel(5, 7, WATER_TOP);
setPixel(6, 7, hexToRGBA("#5ab0d0"));
setPixel(7, 7, hexToRGBA("#5ab0d0"));
setPixel(8, 7, WATER_TOP);
setPixel(9, 7, hexToRGBA("#5ab0d0"));
setPixel(10, 7, WATER_TOP);

// Bottom of tank (row 24)
for (let x = 3; x <= 12; x++) {
  setPixel(x, 24, OUTLINE);
}

// === SAND/GRAVEL at bottom (rows 21-23) ===
// Layer of sand at the bottom of the tank
for (let x = 5; x <= 10; x++) {
  setPixel(x, 23, SAND_DARK);
  setPixel(x, 22, (x % 2 === 0) ? SAND_LIGHT : SAND_DARK);
}
// A few sand specks higher
setPixel(6, 21, SAND_LIGHT);
setPixel(9, 21, SAND_DARK);

// === AQUATIC PLANTS (on the sand) ===
// Left plant (taller)
setPixel(5, 22, PLANT_DARK);
setPixel(5, 21, PLANT_DARK);
setPixel(5, 20, PLANT_MID);
setPixel(5, 19, PLANT_MID);
setPixel(5, 18, PLANT_LIGHT);
setPixel(6, 20, PLANT_DARK);
setPixel(6, 19, PLANT_MID);

// Right plant (shorter)
setPixel(10, 22, PLANT_DARK);
setPixel(10, 21, PLANT_MID);
setPixel(10, 20, PLANT_MID);
setPixel(10, 19, PLANT_LIGHT);
setPixel(9, 21, PLANT_DARK);

// Small center plant
setPixel(7, 22, PLANT_DARK);
setPixel(7, 21, PLANT_MID);

// === FISH ===
// Fish 1 - orange fish (swimming right, around row 12-13)
setPixel(6, 12, FISH_RED);      // Tail
setPixel(7, 12, FISH_ORANGE);   // Body
setPixel(8, 12, FISH_ORANGE);   // Body
setPixel(9, 12, FISH_EYE);      // Eye/head
setPixel(7, 11, FISH_RED);      // Top fin
setPixel(7, 13, FISH_RED);      // Bottom fin

// Fish 2 - yellow fish (swimming left, around row 16-17)
setPixel(10, 16, FISH2_DARK);   // Tail
setPixel(9, 16, FISH2_BODY);    // Body
setPixel(8, 16, FISH2_BODY);    // Body
setPixel(7, 16, FISH_EYE);      // Eye/head
setPixel(9, 15, FISH2_DARK);    // Top fin

// === BUBBLES ===
setPixel(8, 9, BUBBLE1);
setPixel(6, 14, BUBBLE1);
setPixel(10, 10, BUBBLE1);

// === GLASS REFLECTIONS/SHINE ===
// Vertical shine line on left side of glass
setPixel(4, 8, GLASS_SHINE);
setPixel(4, 9, GLASS_SHINE);
setPixel(4, 10, GLASS_SHINE);
setPixel(4, 12, GLASS_SHINE);
setPixel(4, 13, GLASS_SHINE);

// === WOODEN STAND (rows 25-31) ===
// Stand top edge
for (let x = 2; x <= 13; x++) {
  setPixel(x, 25, OUTLINE);
}

// Stand body
for (let y = 26; y <= 30; y++) {
  setPixel(2, y, OUTLINE);
  setPixel(3, y, STAND_DARK);

  // Wood grain / front face
  for (let x = 4; x <= 11; x++) {
    if (y === 26) {
      setPixel(x, y, STAND_LIGHT); // Top highlight
    } else if (y === 27) {
      setPixel(x, y, STAND_MID);
    } else {
      setPixel(x, y, (x % 3 === 0) ? STAND_DARK : STAND_MID);
    }
  }

  setPixel(12, y, STAND_DARK);
  setPixel(13, y, OUTLINE);
}

// Stand bottom
for (let x = 2; x <= 13; x++) {
  setPixel(x, 31, OUTLINE);
}

// Small feet/shadow at very bottom
setPixel(3, 31, STAND_SHADOW);
setPixel(12, 31, STAND_SHADOW);

// Cabinet door detail - vertical line in middle
for (let y = 27; y <= 30; y++) {
  setPixel(7, y, STAND_DARK);
  setPixel(8, y, STAND_DARK);
}

// Small door knobs
setPixel(6, 28, STAND_LIGHT);
setPixel(9, 28, STAND_LIGHT);

// Output
const outPath = path.join(
  __dirname,
  "..",
  "webview-ui",
  "public",
  "assets",
  "furniture",
  "decor",
  "AQUARIUM.png"
);

const buffer = PNG.sync.write(png);
fs.writeFileSync(outPath, buffer);
console.log(`Wrote ${outPath} (${WIDTH}x${HEIGHT})`);
