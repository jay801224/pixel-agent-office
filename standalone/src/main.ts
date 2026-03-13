/**
 * Electron main process for Pixel Agents standalone viewer.
 *
 * Replaces the VS Code extension host:
 * - Loads PNG assets (characters, floors, walls, furniture)
 * - Watches JSONL transcript files for agent activity
 * - Sends messages to the renderer via IPC (same protocol as VS Code webview)
 * - Reads/writes layout from ~/.pixel-agents/layout.json
 */

import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { PNG } from 'pngjs';

// ── Constants (mirrored from src/constants.ts) ──────────────

const PNG_ALPHA_THRESHOLD = 128;
const WALL_PIECE_WIDTH = 16;
const WALL_PIECE_HEIGHT = 32;
const WALL_GRID_COLS = 4;
const WALL_BITMASK_COUNT = 16;
const FLOOR_PATTERN_COUNT = 7;
const FLOOR_TILE_SIZE = 16;
const CHARACTER_DIRECTIONS = ['down', 'up', 'right'] as const;
const CHAR_FRAME_W = 16;
const CHAR_FRAME_H = 32;
const CHAR_FRAMES_PER_ROW = 7;
const CHAR_COUNT = 6;

const LAYOUT_FILE_DIR = '.pixel-agents';
const LAYOUT_FILE_NAME = 'layout.json';
const LAYOUT_FILE_POLL_INTERVAL_MS = 2000;
const FILE_WATCHER_POLL_INTERVAL_MS = 2000;
const PROJECT_SCAN_INTERVAL_MS = 1000;
const TOOL_DONE_DELAY_MS = 300;
const PERMISSION_TIMER_DELAY_MS = 7000;
const TEXT_IDLE_DELAY_MS = 5000;
const BASH_COMMAND_DISPLAY_MAX_LENGTH = 30;
const TASK_DESCRIPTION_DISPLAY_MAX_LENGTH = 40;
const AGENT_TEXT_DISPLAY_MAX_LENGTH = 60;
const ACTIVE_SESSION_MAX_AGE_MS = 5 * 60_000; // Only adopt JSONL files modified within last 5 min
const STALE_SESSION_CHECK_MS = 30_000; // Check for stale sessions every 30s
const STALE_SESSION_TIMEOUT_MS = 10 * 60_000; // Mark session stale after 10 min of no writes
const SUBDIR_SCAN_INTERVAL_MS = 10_000; // Check for new subdirectories every 10s

// ── Types ───────────────────────────────────────────────────

interface AgentState {
  id: number;
  projectDir: string;
  jsonlFile: string;
  fileOffset: number;
  lineBuffer: string;
  activeToolIds: Set<string>;
  activeToolStatuses: Map<string, string>;
  activeToolNames: Map<string, string>;
  activeSubagentToolIds: Map<string, Set<string>>;
  activeSubagentToolNames: Map<string, Map<string, string>>;
  isWaiting: boolean;
  permissionSent: boolean;
  hadToolsInTurn: boolean;
}

interface FurnitureAsset {
  id: string;
  name: string;
  label: string;
  category: string;
  file: string;
  width: number;
  height: number;
  footprintW: number;
  footprintH: number;
  isDesk: boolean;
  canPlaceOnWalls: boolean;
  partOfGroup?: boolean;
  groupId?: string;
  canPlaceOnSurfaces?: boolean;
  backgroundTiles?: number;
  orientation?: string;
  state?: string;
}

// ── Global state ────────────────────────────────────────────

let mainWindow: BrowserWindow | null = null;
const agents = new Map<number, AgentState>();
let nextAgentId = 1;
const fileWatchers = new Map<number, fs.FSWatcher>();
const pollingTimers = new Map<number, ReturnType<typeof setInterval>>();
const waitingTimers = new Map<number, ReturnType<typeof setTimeout>>();
const permissionTimers = new Map<number, ReturnType<typeof setTimeout>>();
const knownJsonlFiles = new Set<string>();
let projectScanTimer: ReturnType<typeof setInterval> | null = null;
let layoutLastMtime = 0;
let layoutWatchSkip = false;
let layoutFsWatcher: fs.FSWatcher | null = null;
let layoutPollTimer: ReturnType<typeof setInterval> | null = null;
let staleCheckTimer: ReturnType<typeof setInterval> | null = null;
interface MonitoredProject { cwd: string; projectDir: string; }
const monitoredProjects = new Map<string, MonitoredProject>(); // keyed by projectDir
let parentDir: string | null = null;
let subdirScanTimer: ReturnType<typeof setInterval> | null = null;

const PERMISSION_EXEMPT_TOOLS = new Set(['Task', 'Agent', 'AskUserQuestion']);

// ── Helpers ─────────────────────────────────────────────────

function send(type: string, data: Record<string, unknown> = {}): void {
  // Log agent-related messages (skip high-frequency asset/layout messages)
  if (type.startsWith('agent') || type.startsWith('subagent')) {
    console.log(`[Standalone] → webview: ${type}`, JSON.stringify(data).slice(0, 200));
  }
  mainWindow?.webContents.send('message', { type, ...data });
}

function getAssetsRoot(): string {
  // In packaged app: resources/assets; in dev: ../webview-ui/public
  const devAssets = path.join(__dirname, '..', '..', 'webview-ui', 'public');
  if (fs.existsSync(path.join(devAssets, 'assets'))) return devAssets;
  // Fallback: check dist/assets (built extension layout)
  const distAssets = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(path.join(distAssets, 'assets'))) return distAssets;
  return devAssets;
}

