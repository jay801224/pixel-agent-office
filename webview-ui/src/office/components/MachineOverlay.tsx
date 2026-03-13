import { useState, useEffect } from 'react'
import type { OfficeState } from '../engine/officeState.js'
import type { AgentStatsData, HistoricalStatsData } from '../../hooks/useExtensionMessages.js'
import { TILE_SIZE, CharacterState } from '../types.js'
import {
  STATS_CARD_FONT_SIZE,
  STATS_LABEL_COLOR,
  STATS_VALUE_COLOR,
  BREAK_COFFEE_NAMES,
} from '../../constants.js'
import { getCatalogEntry, getAssetName } from '../layout/furnitureCatalog.js'

interface MachineOverlayProps {
  officeState: OfficeState
  agentStats: Record<number, AgentStatsData>
  historicalStats: HistoricalStatsData | null
  containerRef: React.RefObject<HTMLDivElement | null>
  zoom: number
  panRef: React.RefObject<{ x: number; y: number }>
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

/** Merge historical stats with live agent stats. Historical is the base; live adds on top. */
function computeMergedStats(
  agentStats: Record<number, AgentStatsData>,
  historicalStats: HistoricalStatsData | null,
): {
  totalTools: number
  totalTurns: number
  sessionCount: number
  liveAgentCount: number
  topTools: Array<{ name: string; count: number }>
} {
  // Start with historical data
  const toolCounts: Record<string, number> = {}
  let totalTools = 0
  let totalTurns = 0
  let sessionCount = 0

  if (historicalStats) {
    totalTurns = historicalStats.stats.turnsCompleted
    sessionCount = historicalStats.sessionCount
    for (const [tool, count] of Object.entries(historicalStats.stats.toolCounts)) {
      toolCounts[tool] = count
      totalTools += count
    }
  }

  // Add live agent stats (these overlap with historical for currently-running sessions,
  // but historical only contains data from file startup so live adds incremental progress)
  let liveAgentCount = 0
  for (const stats of Object.values(agentStats)) {
    liveAgentCount++
    totalTurns += stats.turnsCompleted
    for (const [tool, count] of Object.entries(stats.toolCounts)) {
      totalTools += count
      toolCounts[tool] = (toolCounts[tool] || 0) + count
    }
  }

  const topTools = Object.entries(toolCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }))

  return { totalTools, totalTurns, sessionCount, liveAgentCount, topTools }
}

/** Count how many agents are currently on break at any machine */
function countAgentsOnBreak(officeState: OfficeState): number {
  let count = 0
  for (const ch of officeState.characters.values()) {
    if (ch.state === CharacterState.BREAK) count++
  }
  return count
}

/** Count visitors at a specific machine (characters currently there or walking to it) */
function countVisitorsAtMachine(officeState: OfficeState, machineUid: string): number {
  let count = 0
  for (const ch of officeState.characters.values()) {
    if (ch.breakTargetUid === machineUid) count++
  }
  return count
}

