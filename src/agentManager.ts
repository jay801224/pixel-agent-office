import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as vscode from 'vscode';
import type { AgentState, PersistedAgent } from './types.js';
import { cancelWaitingTimer, cancelPermissionTimer } from './timerManager.js';
import { startFileWatching, readNewLines, ensureProjectScan } from './fileWatcher.js';
import { JSONL_POLL_INTERVAL_MS, TERMINAL_NAME_PREFIX, WORKSPACE_KEY_AGENTS, WORKSPACE_KEY_AGENT_SEATS, SESSION_RECENCY_MS, AGENT_IDLE_EXPIRY_MS } from './constants.js';
import { migrateAndLoadLayout } from './layoutPersistence.js';

export function getProjectDirPath(cwd?: string): string | null {
	const workspacePath = cwd || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (!workspacePath) return null;
	const dirName = workspacePath.replace(/[:\\/]/g, '-');
	return path.join(os.homedir(), '.claude', 'projects', dirName);
}

export function launchNewTerminal(
	nextAgentIdRef: { current: number },
	nextTerminalIndexRef: { current: number },
	agents: Map<number, AgentState>,
	activeAgentIdRef: { current: number | null },
	knownJsonlFiles: Set<string>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	jsonlPollTimers: Map<number, ReturnType<typeof setInterval>>,
	projectScanTimerRef: { current: ReturnType<typeof setInterval> | null },
	webview: vscode.Webview | undefined,
	persistAgents: () => void,
): void {
	const idx = nextTerminalIndexRef.current++;
	const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
	const terminal = vscode.window.createTerminal({
		name: `${TERMINAL_NAME_PREFIX} #${idx}`,
		cwd,
	});
	terminal.show();

	const sessionId = crypto.randomUUID();
	terminal.sendText(`claude --session-id ${sessionId}`);

	const projectDir = getProjectDirPath(cwd);
	if (!projectDir) {
		console.log(`[Pixel Agents] No project dir, cannot track agent`);
		return;
	}

	// Pre-register expected JSONL file so project scan won't treat it as a /clear file
	const expectedFile = path.join(projectDir, `${sessionId}.jsonl`);
	knownJsonlFiles.add(expectedFile);

	// Create agent immediately (before JSONL file exists)
	const id = nextAgentIdRef.current++;
	const agent: AgentState = {
		id,
		terminalRef: terminal,
		projectDir,
		jsonlFile: expectedFile,
		fileOffset: 0,
		lineBuffer: '',
		activeToolIds: new Set(),
		activeToolStatuses: new Map(),
		activeToolNames: new Map(),
		activeSubagentToolIds: new Map(),
		activeSubagentToolNames: new Map(),
		isWaiting: false,
		permissionSent: false,
		hadToolsInTurn: false,
		stats: { toolCounts: {}, turnsCompleted: 0 },
		recentFiles: [],
	};

	agents.set(id, agent);
	activeAgentIdRef.current = id;
	persistAgents();
	const repoName = cwd ? path.basename(cwd) : null;
	console.log(`[Pixel Agents] Agent ${id}: created for terminal ${terminal.name}`);
	webview?.postMessage({ type: 'agentCreated', id, repoName, sessionId });

	ensureProjectScan(
		projectDir, knownJsonlFiles, projectScanTimerRef, activeAgentIdRef,
		nextAgentIdRef, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers,
		webview, persistAgents,
	);

	// Poll for the specific JSONL file to appear
	const pollTimer = setInterval(() => {
		try {
			if (fs.existsSync(agent.jsonlFile)) {
				console.log(`[Pixel Agents] Agent ${id}: found JSONL file ${path.basename(agent.jsonlFile)}`);
				clearInterval(pollTimer);
				jsonlPollTimers.delete(id);
				startFileWatching(id, agent.jsonlFile, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webview);
				readNewLines(id, agents, waitingTimers, permissionTimers, webview);
			}
		} catch { /* file may not exist yet */ }
	}, JSONL_POLL_INTERVAL_MS);
	jsonlPollTimers.set(id, pollTimer);
}