function pngToSpriteData(pngBuffer: Buffer, width: number, height: number): string[][] {
  try {
    const png = PNG.sync.read(pngBuffer);
    const sprite: string[][] = [];
    for (let y = 0; y < height; y++) {
      const row: string[] = [];
      for (let x = 0; x < width; x++) {
        const idx = (y * png.width + x) * 4;
        const r = png.data[idx];
        const g = png.data[idx + 1];
        const b = png.data[idx + 2];
        const a = png.data[idx + 3];
        if (a < PNG_ALPHA_THRESHOLD) {
          row.push('');
        } else {
          row.push(`#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase());
        }
      }
      sprite.push(row);
    }
    return sprite;
  } catch {
    const sprite: string[][] = [];
    for (let y = 0; y < height; y++) sprite.push(new Array(width).fill(''));
    return sprite;
  }
}

// ── Layout persistence ──────────────────────────────────────

function getLayoutFilePath(): string {
  return path.join(os.homedir(), LAYOUT_FILE_DIR, LAYOUT_FILE_NAME);
}

function readLayoutFromFile(): Record<string, unknown> | null {
  const filePath = getLayoutFilePath();
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function writeLayoutToFile(layout: Record<string, unknown>): void {
  const filePath = getLayoutFilePath();
  const dir = path.dirname(filePath);
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const json = JSON.stringify(layout, null, 2);
    const tmpPath = filePath + '.tmp';
    fs.writeFileSync(tmpPath, json, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    console.error('[Standalone] Failed to write layout:', err);
  }
}

function watchLayoutFile(): void {
  const filePath = getLayoutFilePath();

  try {
    if (fs.existsSync(filePath)) {
      layoutLastMtime = fs.statSync(filePath).mtimeMs;
    }
  } catch { /* ignore */ }

  function checkForChange(): void {
    try {
      if (!fs.existsSync(filePath)) return;
      const stat = fs.statSync(filePath);
      if (stat.mtimeMs <= layoutLastMtime) return;
      layoutLastMtime = stat.mtimeMs;
      if (layoutWatchSkip) { layoutWatchSkip = false; return; }
      const raw = fs.readFileSync(filePath, 'utf-8');
      const layout = JSON.parse(raw) as Record<string, unknown>;
      send('layoutLoaded', { layout });
    } catch { /* ignore */ }
  }

  try {
    if (fs.existsSync(filePath)) {
      layoutFsWatcher = fs.watch(filePath, () => checkForChange());
      layoutFsWatcher.on('error', () => { layoutFsWatcher?.close(); layoutFsWatcher = null; });
    }
  } catch { /* ignore */ }

  layoutPollTimer = setInterval(() => {
    if (!layoutFsWatcher) {
      try {
        if (fs.existsSync(filePath)) {
          layoutFsWatcher = fs.watch(filePath, () => checkForChange());
          layoutFsWatcher.on('error', () => { layoutFsWatcher?.close(); layoutFsWatcher = null; });
        }
      } catch { /* ignore */ }
    }
    checkForChange();
  }, LAYOUT_FILE_POLL_INTERVAL_MS);
}

// ── Asset loading ───────────────────────────────────────────

function loadCharacterSprites(assetsRoot: string): void {
  try {
    const charDir = path.join(assetsRoot, 'assets', 'characters');
    const characters: Array<{ down: string[][][]; up: string[][][]; right: string[][][] }> = [];
    for (let ci = 0; ci < CHAR_COUNT; ci++) {
      const filePath = path.join(charDir, `char_${ci}.png`);
      if (!fs.existsSync(filePath)) return;
      const pngBuffer = fs.readFileSync(filePath);
      const png = PNG.sync.read(pngBuffer);
      const charData: { down: string[][][]; up: string[][][]; right: string[][][] } = { down: [], up: [], right: [] };
      for (let dirIdx = 0; dirIdx < CHARACTER_DIRECTIONS.length; dirIdx++) {
        const dir = CHARACTER_DIRECTIONS[dirIdx];
        const rowOffsetY = dirIdx * CHAR_FRAME_H;
        const frames: string[][][] = [];
        for (let f = 0; f < CHAR_FRAMES_PER_ROW; f++) {
          const sprite: string[][] = [];
          const frameOffsetX = f * CHAR_FRAME_W;
          for (let y = 0; y < CHAR_FRAME_H; y++) {
            const row: string[] = [];
            for (let x = 0; x < CHAR_FRAME_W; x++) {
              const idx = ((rowOffsetY + y) * png.width + (frameOffsetX + x)) * 4;
              const r = png.data[idx];
              const g = png.data[idx + 1];
              const b = png.data[idx + 2];
              const a = png.data[idx + 3];
              if (a < PNG_ALPHA_THRESHOLD) row.push('');
              else row.push(`#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase());
            }
            sprite.push(row);
          }
          frames.push(sprite);
        }
        charData[dir] = frames;
      }
      characters.push(charData);
    }
    send('characterSpritesLoaded', { characters });
  } catch (err) { console.error('[Standalone] Character sprites error:', err); }
}