export function MachineOverlay({
  officeState,
  agentStats,
  historicalStats,
  containerRef,
  zoom,
  panRef,
}: MachineOverlayProps) {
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

  const hoveredTile = officeState.hoveredTile
  if (!hoveredTile) return null

  // Find if the hovered tile belongs to a break machine's footprint
  const layout = officeState.getLayout()
  let hoveredMachine: { uid: string; col: number; row: number; label: string; isCoffee: boolean } | null = null

  for (const item of layout.furniture) {
    const entry = getCatalogEntry(item.type)
    if (!entry) continue
    const assetName = getAssetName(item.type)
    if (!assetName) continue
    if (assetName !== 'VENDING_MACHINE' && assetName !== 'COFFEE_MACHINE') continue

    // Check if hovered tile is within this furniture's footprint
    const inFootprint =
      hoveredTile.col >= item.col &&
      hoveredTile.col < item.col + entry.footprintW &&
      hoveredTile.row >= item.row &&
      hoveredTile.row < item.row + entry.footprintH

    if (inFootprint) {
      hoveredMachine = {
        uid: item.uid,
        col: item.col,
        row: item.row,
        label: entry.label,
        isCoffee: BREAK_COFFEE_NAMES.has(assetName),
      }
      break
    }
  }

  if (!hoveredMachine) return null

  // Don't show machine overlay when a character is selected (avoid clutter)
  if (officeState.selectedAgentId !== null) return null

  const rect = el.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const canvasW = Math.round(rect.width * dpr)
  const canvasH = Math.round(rect.height * dpr)
  const mapW = layout.cols * TILE_SIZE * zoom
  const mapH = layout.rows * TILE_SIZE * zoom
  const deviceOffsetX = Math.floor((canvasW - mapW) / 2) + Math.round(panRef.current.x)
  const deviceOffsetY = Math.floor((canvasH - mapH) / 2) + Math.round(panRef.current.y)

  const entry = getCatalogEntry(
    layout.furniture.find((f) => f.uid === hoveredMachine!.uid)?.type || '',
  )
  const footprintW = entry?.footprintW || 1
  // Position above the machine sprite
  const machineCenterX = (hoveredMachine.col + footprintW / 2) * TILE_SIZE
  const screenX = (deviceOffsetX + machineCenterX * zoom) / dpr
  const screenY = (deviceOffsetY + hoveredMachine.row * TILE_SIZE * zoom) / dpr - 8

  const merged = computeMergedStats(agentStats, historicalStats)
  const visitorsHere = countVisitorsAtMachine(officeState, hoveredMachine.uid)
  const totalOnBreak = countAgentsOnBreak(officeState)
  const hasData = merged.totalTools > 0 || merged.totalTurns > 0

  return (
    <div
      style={{
        position: 'absolute',
        left: screenX,
        top: screenY,
        transform: 'translateX(-50%) translateY(-100%)',
        pointerEvents: 'none',
        zIndex: 'var(--pixel-overlay-z)',
      }}
    >
      <div
        style={{
          background: 'var(--pixel-bg)',
          border: '2px solid var(--pixel-border)',
          borderRadius: 0,
          padding: '6px 10px',
          boxShadow: 'var(--pixel-shadow)',
          minWidth: 180,
          maxWidth: 240,
        }}
      >
        {/* Header */}
        <div
          style={{
            fontSize: '22px',
            fontWeight: 'bold',
            color: 'var(--vscode-foreground)',
            marginBottom: 4,
            textAlign: 'center',
          }}
        >
          {hoveredMachine.label}
        </div>

        <div style={{ borderTop: '1px solid var(--pixel-border)', paddingTop: 4 }}>
          {/* Usage bar */}
          {hasData && (
            <>
              <div style={{ ...statRowStyle, marginBottom: 2 }}>
                <span style={statLabelStyle}>
                  {hoveredMachine.isCoffee ? 'Energy Level' : 'Usage'}
                </span>
              </div>
              <div
                style={{
                  width: '100%',
                  height: 6,
                  background: '#1a1a2e',
                  border: '1px solid #333',
                  marginBottom: 6,
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, (merged.totalTurns / Math.max(1, Math.max(merged.sessionCount, 1) * 20)) * 100)}%`,
                    height: '100%',
                    background: hoveredMachine.isCoffee ? '#f39c12' : '#3d9970',
                    transition: 'width 0.3s',
                  }}
                />
              </div>
            </>
          )}

          <div style={statRowStyle}>
            <span style={statLabelStyle}>Total tools</span>
            <span style={statValueStyle}>{merged.totalTools.toLocaleString()}</span>
          </div>
          <div style={statRowStyle}>
            <span style={statLabelStyle}>Total turns</span>
            <span style={statValueStyle}>{merged.totalTurns.toLocaleString()}</span>
          </div>
          <div style={statRowStyle}>
            <span style={statLabelStyle}>Sessions (7d)</span>
            <span style={statValueStyle}>{merged.sessionCount}</span>
          </div>
          {merged.liveAgentCount > 0 && (
            <div style={statRowStyle}>
              <span style={statLabelStyle}>Live agents</span>
              <span style={statValueStyle}>{merged.liveAgentCount}</span>
            </div>
          )}
          {totalOnBreak > 0 && (
            <div style={statRowStyle}>
              <span style={statLabelStyle}>On break</span>
              <span style={statValueStyle}>{totalOnBreak}</span>
            </div>
          )}
          {visitorsHere > 0 && (
            <div style={statRowStyle}>
              <span style={statLabelStyle}>Visitors here</span>
              <span style={statValueStyle}>{visitorsHere}</span>
            </div>
          )}

          {/* Top tools breakdown */}
          {merged.topTools.length > 0 && (
            <div
              style={{
                borderTop: '1px solid var(--pixel-border)',
                paddingTop: 4,
                marginTop: 4,
              }}
            >
              <div style={{ ...statLabelStyle, marginBottom: 2 }}>
                {hoveredMachine.isCoffee ? 'Recent Activity' : 'Top Tools'}
              </div>
              {merged.topTools.map((t) => (
                <div key={t.name} style={statRowStyle}>
                  <span style={{ ...statLabelStyle, fontSize: '18px' }}>{t.name}</span>
                  <span style={{ ...statValueStyle, fontSize: '18px' }}>{t.count.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}

          {!hasData && (
            <div style={{ ...statLabelStyle, textAlign: 'center', padding: '4px 0' }}>
              No session data yet
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
