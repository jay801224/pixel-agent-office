import { useState, useEffect } from 'react'
import type { ToolActivity } from '../types.js'
import type { OfficeState } from '../engine/officeState.js'
import type { SubagentCharacter, AgentStatsData, Collaboration } from '../../hooks/useExtensionMessages.js'
import { TILE_SIZE, CharacterState } from '../types.js'
import {
  TOOL_OVERLAY_VERTICAL_OFFSET,
  CHARACTER_SITTING_OFFSET_PX,
  STATS_CARD_MAX_WIDTH,
  STATS_CARD_FONT_SIZE,
  STATS_LABEL_COLOR,
  STATS_VALUE_COLOR,
  SUBAGENT_SCALE,
} from '../../constants.js'
import { vscode } from '../../vscodeApi.js'

interface ToolOverlayProps {
  officeState: OfficeState
  agents: number[]
  agentTools: Record<number, ToolActivity[]>
  agentStats: Record<number, AgentStatsData>
  subagentCharacters: SubagentCharacter[]
  collaborations: Collaboration[]
  containerRef: React.RefObject<HTMLDivElement | null>
  zoom: number
  panRef: React.RefObject<{ x: number; y: number }>
  onCloseAgent: (id: number) => void
  isLivestreamMode: boolean
  workspaceName: string | null
  agentNames: Record<number, string>
  agentSessionIds: Record<number, string>
  agentPrUrls: Record<number, string>
  agentTexts: Record<number, string>
}

/** Derive a short human-readable activity string from tools/status */
function getActivityText(
  agentId: number,
  agentTools: Record<number, ToolActivity[]>,
  agentTexts: Record<number, string>,
  isActive: boolean,
): string {
  const tools = agentTools[agentId]
  if (tools && tools.length > 0) {
    // Find the latest non-done tool
    const activeTool = [...tools].reverse().find((t) => !t.done)
    if (activeTool) {
      if (activeTool.permissionWait) return 'Needs approval'
      return activeTool.status
    }
    // All tools done but agent still active (mid-turn) — keep showing last tool status
    if (isActive) {
      const lastTool = tools[tools.length - 1]
      if (lastTool) return lastTool.status
    }
  }

  // Show latest text output when idle / between tools
  const text = agentTexts[agentId]
  if (text) return text

  return 'Idle'
}

/** Compute derived stats from raw tool counts */
function computeDerivedStats(stats: AgentStatsData): {
  totalTools: number
  linesReadWritten: number
  commandsRun: number
  subtasksSpawned: number
  turnsCompleted: number
} {
  const tc = stats.toolCounts
  const totalTools = Object.values(tc).reduce((sum, n) => sum + n, 0)
  // Approximate lines read/written: Read ~50 lines, Write ~30, Edit ~10
  const linesReadWritten =
    (tc['Read'] || 0) * 50 +
    (tc['Write'] || 0) * 30 +
    (tc['Edit'] || 0) * 10
  const commandsRun = tc['Bash'] || 0
  const subtasksSpawned = tc['Task'] || 0
  return {
    totalTools,
    linesReadWritten,
    commandsRun,
    subtasksSpawned,
    turnsCompleted: stats.turnsCompleted,
  }
}

const statRowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 8,
}

const statLabelStyle: React.CSSProperties = {
  fontSize: STATS_CARD_FONT_SIZE,
  color: STATS_LABEL_COLOR,
}

const statValueStyle: React.CSSProperties = {
  fontSize: STATS_CARD_FONT_SIZE,
  color: STATS_VALUE_COLOR,
  fontWeight: 'bold',
}

function StatsCard({ stats }: { stats: AgentStatsData }) {
  const derived = computeDerivedStats(stats)

  // Don't show card if there are no stats at all
  if (derived.totalTools === 0 && derived.turnsCompleted === 0) return null

  return (
    <div
      style={{
        background: 'var(--pixel-bg)',
        border: '2px solid var(--pixel-border)',
        borderRadius: 0,
        padding: '4px 8px',
        boxShadow: 'var(--pixel-shadow)',
        maxWidth: STATS_CARD_MAX_WIDTH,
        width: 'max-content',
        marginTop: 2,
      }}
    >
      <div style={statRowStyle}>
        <span style={statLabelStyle}>Tools used</span>
        <span style={statValueStyle}>{derived.totalTools}</span>
      </div>
      <div style={statRowStyle}>
        <span style={statLabelStyle}>Lines ~R/W</span>
        <span style={statValueStyle}>{derived.linesReadWritten}</span>
      </div>
      <div style={statRowStyle}>
        <span style={statLabelStyle}>Commands</span>
        <span style={statValueStyle}>{derived.commandsRun}</span>
      </div>
      {derived.subtasksSpawned > 0 && (
        <div style={statRowStyle}>
          <span style={statLabelStyle}>Subtasks</span>
          <span style={statValueStyle}>{derived.subtasksSpawned}</span>
        </div>
      )}
      <div style={statRowStyle}>
        <span style={statLabelStyle}>Turns</span>
        <span style={statValueStyle}>{derived.turnsCompleted}</span>
      </div>
    </div>
  )
}

