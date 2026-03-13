# Pixel Agent Office

A pixel art virtual office that visualizes AI agent activity in real time. Watch animated characters work at desks, spawn sub-agents, and interact with furniture — all driven by Claude Code's JSONL transcript logs.

![Screenshot](webview-ui/public/Screenshot.jpg)

## Features

- **Real-time agent visualization** — Each Claude Code session appears as an animated pixel character
- **Sub-agent support** — When an AI spawns sub-agents (via `Agent` / `Task` tools), smaller characters appear and disappear automatically
- **Tool activity display** — Characters show which tool they're currently using (Read, Edit, Bash, Grep, etc.)
- **Furniture system** — Decorate your office with 120+ pixel art assets (desks, chairs, plants, monitors, bookshelves, and more)
- **Multi-agent mode** — Open multiple Claude Code terminals to see multiple characters working simultaneously
- **Layout editor** — Drag and drop furniture, save/load office layouts
- **Standalone Electron app** — Runs independently, no VS Code required

## Quick Start

### 1. Install dependencies

```bash
cd standalone
npm install

# Build (TypeScript -> JavaScript + Vite React build)
npm run build
```

### 2. Copy furniture assets

Copy a furniture set to the runtime location:

```bash
# Example: use the 100-item reactpa set
cp -r share/furniture/reactpa/type2/* webview-ui/public/assets/furniture/
```

### 3. Launch

**Windows (silent):**
```bash
cscript //nologo start_office.vbs
```

**Windows (with console):**
```bash
start_office.bat
```

**Direct:**
```bash
cd standalone
node node_modules/electron/cli.js .
```

### 4. Stop

```bash
stop_office.bat
# or
stop_office.vbs
```

## How It Works

Pixel Agent monitors Claude Code's JSONL transcript logs at:

```
~/.claude/projects/{project-hash}/*.jsonl
```

The **CWD** (current working directory) when launching determines which project's logs are monitored. The VBS/BAT launchers auto-detect the project root from their own location.

### Architecture

```
Electron Main Process (standalone/src/main.ts)
  |-- Watches JSONL files for agent activity
  |-- Loads furniture assets (PNG -> sprite data)
  +-- Sends updates to renderer via IPC

React Renderer (webview-ui/)
  |-- Canvas-based pixel art rendering
  |-- Character animation & pathfinding
  |-- Furniture placement & layout editor
  +-- Tool overlay labels
```

## Furniture Assets

Pre-packaged furniture sets in `share/furniture/`:

| Set | Items | Description |
|-----|-------|-------------|
| `reactpa/type2` | 100 PNGs | Full office set (chairs, desks, electronics, storage, wall art, misc) |
| `evosport/type1` | 22 PNGs | Compact set (chairs, plants, desks, bookshelves, wall items) |

### Asset categories

- **chairs/** — Rotating chairs, cushioned chairs, stools
- **desks/** — Wood tables, coffee tables, counters
- **electronics/** — Monitors, laptops, printers, servers, phones
- **decor/** — Plants, lamps, whiteboards, mats, paintings
- **storage/** — Bookshelves, cabinets, crates, fridges
- **wall/** — Charts, clocks, windows, paintings
- **misc/** — Coffee machines, vending machines, water coolers, bins

## Multi-Agent Launch

To run multiple characters (one per terminal):

```bash
launch_multi_agents.bat
```

Or open multiple Claude Code terminals manually — each session gets its own character.

## Key Modifications from Upstream

This fork includes several fixes over [pablodelucca/pixel-agents](https://github.com/pablodelucca/pixel-agents):

1. **Agent tool support** — Recognizes `Agent` tool (not just `Task`) for sub-agent characters
2. **Furniture path fallback** — Handles double-nested `furniture/furniture/` directory structures
3. **VBS launcher** — Auto-detects project root, no manual path editing needed
4. **Permission exemption** — `Agent` tool added to permission-exempt list

## Project Structure

```
pixel-agent-office/
|-- standalone/          # Electron main process
|   |-- src/main.ts      # Core: JSONL watcher, furniture loader, IPC
|   |-- src/preload.ts   # Electron preload script
|   +-- src/renderer.tsx # Electron renderer entry
|-- webview-ui/          # React frontend (Vite)
|   |-- src/office/      # Office rendering engine
|   |   |-- engine/      # Game loop, character animation, renderer
|   |   |-- layout/      # Furniture catalog, tile map, serializer
|   |   +-- sprites/     # Sprite cache and data
|   +-- public/assets/   # Runtime assets (characters, walls, furniture)
|-- src/                 # VS Code extension source (optional)
|-- share/furniture/     # Pre-packaged furniture asset sets
|-- scripts/             # Asset generation & editor tools
|-- start_office.vbs     # Silent launcher (Windows)
|-- start_office.bat     # Console launcher (Windows)
|-- stop_office.vbs      # Silent stop
+-- stop_office.bat      # Console stop
```

## License

MIT License — see [LICENSE](LICENSE)

Based on [pixel-agents](https://github.com/pablodelucca/pixel-agents) by Pablo De Lucca.
Furniture assets from [Antea Office Set](https://cainos.itch.io/pixel-art-office-interior) (open source).