function loadFloorTiles(assetsRoot: string): void {
  try {
    const floorPath = path.join(assetsRoot, 'assets', 'floors.png');
    if (!fs.existsSync(floorPath)) return;
    const pngBuffer = fs.readFileSync(floorPath);
    const png = PNG.sync.read(pngBuffer);
    const sprites: string[][][] = [];
    for (let t = 0; t < FLOOR_PATTERN_COUNT; t++) {
      const sprite: string[][] = [];
      for (let y = 0; y < FLOOR_TILE_SIZE; y++) {
        const row: string[] = [];
        for (let x = 0; x < FLOOR_TILE_SIZE; x++) {
          const px = t * FLOOR_TILE_SIZE + x;
          const idx = (y * png.width + px) * 4;
          const r = png.data[idx]; const g = png.data[idx + 1]; const b = png.data[idx + 2]; const a = png.data[idx + 3];
          if (a < PNG_ALPHA_THRESHOLD) row.push('');
          else row.push(`#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase());
        }
        sprite.push(row);
      }
      sprites.push(sprite);
    }
    send('floorTilesLoaded', { sprites });
  } catch (err) { console.error('[Standalone] Floor tiles error:', err); }
}

function loadWallTiles(assetsRoot: string): void {
  try {
    const wallPath = path.join(assetsRoot, 'assets', 'walls.png');
    if (!fs.existsSync(wallPath)) return;
    const pngBuffer = fs.readFileSync(wallPath);
    const png = PNG.sync.read(pngBuffer);
    const sprites: string[][][] = [];
    for (let mask = 0; mask < WALL_BITMASK_COUNT; mask++) {
      const ox = (mask % WALL_GRID_COLS) * WALL_PIECE_WIDTH;
      const oy = Math.floor(mask / WALL_GRID_COLS) * WALL_PIECE_HEIGHT;
      const sprite: string[][] = [];
      for (let r = 0; r < WALL_PIECE_HEIGHT; r++) {
        const row: string[] = [];
        for (let c = 0; c < WALL_PIECE_WIDTH; c++) {
          const idx = ((oy + r) * png.width + (ox + c)) * 4;
          const rv = png.data[idx]; const gv = png.data[idx + 1]; const bv = png.data[idx + 2]; const av = png.data[idx + 3];
          if (av < PNG_ALPHA_THRESHOLD) row.push('');
          else row.push(`#${rv.toString(16).padStart(2, '0')}${gv.toString(16).padStart(2, '0')}${bv.toString(16).padStart(2, '0')}`.toUpperCase());
        }
        sprite.push(row);
      }
      sprites.push(sprite);
    }
    send('wallTilesLoaded', { sprites });
  } catch (err) { console.error('[Standalone] Wall tiles error:', err); }
}

function loadFurnitureAssets(assetsRoot: string): void {
  try {
    const catalogPath = path.join(assetsRoot, 'assets', 'furniture', 'furniture-catalog.json');
    if (!fs.existsSync(catalogPath)) return;
    const catalogData = JSON.parse(fs.readFileSync(catalogPath, 'utf-8'));
    const catalog: FurnitureAsset[] = catalogData.assets || [];
    const sprites: Record<string, string[][]> = {};
    for (const asset of catalog) {
      let filePath = asset.file;
      if (!filePath.startsWith('assets/')) filePath = `assets/${filePath}`;
      let assetPath = path.join(assetsRoot, filePath);
      // Fallback: try double-nested furniture/furniture/ path
      if (!fs.existsSync(assetPath) && filePath.includes('furniture/')) {
        assetPath = path.join(assetsRoot, filePath.replace('furniture/', 'furniture/furniture/'));
      }
      if (!fs.existsSync(assetPath)) continue;
      sprites[asset.id] = pngToSpriteData(fs.readFileSync(assetPath), asset.width, asset.height);
    }
    send('furnitureAssetsLoaded', { catalog, sprites });
  } catch (err) { console.error('[Standalone] Furniture assets error:', err); }
}

function loadDefaultLayout(assetsRoot: string): Record<string, unknown> | null {
  try {
    const layoutPath = path.join(assetsRoot, 'assets', 'default-layout.json');
    if (!fs.existsSync(layoutPath)) return null;
    return JSON.parse(fs.readFileSync(layoutPath, 'utf-8')) as Record<string, unknown>;
  } catch { return null; }
}

// ── Transcript parsing (mirrors src/transcriptParser.ts) ────

function formatToolStatus(toolName: string, input: Record<string, unknown>): string {
  const base = (p: unknown) => typeof p === 'string' ? path.basename(p) : '';
  switch (toolName) {
    case 'Read': return `Reading ${base(input.file_path)}`;
    case 'Edit': return `Editing ${base(input.file_path)}`;
    case 'Write': return `Writing ${base(input.file_path)}`;
    case 'Bash': {
      const cmd = (input.command as string) || '';
      return `$ ${cmd.length > BASH_COMMAND_DISPLAY_MAX_LENGTH ? cmd.slice(0, BASH_COMMAND_DISPLAY_MAX_LENGTH) + '\u2026' : cmd}`;
    }
    case 'Glob': return 'Searching files';
    case 'Grep': return 'Searching code';
    case 'WebFetch': return 'Fetching web content';
    case 'WebSearch': return 'Searching the web';
    case 'Task':
    case 'Agent': {
      const desc = typeof input.description === 'string' ? input.description : typeof input.prompt === 'string' ? input.prompt.slice(0, TASK_DESCRIPTION_DISPLAY_MAX_LENGTH) : '';
      return desc ? `Subtask: ${desc.length > TASK_DESCRIPTION_DISPLAY_MAX_LENGTH ? desc.slice(0, TASK_DESCRIPTION_DISPLAY_MAX_LENGTH) + '\u2026' : desc}` : 'Running subtask';
    }
    case 'AskUserQuestion': return 'Waiting for your answer';
    case 'EnterPlanMode': return 'Planning';
    case 'NotebookEdit': return 'Editing notebook';
    default: return `Using ${toolName}`;
  }
}

function cancelWaitingTimer(agentId: number): void {
  const timer = waitingTimers.get(agentId);
  if (timer) { clearTimeout(timer); waitingTimers.delete(agentId); }
}

function cancelPermissionTimer(agentId: number): void {
  const timer = permissionTimers.get(agentId);
  if (timer) { clearTimeout(timer); permissionTimers.delete(agentId); }
}

function clearAgentActivity(agent: AgentState): void {
  agent.activeToolIds.clear();
  agent.activeToolStatuses.clear();
  agent.activeToolNames.clear();
  agent.activeSubagentToolIds.clear();
  agent.activeSubagentToolNames.clear();
  agent.isWaiting = false;
  agent.permissionSent = false;
  cancelPermissionTimer(agent.id);
  send('agentToolsClear', { id: agent.id });
  send('agentStatus', { id: agent.id, status: 'active' });
}

function startWaitingTimer(agentId: number, delayMs: number): void {
  cancelWaitingTimer(agentId);
  const timer = setTimeout(() => {
    waitingTimers.delete(agentId);
    const agent = agents.get(agentId);
    if (agent) agent.isWaiting = true;
    send('agentStatus', { id: agentId, status: 'waiting' });
  }, delayMs);
  waitingTimers.set(agentId, timer);
}

function startPermissionTimer(agentId: number): void {
  cancelPermissionTimer(agentId);
  const timer = setTimeout(() => {
    permissionTimers.delete(agentId);
    const agent = agents.get(agentId);
    if (!agent) return;
    let hasNonExempt = false;
    for (const toolId of agent.activeToolIds) {
      const toolName = agent.activeToolNames.get(toolId);
      if (!PERMISSION_EXEMPT_TOOLS.has(toolName || '')) { hasNonExempt = true; break; }
    }
    const stuckSubagentParentToolIds: string[] = [];
    for (const [parentToolId, subToolNames] of agent.activeSubagentToolNames) {
      for (const [, toolName] of subToolNames) {
        if (!PERMISSION_EXEMPT_TOOLS.has(toolName)) { stuckSubagentParentToolIds.push(parentToolId); hasNonExempt = true; break; }
      }
    }
    if (hasNonExempt) {
      agent.permissionSent = true;
      send('agentToolPermission', { id: agentId });
      for (const parentToolId of stuckSubagentParentToolIds) {
        send('subagentToolPermission', { id: agentId, parentToolId });
      }
    }
  }, PERMISSION_TIMER_DELAY_MS);
  permissionTimers.set(agentId, timer);
}

function processProgressRecord(agentId: number, record: Record<string, unknown>): void {
  const agent = agents.get(agentId);
  if (!agent) return;
  const parentToolId = record.parentToolUseID as string | undefined;
  if (!parentToolId) return;
  const data = record.data as Record<string, unknown> | undefined;
  if (!data) return;

  const dataType = data.type as string | undefined;
  if (dataType === 'bash_progress' || dataType === 'mcp_progress') {
    if (agent.activeToolIds.has(parentToolId)) startPermissionTimer(agentId);
    return;
  }
  const parentToolName = agent.activeToolNames.get(parentToolId) || '';
  if (parentToolName !== 'Task' && parentToolName !== 'Agent') return;

  const msg = data.message as Record<string, unknown> | undefined;
  if (!msg) return;
  const msgType = msg.type as string;
  const innerMsg = msg.message as Record<string, unknown> | undefined;
  const content = innerMsg?.content;
  if (!Array.isArray(content)) return;

  if (msgType === 'assistant') {
    let hasNonExemptSubTool = false;
    for (const block of content) {
      if (block.type === 'tool_use' && block.id) {
        const toolName = block.name || '';
        const status = formatToolStatus(toolName, block.input || {});
        let subTools = agent.activeSubagentToolIds.get(parentToolId);
        if (!subTools) { subTools = new Set(); agent.activeSubagentToolIds.set(parentToolId, subTools); }
        subTools.add(block.id);
        let subNames = agent.activeSubagentToolNames.get(parentToolId);
        if (!subNames) { subNames = new Map(); agent.activeSubagentToolNames.set(parentToolId, subNames); }
        subNames.set(block.id, toolName);
        if (!PERMISSION_EXEMPT_TOOLS.has(toolName)) hasNonExemptSubTool = true;
        send('subagentToolStart', { id: agentId, parentToolId, toolId: block.id, status });
      }
    }
    if (hasNonExemptSubTool) startPermissionTimer(agentId);
  } else if (msgType === 'user') {
    for (const block of content) {
      if (block.type === 'tool_result' && block.tool_use_id) {
        const subTools = agent.activeSubagentToolIds.get(parentToolId);
        if (subTools) subTools.delete(block.tool_use_id);
        const subNames = agent.activeSubagentToolNames.get(parentToolId);
        if (subNames) subNames.delete(block.tool_use_id);
        const toolId = block.tool_use_id;
        setTimeout(() => send('subagentToolDone', { id: agentId, parentToolId, toolId }), TOOL_DONE_DELAY_MS);
      }
    }
    let stillHasNonExempt = false;
    for (const [, subNames] of agent.activeSubagentToolNames) {
      for (const [, toolName] of subNames) {
        if (!PERMISSION_EXEMPT_TOOLS.has(toolName)) { stillHasNonExempt = true; break; }
      }
      if (stillHasNonExempt) break;
    }
    if (stillHasNonExempt) startPermissionTimer(agentId);
  }
}

function processTranscriptLine(agentId: number, line: string): void {
  const agent = agents.get(agentId);
  if (!agent) return;
  try {
    const record = JSON.parse(line);
    console.log(`[Standalone] Agent ${agentId}: record type="${record.type}"${record.subtype ? ` subtype="${record.subtype}"` : ''}`);
    if (record.type === 'assistant' && Array.isArray(record.message?.content)) {
      const blocks = record.message.content as Array<{ type: string; id?: string; name?: string; input?: Record<string, unknown>; text?: string }>;

      // Extract text content and send to webview
      const textParts: string[] = [];
      for (const block of blocks) {
        if (block.type === 'text' && block.text) textParts.push(block.text);
      }
      if (textParts.length > 0) {
        const fullText = textParts.join(' ').replace(/\s+/g, ' ').trim();
        if (fullText) {
          const truncated = fullText.length > AGENT_TEXT_DISPLAY_MAX_LENGTH
            ? fullText.slice(0, AGENT_TEXT_DISPLAY_MAX_LENGTH) + '\u2026'
            : fullText;
          send('agentText', { id: agentId, text: truncated });
        }
      }

      const hasToolUse = blocks.some((b: { type: string }) => b.type === 'tool_use');
      if (hasToolUse) {
        cancelWaitingTimer(agentId);
        agent.isWaiting = false;
        agent.hadToolsInTurn = true;
        send('agentStatus', { id: agentId, status: 'active' });
        let hasNonExemptTool = false;
        for (const block of blocks) {
          if (block.type === 'tool_use' && block.id) {
            const toolName = block.name || '';
            const status = formatToolStatus(toolName, block.input || {});
            agent.activeToolIds.add(block.id);
            agent.activeToolStatuses.set(block.id, status);
            agent.activeToolNames.set(block.id, toolName);
            if (!PERMISSION_EXEMPT_TOOLS.has(toolName)) hasNonExemptTool = true;
            console.log(`[Standalone] Agent ${agentId}: tool_use ${toolName} → "${status}" (isSubtask: ${status.startsWith('Subtask:')})`);
            send('agentToolStart', { id: agentId, toolId: block.id, status });
          }
        }
        if (hasNonExemptTool) startPermissionTimer(agentId);
      } else if (blocks.some((b: { type: string }) => b.type === 'text') && !agent.hadToolsInTurn) {
        console.log(`[Standalone] Agent ${agentId}: text-only turn, starting idle timer`);
        startWaitingTimer(agentId, TEXT_IDLE_DELAY_MS);
      }
    } else if (record.type === 'progress') {
      processProgressRecord(agentId, record);
    } else if (record.type === 'user') {
      const content = record.message?.content;
      if (Array.isArray(content)) {
        const hasToolResult = content.some((b: { type: string }) => b.type === 'tool_result');
        if (hasToolResult) {
          for (const block of content) {
            if (block.type === 'tool_result' && block.tool_use_id) {
              const completedToolId = block.tool_use_id;
              const completedToolName = agent.activeToolNames.get(completedToolId) || 'unknown';
              console.log(`[Standalone] Agent ${agentId}: tool_result for ${completedToolName} (${completedToolId})`);
              if (completedToolName === 'Task' || completedToolName === 'Agent') {
                agent.activeSubagentToolIds.delete(completedToolId);
                agent.activeSubagentToolNames.delete(completedToolId);
                send('subagentClear', { id: agentId, parentToolId: completedToolId });
              }
              agent.activeToolIds.delete(completedToolId);
              agent.activeToolStatuses.delete(completedToolId);
              agent.activeToolNames.delete(completedToolId);
              const toolId = completedToolId;
              setTimeout(() => send('agentToolDone', { id: agentId, toolId }), TOOL_DONE_DELAY_MS);
            }
          }
          if (agent.activeToolIds.size === 0) agent.hadToolsInTurn = false;
        } else {
          cancelWaitingTimer(agentId);
          clearAgentActivity(agent);
          agent.hadToolsInTurn = false;
        }
      } else if (typeof content === 'string' && content.trim()) {
        cancelWaitingTimer(agentId);
        clearAgentActivity(agent);
        agent.hadToolsInTurn = false;
      }
    } else if (record.type === 'system' && record.subtype === 'turn_duration') {
      console.log(`[Standalone] Agent ${agentId}: turn complete → waiting`);
      cancelWaitingTimer(agentId);
      cancelPermissionTimer(agentId);
      if (agent.activeToolIds.size > 0) {
        agent.activeToolIds.clear();
        agent.activeToolStatuses.clear();
        agent.activeToolNames.clear();
        agent.activeSubagentToolIds.clear();
        agent.activeSubagentToolNames.clear();
        send('agentToolsClear', { id: agentId });
      }
      agent.isWaiting = true;
      agent.permissionSent = false;
      agent.hadToolsInTurn = false;
      send('agentStatus', { id: agentId, status: 'waiting' });
    }
  } catch { /* ignore malformed lines */ }
}

// ── File watching ───────────────────────────────────────────

function readNewLines(agentId: number): void {
  const agent = agents.get(agentId);
  if (!agent) return;
  try {
    const stat = fs.statSync(agent.jsonlFile);
    if (stat.size <= agent.fileOffset) return;
    const newBytes = stat.size - agent.fileOffset;
    console.log(`[Standalone] Agent ${agentId}: ${newBytes} new bytes in ${path.basename(agent.jsonlFile)}`);
    const buf = Buffer.alloc(newBytes);
    const fd = fs.openSync(agent.jsonlFile, 'r');
    fs.readSync(fd, buf, 0, buf.length, agent.fileOffset);
    fs.closeSync(fd);
    agent.fileOffset = stat.size;
    const text = agent.lineBuffer + buf.toString('utf-8');
    const lines = text.split('\n');
    agent.lineBuffer = lines.pop() || '';
    const nonEmptyLines = lines.filter(l => l.trim());
    if (nonEmptyLines.length > 0) {
      console.log(`[Standalone] Agent ${agentId}: processing ${nonEmptyLines.length} JSONL line(s)`);
      cancelWaitingTimer(agentId);
      cancelPermissionTimer(agentId);
      if (agent.permissionSent) {
        agent.permissionSent = false;
        send('agentToolPermissionClear', { id: agentId });
      }
    }
    for (const line of lines) {
      if (!line.trim()) continue;
      processTranscriptLine(agentId, line);
    }
  } catch (err) {
    console.error(`[Standalone] Agent ${agentId}: readNewLines error:`, err);
  }
}

function startFileWatching(agentId: number, filePath: string): void {
  console.log(`[Standalone] Agent ${agentId}: watching ${path.basename(filePath)}`);
  try {
    const watcher = fs.watch(filePath, () => readNewLines(agentId));
    fileWatchers.set(agentId, watcher);
  } catch (err) {
    console.error(`[Standalone] Agent ${agentId}: fs.watch failed:`, err);
  }
  const interval = setInterval(() => {
    if (!agents.has(agentId)) { clearInterval(interval); return; }
    readNewLines(agentId);
  }, FILE_WATCHER_POLL_INTERVAL_MS);
  pollingTimers.set(agentId, interval);
}

function removeAgent(agentId: number): void {
  fileWatchers.get(agentId)?.close();
  fileWatchers.delete(agentId);
  const pt = pollingTimers.get(agentId);
  if (pt) clearInterval(pt);
  pollingTimers.delete(agentId);
  cancelWaitingTimer(agentId);
  cancelPermissionTimer(agentId);
  agents.delete(agentId);
}

// ── Project scanning (auto-detect JSONL files) ──────────────

function getProjectDirPath(cwd: string): string {
  const dirName = cwd.replace(/[:\\/]/g, '-');
  return path.join(os.homedir(), '.claude', 'projects', dirName);
}

function isFileActive(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    return (Date.now() - stat.mtimeMs) < ACTIVE_SESSION_MAX_AGE_MS;
  } catch { return false; }
}