/** Check if agent needs human attention (question or permission) */
function needsAttention(agentId: number, agentTools: Record<number, ToolActivity[]>): boolean {
  const tools = agentTools[agentId]
  if (!tools) return false
  return tools.some((t) => !t.done && (t.status === 'Waiting for your answer' || t.permissionWait))
}

const btnStyle: React.CSSProperties = {
  background: '#000',
  border: '2px solid #555',
  borderRadius: 0,
  color: '#fff',
  cursor: 'pointer',
  padding: '3px 8px',
  fontSize: '22px',
  boxShadow: 'var(--pixel-shadow)',
}

function AgentInfoCard({
  id,
  ch,
  agentTools,
  agentNames,
  agentSessionIds,
  agentPrUrls,
  agentTexts,
  subagentCharacters,
  workspaceName,
  onCloseAgent,
}: {
  id: number
  ch: { isActive: boolean; bubbleType: string | null }
  agentTools: Record<number, ToolActivity[]>
  agentNames: Record<number, string>
  agentSessionIds: Record<number, string>
  agentPrUrls: Record<number, string>
  agentTexts: Record<number, string>
  subagentCharacters: SubagentCharacter[]
  workspaceName: string | null
  onCloseAgent: (id: number) => void
}) {
  const tools = agentTools[id] || []
  const sessionId = agentSessionIds[id] || ''
  const name = agentNames[id] || workspaceName || 'Agent'
  const prUrl = agentPrUrls[id]
  const latestText = agentTexts[id]
  const subs = subagentCharacters.filter((s) => s.parentAgentId === id)

  // Compute status
  const needsAttn = needsAttention(id, agentTools)
  const hasPermission = tools.some((t) => t.permissionWait && !t.done)
  const hasActiveTools = tools.some((t) => !t.done)
  const isActive = ch.isActive

  let statusText: string
  let statusColor: string
  if (needsAttn) {
    statusText = 'Waiting for your answer'
    statusColor = 'var(--pixel-status-permission)'
  } else if (hasPermission) {
    statusText = 'Needs approval'
    statusColor = 'var(--pixel-status-permission)'
  } else if (isActive && hasActiveTools) {
    statusText = 'Working'
    statusColor = 'var(--pixel-status-active)'
  } else if (ch.bubbleType === 'waiting') {
    statusText = 'Waiting for input'
    statusColor = 'var(--pixel-status-permission)'
  } else {
    statusText = 'Idle'
    statusColor = 'var(--pixel-text-dim)'
  }

  // Show last N tools (most recent first), capped
  const toolsToShow = [...tools].reverse().slice(0, 8)

  return (
    <div
      style={{
        background: 'var(--pixel-bg)',
        border: '2px solid var(--pixel-border-light)',
        borderRadius: 0,
        boxShadow: 'var(--pixel-shadow)',
        padding: '6px 8px',
        marginTop: 3,
        minWidth: 200,
        maxWidth: 280,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header: name + close */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
        <span style={{ fontSize: '22px', color: 'var(--vscode-foreground)', fontWeight: 'bold', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {name}
        </span>
        <button
          onClick={(e) => { e.stopPropagation(); onCloseAgent(id) }}
          title="Close agent"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--pixel-close-text)',
            cursor: 'pointer',
            padding: '0 2px',
            fontSize: '26px',
            lineHeight: 1,
            flexShrink: 0,
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--pixel-close-hover)' }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--pixel-close-text)' }}
        >
          ×
        </button>
      </div>

      {/* Session ID */}
      {sessionId && (
        <div style={{ fontSize: '18px', color: 'var(--pixel-text-dim)', marginBottom: 4, fontFamily: 'monospace' }}>
          {sessionId.slice(0, 8)}...
        </div>
      )}

      {/* Status line */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
        <span
          className={isActive && !hasPermission && !needsAttn && hasActiveTools ? 'pixel-agents-pulse' : undefined}
          style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, flexShrink: 0 }}
        />
        <span style={{ fontSize: '20px', color: statusColor }}>
          {statusText}
        </span>
      </div>

      {/* Latest text output */}
      {latestText && (
        <div style={{
          fontSize: '18px',
          color: 'var(--pixel-text)',
          fontStyle: 'italic',
          marginBottom: 4,
          padding: '3px 6px',
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid var(--pixel-border)',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
        }}>
          {latestText}
        </div>
      )}

      {/* Tool activity log */}
      {toolsToShow.length > 0 && (
        <div style={{ borderTop: '1px solid var(--pixel-border)', paddingTop: 4, marginBottom: 4 }}>
          {toolsToShow.map((t) => (
            <div
              key={t.toolId}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                padding: '1px 0',
                fontSize: '18px',
                color: t.done ? 'var(--pixel-text-dim)' : 'var(--vscode-foreground)',
              }}
            >
              <span style={{ flexShrink: 0, fontSize: '16px' }}>
                {t.permissionWait && !t.done ? '!' : t.done ? '~' : '>'}
              </span>
              <span style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                textDecoration: t.done ? 'line-through' : undefined,
                opacity: t.done ? 0.6 : 1,
              }}>
                {t.status}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Sub-agents */}
      {subs.length > 0 && (
        <div style={{ borderTop: '1px solid var(--pixel-border)', paddingTop: 4, marginBottom: 4 }}>
          <div style={{ fontSize: '18px', color: 'var(--pixel-text-dim)', marginBottom: 2 }}>Subtasks</div>
          {subs.map((s) => (
            <div key={s.id} style={{ fontSize: '18px', color: 'var(--vscode-foreground)', padding: '1px 0', fontStyle: 'italic' }}>
              {s.label}
            </div>
          ))}
        </div>
      )}

      {/* PR link */}
      {prUrl && (
        <div style={{ borderTop: '1px solid var(--pixel-border)', paddingTop: 4, marginBottom: 4 }}>
          <button
            onClick={(e) => { e.stopPropagation(); vscode.postMessage({ type: 'openPrUrl', url: prUrl }) }}
            style={{
              ...btnStyle,
              background: '#238636',
              fontSize: '18px',
              padding: '2px 6px',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              width: '100%',
              justifyContent: 'center',
            }}
          >
            Open PR
          </button>
        </div>
      )}

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: 4, marginTop: 2 }}>
        <button
          onClick={(e) => { e.stopPropagation(); vscode.postMessage({ type: 'focusAgent', id }) }}
          title="Focus terminal"
          style={{ ...btnStyle, flex: 1 }}
        >
          Focus
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); vscode.postMessage({ type: 'resumeAgent', id }) }}
          title="Resume session in new terminal"
          style={{ ...btnStyle, flex: 1 }}
        >
          Resume
        </button>
      </div>
    </div>
  )
}