export function removeAgent(
	agentId: number,
	agents: Map<number, AgentState>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	jsonlPollTimers: Map<number, ReturnType<typeof setInterval>>,
	persistAgents: () => void,
): void {
	const agent = agents.get(agentId);
	if (!agent) return;

	// Stop JSONL poll timer
	const jpTimer = jsonlPollTimers.get(agentId);
	if (jpTimer) { clearInterval(jpTimer); }
	jsonlPollTimers.delete(agentId);

	// Stop file watching
	fileWatchers.get(agentId)?.close();
	fileWatchers.delete(agentId);
	const pt = pollingTimers.get(agentId);
	if (pt) { clearInterval(pt); }
	pollingTimers.delete(agentId);

	// Cancel timers
	cancelWaitingTimer(agentId, waitingTimers);
	cancelPermissionTimer(agentId, permissionTimers);

	// Remove from maps
	agents.delete(agentId);
	persistAgents();
}

export function persistAgents(
	agents: Map<number, AgentState>,
	context: vscode.ExtensionContext,
): void {
	const persisted: PersistedAgent[] = [];
	for (const agent of agents.values()) {
		if (agent.terminalRef) {
			persisted.push({
				id: agent.id,
				terminalName: agent.terminalRef.name,
				jsonlFile: agent.jsonlFile,
				projectDir: agent.projectDir,
			});
		} else {
			// Terminal-less agent: persist if JSONL modified within 24h
			try {
				const stat = fs.statSync(agent.jsonlFile);
				if (Date.now() - stat.mtimeMs < AGENT_IDLE_EXPIRY_MS) {
					persisted.push({ id: agent.id, jsonlFile: agent.jsonlFile, projectDir: agent.projectDir });
				}
			} catch { /* file gone, skip */ }
		}
	}
	context.workspaceState.update(WORKSPACE_KEY_AGENTS, persisted);
}