function scanForNewJsonlFiles(projectDir: string): void {
  let files: string[];
  try {
    files = fs.readdirSync(projectDir)
      .filter(f => f.endsWith('.jsonl'))
      .map(f => path.join(projectDir, f));
  } catch { return; }

  for (const file of files) {
    if (!knownJsonlFiles.has(file)) {
      const active = isFileActive(file);
      if (active) {
        console.log(`[Standalone] New JSONL detected: ${path.basename(file)} (active)`);
        knownJsonlFiles.add(file);
        adoptFile(file, projectDir);
      }
    }
  }
}

// ── Role detection from JSONL content ────────────────────────
// Read first user message(s) to determine agent role
interface AgentRole { nameLabel: string; palette: number; }

// Role detection requires short, directive-style first message (< 80 chars)
// to avoid false positives from long conversations that mention keywords in passing
const ROLE_RULES: Array<{ patterns: RegExp[]; maxLen: number; role: AgentRole }> = [
  // 主管 — 黑西裝固定外觀
  { patterns: [/啟用監控/, /開始監控/, /當監控/, /monitor.?mode/i], maxLen: 80, role: { nameLabel: '主管', palette: 2 } },
  // 驗票員 — 白髮固定外觀
  { patterns: [/啟用驗票/, /開始驗票/, /驗票模式/, /verify.?ticket/i], maxLen: 80, role: { nameLabel: '驗票員', palette: 3 } },
  // 測試員 — 跑報告（HTML crawler / network crawler / run_all_currencies 等）
  { patterns: [/跑.*報告/, /跑.*crawler/, /run.*report/i, /run.*currencies/i, /啟用測試員/, /跑.*掃描/], maxLen: 80, role: { nameLabel: '測試員', palette: -1 } },
  // TC Writer — 寫 TC / 產 TC
  { patterns: [/寫\s*TC/, /產\s*TC/, /新增\s*TC/, /TC\s*writer/i, /啟用.*TC/], maxLen: 80, role: { nameLabel: 'TC Writer', palette: -1 } },
  // Auto Tester — 跑 Playwright TC
  { patterns: [/跑.*tc/, /run.*tc/i, /playwright.*tc/i, /啟用.*auto\s*test/i, /跑.*playwright/i], maxLen: 80, role: { nameLabel: 'Auto Tester', palette: -1 } },
];