/** Get the most recent collaboration file for an agent, if any */
function getCollaborationFile(agentId: number, collaborations: Collaboration[]): string | null {
  for (let i = collaborations.length - 1; i >= 0; i--) {
    const c = collaborations[i]
    if (c.agents[0] === agentId || c.agents[1] === agentId) {
      return c.file
    }
  }
  return null
}

export function ToolOverlay({
  officeState,
  agents,
  agentTools,
  agentStats,
  subagentCharacters,
  collaborations,
  containerRef,
  zoom,
  panRef,
  onCloseAgent,
  isLivestreamMode,
  workspaceName,
  agentNames,
  agentSessionIds,
  agentPrUrls,
  agentTexts,
}: ToolOverlayProps) {
  const [, setTick] = useState(0)
  useEffect(() => {
    let rafId = 0
    const tick = () => {
      setTick((n) => n + 1)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [])

  const el = containerRef.current
  if (!el) return null
  const rect = el.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const canvasW = Math.round(rect.width * dpr)
  const canvasH = Math.round(rect.height * dpr)
  const layout = officeState.getLayout()
  const mapW = layout.cols * TILE_SIZE * zoom
  const mapH = layout.rows * TILE_SIZE * zoom
  const deviceOffsetX = Math.floor((canvasW - mapW) / 2) + Math.round(panRef.current.x)
  const deviceOffsetY = Math.floor((canvasH - mapH) / 2) + Math.round(panRef.current.y)

  const selectedId = officeState.selectedAgentId
  const hoveredId = officeState.hoveredAgentId

  // All character IDs
  const allIds = [...agents, ...subagentCharacters.map((s) => s.id)]

  return (
    <>
      {allIds.map((id) => {
        const ch = officeState.characters.get(id)
        if (!ch) return null

        const isSelected = selectedId === id
        const isHovered = hoveredId === id
        const isSub = ch.isSubagent

        // Only show for hovered or selected agents (or all in livestream mode)
        if (!isSelected && !isHovered && !isLivestreamMode) return null

        // Position above character — sub-agents are smaller so the overlay offset is reduced
        const vertOffset = isSub ? TOOL_OVERLAY_VERTICAL_OFFSET * SUBAGENT_SCALE : TOOL_OVERLAY_VERTICAL_OFFSET
        const sittingOffset = ch.state === CharacterState.TYPE ? (isSub ? CHARACTER_SITTING_OFFSET_PX * SUBAGENT_SCALE : CHARACTER_SITTING_OFFSET_PX) : 0
        const screenX = (deviceOffsetX + ch.x * zoom) / dpr
        const screenY = (deviceOffsetY + (ch.y + sittingOffset - vertOffset) * zoom) / dpr

        // Check for question
        const needsAttn = !isSub && needsAttention(id, agentTools)

        // Get activity text
        const subHasPermission = isSub && ch.bubbleType === 'permission'
        let activityText: string
        let isIdleLabel = false
        if (isSub) {
          if (subHasPermission) {
            activityText = 'Needs approval'
          } else {
            const sub = subagentCharacters.find((s) => s.id === id)
            activityText = sub ? sub.label : 'Subtask'
          }
        } else {
          activityText = getActivityText(id, agentTools, agentTexts, ch.isActive)
          if (activityText === 'Idle' && isLivestreamMode) {
            const name = agentNames[id] || workspaceName
            if (name) {
              activityText = `(${name})`
              isIdleLabel = true
            }
          }
        }

        // Determine dot color
        const tools = agentTools[id]
        const hasPermission = subHasPermission || tools?.some((t) => t.permissionWait && !t.done)
        const hasActiveTools = tools?.some((t) => !t.done)
        const isActive = ch.isActive

        let dotColor: string | null = null
        if (needsAttn) {
          dotColor = 'var(--pixel-status-permission)'
        } else if (hasPermission) {
          dotColor = 'var(--pixel-status-permission)'
        } else if (isActive && hasActiveTools) {
          dotColor = 'var(--pixel-status-active)'
        }

        // Stats for this agent (only for non-sub-agents)
        const stats = !isSub ? agentStats[id] : undefined
        // Check if this agent is collaborating with another
        const collabFile = !isSub ? getCollaborationFile(id, collaborations) : null

        return (
          <div
            key={id}
            style={{
              position: 'absolute',
              left: screenX,
              top: screenY - 24,
              transform: 'translateX(-50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              pointerEvents: isSelected ? 'auto' : 'none',
              zIndex: isSelected ? 'var(--pixel-overlay-selected-z)' : 'var(--pixel-overlay-z)',
            }}
          >
            {/* Big question mark for AskUserQuestion */}
            {needsAttn && (
              <div
                style={{
                  fontSize: '36px',
                  fontWeight: 'bold',
                  color: 'var(--pixel-status-permission)',
                  textShadow: '2px 2px 0px #0a0a14',
                  lineHeight: 1,
                  marginBottom: 2,
                  animation: 'pixel-agents-pulse 1.5s ease-in-out infinite',
                }}
              >
                ?
              </div>
            )}

            {/* Activity label (always shown for hovered/selected/livestream) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                background: 'var(--pixel-bg)',
                border: isSelected
                  ? '2px solid var(--pixel-border-light)'
                  : '2px solid var(--pixel-border)',
                borderRadius: 0,
                padding: '3px 8px',
                boxShadow: 'var(--pixel-shadow)',
                whiteSpace: 'nowrap',
                maxWidth: 220,
              }}
            >
              {dotColor && !needsAttn && (
                <span
                  className={isActive && !hasPermission ? 'pixel-agents-pulse' : undefined}
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: dotColor,
                    flexShrink: 0,
                  }}
                />
              )}
              <span
                style={{
                  fontSize: isSub ? '20px' : '22px',
                  fontStyle: isSub || isIdleLabel ? 'italic' : undefined,
                  color: isIdleLabel ? 'var(--pixel-text-dim)' : 'var(--vscode-foreground)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {activityText}
              </span>
            </div>

            {/* Expanded info card (only for selected non-sub agents) */}
            {isSelected && !isSub && (
              <AgentInfoCard
                id={id}
                ch={ch}
                agentTools={agentTools}
                agentNames={agentNames}
                agentSessionIds={agentSessionIds}
                agentPrUrls={agentPrUrls}
                agentTexts={agentTexts}
                subagentCharacters={subagentCharacters}
                workspaceName={workspaceName}
                onCloseAgent={onCloseAgent}
              />
            )}
            {isSelected && stats && <StatsCard stats={stats} />}
            {collabFile && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  marginTop: 2,
                  background: 'var(--pixel-collab-bg)',
                  border: '2px solid var(--pixel-collab-border)',
                  borderRadius: 0,
                  padding: '2px 6px',
                  boxShadow: 'var(--pixel-shadow)',
                  whiteSpace: 'nowrap',
                  maxWidth: 180,
                }}
              >
                <span
                  style={{
                    fontSize: '18px',
                    color: 'var(--pixel-collab-icon)',
                    flexShrink: 0,
                    lineHeight: 1,
                  }}
                >
                  {'//'}
                </span>
                <span
                  style={{
                    fontSize: '18px',
                    color: 'var(--pixel-collab-text)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {collabFile}
                </span>
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}