export function restoreAgents(
	context: vscode.ExtensionContext,
	nextAgentIdRef: { current: number },
	nextTerminalIndexRef: { current: number },
	agents: Map<number, AgentState>,
	knownJsonlFiles: Set<string>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	jsonlPollTimers: Map<number, ReturnType<typeof setInterval>>,
	projectScanTimerRef: { current: ReturnType<typeof setInterval> | null },
	activeAgentIdRef: { current: number | null },
	webview: vscode.Webview | undefined,
	doPersist: () => void,
): void {
	const persisted = context.workspaceState.get<PersistedAgent[]>(WORKSPACE_KEY_AGENTS, []);
	if (persisted.length === 0) return;

	const liveTerminals = vscode.window.terminals;
	let maxId = 0;
	let maxIdx = 0;
	let restoredProjectDir: string | null = null;

	for (const p of persisted) {
		if (p.terminalName) {
			// Terminal-backed agent: find the live terminal
			const terminal = liveTerminals.find(t => t.name === p.terminalName);
			if (!terminal) continue;

			const agent: AgentState = {
				id: p.id,
				terminalRef: terminal,
				projectDir: p.projectDir,
				jsonlFile: p.jsonlFile,
				fileOffset: 0,
				lineBuffer: '',
				activeToolIds: new Set(),
				activeToolStatuses: new Map(),
				activeToolNames: new Map(),
				activeSubagentToolIds: new Map(),
				activeSubagentToolNames: new Map(),
				isWaiting: false,
				permissionSent: false,
				hadToolsInTurn: false,
				stats: { toolCounts: {}, turnsCompleted: 0 },
				recentFiles: [],
			};

			agents.set(p.id, agent);
			knownJsonlFiles.add(p.jsonlFile);
			console.log(`[Pixel Agents] Restored agent ${p.id} → terminal "${p.terminalName}"`);

			if (p.id > maxId) maxId = p.id;
			// Extract terminal index from name like "Claude Code #3"
			const match = p.terminalName.match(/#(\d+)$/);
			if (match) {
				const idx = parseInt(match[1], 10);
				if (idx > maxIdx) maxIdx = idx;
			}

			restoredProjectDir = p.projectDir;

			// Start file watching if JSONL exists, skipping to end of file
			try {
				if (fs.existsSync(p.jsonlFile)) {
					const stat = fs.statSync(p.jsonlFile);
					agent.fileOffset = stat.size;
					startFileWatching(p.id, p.jsonlFile, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webview);
				} else {
					// Poll for the file to appear
					const pollTimer = setInterval(() => {
						try {
							if (fs.existsSync(agent.jsonlFile)) {
								console.log(`[Pixel Agents] Restored agent ${p.id}: found JSONL file`);
								clearInterval(pollTimer);
								jsonlPollTimers.delete(p.id);
								const stat = fs.statSync(agent.jsonlFile);
								agent.fileOffset = stat.size;
								startFileWatching(p.id, agent.jsonlFile, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webview);
							}
						} catch { /* file may not exist yet */ }
					}, JSONL_POLL_INTERVAL_MS);
					jsonlPollTimers.set(p.id, pollTimer);
				}
			} catch { /* ignore errors during restore */ }
		} else {
			// Terminal-less agent: restore if JSONL exists and is within 24h
			let mtime = 0;
			try { mtime = fs.statSync(p.jsonlFile).mtimeMs; } catch { continue; }
			if (Date.now() - mtime >= AGENT_IDLE_EXPIRY_MS) continue; // too old

			const agent: AgentState = {
				id: p.id,
				// No terminalRef — this is a terminal-less persisted agent
				projectDir: p.projectDir,
				jsonlFile: p.jsonlFile,
				fileOffset: 0,
				lineBuffer: '',
				activeToolIds: new Set(),
				activeToolStatuses: new Map(),
				activeToolNames: new Map(),
				activeSubagentToolIds: new Map(),
				activeSubagentToolNames: new Map(),
				isWaiting: false,
				permissionSent: false,
				hadToolsInTurn: false,
				stats: { toolCounts: {}, turnsCompleted: 0 },
				recentFiles: [],
			};

			agents.set(p.id, agent);
			knownJsonlFiles.add(p.jsonlFile);
			console.log(`[Pixel Agents] Restored terminal-less agent ${p.id} from ${path.basename(p.jsonlFile)}`);

			if (p.id > maxId) maxId = p.id;
			restoredProjectDir = p.projectDir;

			// Skip to end of file (only track new activity going forward)
			try {
				const stat = fs.statSync(p.jsonlFile);
				agent.fileOffset = stat.size;
				startFileWatching(p.id, p.jsonlFile, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webview);
			} catch { /* ignore errors */ }
		}
	}

	// Advance counters past restored IDs
	if (maxId >= nextAgentIdRef.current) {
		nextAgentIdRef.current = maxId + 1;
	}
	if (maxIdx >= nextTerminalIndexRef.current) {
		nextTerminalIndexRef.current = maxIdx + 1;
	}

	// Re-persist cleaned-up list (removes entries whose terminals are gone)
	doPersist();

	// Start project scan for /clear detection
	if (restoredProjectDir) {
		ensureProjectScan(
			restoredProjectDir, knownJsonlFiles, projectScanTimerRef, activeAgentIdRef,
			nextAgentIdRef, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers,
			webview, doPersist,
		);
	}
}

export function sendExistingAgents(
	agents: Map<number, AgentState>,
	context: vscode.ExtensionContext,
	webview: vscode.Webview | undefined,
): void {
	if (!webview) return;
	const agentIds: number[] = [];
	for (const id of agents.keys()) {
		agentIds.push(id);
	}
	agentIds.sort((a, b) => a - b);

	// Include persisted palette/seatId from separate key
	const agentMeta = context.workspaceState.get<Record<string, { palette?: number; seatId?: string }>>(WORKSPACE_KEY_AGENT_SEATS, {});

	// Derive sessionId from each agent's jsonlFile
	const sessionIds: Record<number, string> = {};
	for (const [id, agent] of agents) {
		sessionIds[id] = path.basename(agent.jsonlFile, '.jsonl');
	}

	console.log(`[Pixel Agents] sendExistingAgents: agents=${JSON.stringify(agentIds)}, meta=${JSON.stringify(agentMeta)}`);

	webview.postMessage({
		type: 'existingAgents',
		agents: agentIds,
		agentMeta,
		sessionIds,
	});

	sendCurrentAgentStatuses(agents, webview);
}

export function sendCurrentAgentStatuses(
	agents: Map<number, AgentState>,
	webview: vscode.Webview | undefined,
): void {
	if (!webview) return;
	for (const [agentId, agent] of agents) {
		// Re-send active tools
		for (const [toolId, status] of agent.activeToolStatuses) {
			webview.postMessage({
				type: 'agentToolStart',
				id: agentId,
				toolId,
				status,
			});
		}
		// Re-send waiting status
		if (agent.isWaiting) {
			webview.postMessage({
				type: 'agentStatus',
				id: agentId,
				status: 'waiting',
			});
		}
	}
}

export function sendLayout(
	context: vscode.ExtensionContext,
	webview: vscode.Webview | undefined,
	defaultLayout?: Record<string, unknown> | null,
): void {
	if (!webview) return;
	const layout = migrateAndLoadLayout(context, defaultLayout);
	webview.postMessage({
		type: 'layoutLoaded',
		layout,
	});
}

/**
 * Auto-adopt recent JSONL sessions (modified within last 7 days) that aren't
 * already tracked by any agent. Creates terminal-less agents so the characters
 * appear in the office and activity is tracked. Re-runs on every startup.
 */
export function adoptRecentSessions(
	projectDir: string,
	nextAgentIdRef: { current: number },
	agents: Map<number, AgentState>,
	knownJsonlFiles: Set<string>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webview: vscode.Webview | undefined,
	persistAgents: () => void,
): void {
	let files: string[];
	try {
		files = fs.readdirSync(projectDir)
			.filter(f => f.endsWith('.jsonl'))
			.map(f => path.join(projectDir, f));
	} catch { return; }

	// Build set of JSONL files already tracked by existing agents
	const trackedFiles = new Set<string>();
	for (const agent of agents.values()) {
		trackedFiles.add(agent.jsonlFile);
	}

	const now = Date.now();
	let adopted = 0;

	for (const file of files) {
		if (trackedFiles.has(file)) continue;

		// Check recency
		try {
			const stat = fs.statSync(file);
			if (now - stat.mtimeMs > SESSION_RECENCY_MS) continue;
		} catch { continue; }

		// Create a terminal-less agent
		const id = nextAgentIdRef.current++;
		const agent: AgentState = {
			id,
			// No terminalRef — this is an auto-adopted session
			projectDir,
			jsonlFile: file,
			fileOffset: 0,
			lineBuffer: '',
			activeToolIds: new Set(),
			activeToolStatuses: new Map(),
			activeToolNames: new Map(),
			activeSubagentToolIds: new Map(),
			activeSubagentToolNames: new Map(),
			isWaiting: false,
			permissionSent: false,
			hadToolsInTurn: false,
			stats: { toolCounts: {}, turnsCompleted: 0 },
			recentFiles: [],
		};

		agents.set(id, agent);
		knownJsonlFiles.add(file);

		// Skip to end of file (only track new activity going forward)
		try {
			const stat = fs.statSync(file);
			agent.fileOffset = stat.size;
		} catch { /* ignore */ }

		const sessionId = path.basename(file, '.jsonl');
		console.log(`[Pixel Agents] Agent ${id}: auto-adopted recent session ${path.basename(file)}`);
		webview?.postMessage({ type: 'agentCreated', id, sessionId });

		startFileWatching(id, file, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webview);
		adopted++;
	}

	if (adopted > 0) {
		console.log(`[Pixel Agents] Auto-adopted ${adopted} recent session(s)`);
		persistAgents();
	}
}

/**
 * Scan all recent JSONL session files (last 7 days) and extract aggregate stats
 * (tool counts, turns completed, session count). Sends a 'historicalStats' message
 * to the webview so machines can display usage even when no agents are live.
 */
export function scanHistoricalStats(
	projectDir: string,
	webview: vscode.Webview | undefined,
): void {
	if (!webview) return;

	let files: string[];
	try {
		files = fs.readdirSync(projectDir)
			.filter(f => f.endsWith('.jsonl'))
			.map(f => path.join(projectDir, f));
	} catch { return; }

	const now = Date.now();
	const toolCounts: Record<string, number> = {};
	let turnsCompleted = 0;
	let sessionCount = 0;

	for (const file of files) {
		try {
			const stat = fs.statSync(file);
			if (now - stat.mtimeMs > SESSION_RECENCY_MS) continue;
		} catch { continue; }

		sessionCount++;

		// Parse the file line-by-line for tool_use and turn_duration
		try {
			const content = fs.readFileSync(file, 'utf-8');
			const lines = content.split('\n');
			for (const line of lines) {
				if (!line.trim()) continue;
				try {
					const record = JSON.parse(line);
					if (record.type === 'assistant' && Array.isArray(record.message?.content)) {
						for (const block of record.message.content) {
							if (block.type === 'tool_use' && block.name) {
								toolCounts[block.name] = (toolCounts[block.name] || 0) + 1;
							}
						}
					} else if (record.type === 'system' && record.subtype === 'turn_duration') {
						turnsCompleted++;
					}
				} catch { /* skip malformed lines */ }
			}
		} catch { /* skip unreadable files */ }
	}

	console.log(`[Pixel Agents] Historical stats: ${sessionCount} sessions, ${turnsCompleted} turns, ${Object.values(toolCounts).reduce((a, b) => a + b, 0)} tools`);
	webview.postMessage({
		type: 'historicalStats',
		stats: { toolCounts, turnsCompleted },
		sessionCount,
	});
}