function detectRoleFromJsonl(jsonlFile: string): AgentRole | null {
  try {
    const fd = fs.openSync(jsonlFile, 'r');
    // Read first 8KB — enough for the first few messages
    const buf = Buffer.alloc(8192);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    if (bytesRead === 0) return null;

    const text = buf.toString('utf-8', 0, bytesRead);
    const lines = text.split('\n').filter(l => l.trim());

    for (const line of lines) {
      try {
        const obj = JSON.parse(line);
        if (obj.type !== 'user') continue;
        const msg = obj.message;
        if (!msg) continue;
        const content = msg.content;
        let userText = '';
        if (typeof content === 'string') {
          userText = content;
        } else if (Array.isArray(content)) {
          for (const item of content) {
            if (item && item.type === 'text') userText += item.text + ' ';
          }
        }
        if (!userText) continue;
        const trimmed = userText.trim();
        for (const entry of ROLE_RULES) {
          if (trimmed.length > entry.maxLen) continue;  // skip long messages (not a directive)
          if (entry.patterns.some(re => re.test(trimmed))) {
            console.log(`[Standalone] Detected role "${entry.role.nameLabel}" from: "${trimmed.slice(0, 80)}"`);
            return entry.role;
          }
        }
        // Only check first user message
        break;
      } catch { /* skip unparseable lines */ }
    }
  } catch { /* file read error */ }
  return null;
}

function adoptFile(jsonlFile: string, projectDir: string): void {
  const id = nextAgentId++;

  // Skip to end of file — only track new activity going forward
  let fileOffset = 0;
  try {
    const stat = fs.statSync(jsonlFile);
    fileOffset = stat.size;
  } catch { /* file may not exist yet */ }

  const agent: AgentState = {
    id,
    projectDir,
    jsonlFile,
    fileOffset,
    lineBuffer: '',
    activeToolIds: new Set(),
    activeToolStatuses: new Map(),
    activeToolNames: new Map(),
    activeSubagentToolIds: new Map(),
    activeSubagentToolNames: new Map(),
    isWaiting: false,
    permissionSent: false,
    hadToolsInTurn: false,
  };
  agents.set(id, agent);
  const project = monitoredProjects.get(projectDir);
  const repoName = project ? path.basename(project.cwd) : null;
  const detectedRole = detectRoleFromJsonl(jsonlFile);
  console.log(`[Standalone] Agent ${id}: adopted ${path.basename(jsonlFile)} (offset=${fileOffset}, repo=${repoName}, role=${detectedRole?.nameLabel ?? 'default'})`);
  const palette = detectedRole && detectedRole.palette >= 0 ? detectedRole.palette : undefined;
  const nameLabel = detectedRole?.nameLabel;
  send('agentCreated', { id, repoName, ...(palette !== undefined && { palette }), ...(nameLabel && { nameLabel }) });
  startFileWatching(id, jsonlFile);
}

function checkForStaleAgents(): void {
  let removed = false;
  for (const [id, agent] of agents) {
    try {
      const stat = fs.statSync(agent.jsonlFile);
      if ((Date.now() - stat.mtimeMs) > STALE_SESSION_TIMEOUT_MS) {
        console.log(`[Standalone] Agent ${id}: session stale, removing`);
        send('agentClosed', { id });
        knownJsonlFiles.delete(agent.jsonlFile);
        removeAgent(id);
        removed = true;
      }
    } catch {
      // File gone — remove agent
      send('agentClosed', { id });
      knownJsonlFiles.delete(agent.jsonlFile);
      removeAgent(id);
      removed = true;
    }
  }
  // After removing stale agents, immediately scan for new active sessions
  if (removed) {
    for (const project of monitoredProjects.values()) {
      scanForNewJsonlFiles(project.projectDir);
    }
  }
}

function addProject(cwd: string): boolean {
  const projectDir = getProjectDirPath(cwd);
  if (monitoredProjects.has(projectDir)) return false;
  if (!fs.existsSync(projectDir)) return false;

  monitoredProjects.set(projectDir, { cwd, projectDir });
  console.log(`[Standalone] Monitoring project: ${cwd}`);
  console.log(`[Standalone] JSONL directory: ${projectDir}`);

  // Seed known files (mark all existing as known, but only adopt active ones)
  try {
    const files = fs.readdirSync(projectDir)
      .filter(f => f.endsWith('.jsonl'))
      .map(f => path.join(projectDir, f));
    console.log(`[Standalone] Found ${files.length} JSONL file(s) in ${path.basename(projectDir)}`);
    for (const f of files) {
      knownJsonlFiles.add(f);
      const active = isFileActive(f);
      const age = Date.now() - fs.statSync(f).mtimeMs;
      console.log(`[Standalone]   ${path.basename(f)}: active=${active} (age=${Math.round(age / 1000)}s)`);
      if (active) {
        adoptFile(f, projectDir);
      }
    }
  } catch { /* dir may not exist yet */ }

  return true;
}

function discoverSubdirProjects(parentPath: string): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(parentPath, { withFileTypes: true });
  } catch { return; }

  let added = false;
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const childPath = path.join(parentPath, entry.name);
    if (addProject(childPath)) added = true;
  }
  if (added) updateWindowTitle();
}

function updateWindowTitle(): void {
  if (!mainWindow) return;
  if (parentDir) {
    const count = monitoredProjects.size;
    mainWindow.setTitle(`Pixel Agents — ${path.basename(parentDir)} (${count} project${count !== 1 ? 's' : ''})`);
  } else if (monitoredProjects.size === 1) {
    const first = monitoredProjects.values().next().value as MonitoredProject;
    mainWindow.setTitle(`Pixel Agents — ${path.basename(first.cwd)}`);
  } else {
    mainWindow.setTitle('Pixel Agents');
  }
}

function findGitRoot(startDir: string): string | null {
  let dir = path.resolve(startDir);
  const root = path.parse(dir).root;
  while (dir !== root) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    dir = path.dirname(dir);
  }
  return null;
}

function startProjectScanning(inputPath: string): void {
  // Try adding the input path directly as a project
  let addedDirect = addProject(inputPath);

  // Scan immediate children for Claude project dirs
  try {
    const entries = fs.readdirSync(inputPath, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const childPath = path.join(inputPath, entry.name);
      addProject(childPath);
    }
  } catch { /* not a readable directory, or no children */ }

  // If nothing found, try walking up to the git root
  if (monitoredProjects.size === 0) {
    const gitRoot = findGitRoot(inputPath);
    if (gitRoot && gitRoot !== inputPath) {
      console.log(`[Standalone] No JSONL dir for CWD, trying git root: ${gitRoot}`);
      addedDirect = addProject(gitRoot);
    }
  }

  // If we found projects beyond the direct path, treat inputPath as a parent dir
  if (monitoredProjects.size > (addedDirect ? 1 : 0) || !addedDirect) {
    parentDir = inputPath;
  }

  // If nothing was found at all, ensure the direct project dir exists for future sessions
  if (monitoredProjects.size === 0) {
    const projectDir = getProjectDirPath(inputPath);
    try { fs.mkdirSync(projectDir, { recursive: true }); } catch { /* ignore */ }
    monitoredProjects.set(projectDir, { cwd: inputPath, projectDir });
    console.log(`[Standalone] Monitoring project: ${inputPath}`);
    console.log(`[Standalone] JSONL directory: ${projectDir}`);
  }

  updateWindowTitle();

  // Scan all monitored project dirs for new files periodically
  projectScanTimer = setInterval(() => {
    for (const project of monitoredProjects.values()) {
      scanForNewJsonlFiles(project.projectDir);
    }
  }, PROJECT_SCAN_INTERVAL_MS);

  // Check for stale sessions periodically
  staleCheckTimer = setInterval(() => {
    checkForStaleAgents();
  }, STALE_SESSION_CHECK_MS);

  // Periodically scan for new subdirectories (only if parent dir mode)
  if (parentDir) {
    subdirScanTimer = setInterval(() => {
      discoverSubdirProjects(parentDir!);
    }, SUBDIR_SCAN_INTERVAL_MS);
  }
}

// ── Electron app ────────────────────────────────────────────

function parseArgs(): { alwaysOnTop: boolean; livestreamMode: boolean; projectPath: string | null } {
  const args = process.argv.slice(2);
  let alwaysOnTop = false;
  let livestreamMode = false;
  let projectPath: string | null = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--on-top') {
      alwaysOnTop = true;
    } else if (args[i] === '--livestream') {
      livestreamMode = true;
    } else if (args[i] === '--project' && args[i + 1]) {
      projectPath = path.resolve(args[i + 1]);
      i++;
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`
Pixel Agents Standalone — Livestream viewer for Claude Code sessions

Usage:
  pixel-agents-standalone [options]

Options:
  --project <path>  Project or parent directory to monitor (default: current directory)
  --on-top          Keep window always on top (useful for OBS overlay)
  --livestream      Enable livestream mode (show all agent overlays)
  --help, -h        Show this help message

The viewer monitors ~/.claude/projects/<hash>/ for JSONL transcript files
from Claude Code sessions. Only active sessions (modified within last 60s)
are shown as characters in the pixel art office.

You can pass a single project directory or a parent folder containing
multiple repos. Sub-repos with Claude sessions are auto-discovered and
monitored. New sub-repos are detected every 10 seconds.

Examples:
  # Monitor current directory
  npm start

  # Monitor a specific project
  npm start -- --project /path/to/my/project

  # Monitor all repos under a parent folder
  npm start -- --project ~/github/my-org

  # Always on top for livestream overlay
  npm start -- --on-top --livestream --project /path/to/my/project
`);
      process.exit(0);
    }
  }
  return { alwaysOnTop, livestreamMode, projectPath };
}

function createWindow(): void {
  const { alwaysOnTop } = parseArgs();
  mainWindow = new BrowserWindow({
    width: 960,
    height: 720,
    minWidth: 400,
    minHeight: 300,
    title: 'Pixel Agents',
    backgroundColor: '#1e1e2e',
    alwaysOnTop,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Load the built renderer
  const indexPath = path.join(__dirname, 'renderer', 'index.html');
  mainWindow.loadFile(indexPath);

  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => {
  createWindow();

  // Handle IPC from renderer
  ipcMain.on('webview-message', (_event, message) => {
    if (message.type === 'webviewReady') {
      // Send settings
      const parsedArgs = parseArgs();
      const settingsCwd = parsedArgs.projectPath || process.cwd();
      send('settingsLoaded', { soundEnabled: true, workspaceName: path.basename(settingsCwd), livestreamMode: parsedArgs.livestreamMode });

      // Load and send assets
      const assetsRoot = getAssetsRoot();
      loadCharacterSprites(assetsRoot);
      loadFloorTiles(assetsRoot);
      loadWallTiles(assetsRoot);
      loadFurnitureAssets(assetsRoot);

      // Send layout
      const layout = readLayoutFromFile() || loadDefaultLayout(assetsRoot);
      if (layout) {
        // Write default to file if it doesn't exist
        if (!readLayoutFromFile() && layout) writeLayoutToFile(layout);
        send('layoutLoaded', { layout });
      }

      // Start layout file watcher
      watchLayoutFile();

      // Send existing agents
      const agentIds = Array.from(agents.keys());
      if (agentIds.length > 0) {
        send('existingAgents', { agents: agentIds, agentMeta: {} });
      }

      // Start project scanning — determine CWD
      const { projectPath } = parseArgs();
      const cwd = projectPath || process.cwd();
      startProjectScanning(cwd);

    } else if (message.type === 'saveLayout') {
      layoutWatchSkip = true;
      writeLayoutToFile(message.layout as Record<string, unknown>);
    } else if (message.type === 'setSoundEnabled') {
      // No-op in standalone (no persistence beyond session)
    } else if (message.type === 'exportLayout') {
      const layout = readLayoutFromFile();
      if (!layout) return;
      dialog.showSaveDialog(mainWindow!, {
        filters: [{ name: 'JSON Files', extensions: ['json'] }],
        defaultPath: path.join(os.homedir(), 'pixel-agents-layout.json'),
      }).then(result => {
        if (!result.canceled && result.filePath) {
          fs.writeFileSync(result.filePath, JSON.stringify(layout, null, 2), 'utf-8');
        }
      });
    } else if (message.type === 'importLayout') {
      dialog.showOpenDialog(mainWindow!, {
        filters: [{ name: 'JSON Files', extensions: ['json'] }],
        properties: ['openFile'],
      }).then(result => {
        if (!result.canceled && result.filePaths.length > 0) {
          try {
            const raw = fs.readFileSync(result.filePaths[0], 'utf-8');
            const imported = JSON.parse(raw) as Record<string, unknown>;
            if (imported.version !== 1 || !Array.isArray(imported.tiles)) return;
            layoutWatchSkip = true;
            writeLayoutToFile(imported);
            send('layoutLoaded', { layout: imported });
          } catch { /* ignore */ }
        }
      });
    } else if (message.type === 'focusAgent' || message.type === 'closeAgent') {
      // No terminal to focus/close in standalone — no-op
    } else if (message.type === 'saveAgentSeats') {
      // No persistence needed in standalone viewer
    } else if (message.type === 'openClaude') {
      // No-op in standalone — can't launch terminals
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  // Clean up
  for (const id of [...agents.keys()]) removeAgent(id);
  if (projectScanTimer) clearInterval(projectScanTimer);
  if (staleCheckTimer) clearInterval(staleCheckTimer);
  if (subdirScanTimer) clearInterval(subdirScanTimer);
  layoutFsWatcher?.close();
  if (layoutPollTimer) clearInterval(layoutPollTimer);
  app.quit();
});
