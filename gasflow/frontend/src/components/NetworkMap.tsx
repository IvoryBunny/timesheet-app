import React, { useMemo, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import type {
  NetworkTopology,
  NodeSpec,
  PipelineFlowResult,
  PipelineTopology,
  YearResult,
} from "../types";

interface NetworkMapProps {
  network: NetworkTopology;
  yearResult: YearResult | null;
  selectedYear: number;
}

// Custom label offsets for each node to ensure zero overlap at all viewport sizes
const NODE_LABEL_OFFSETS: Record<string, { dx: number; dy: number; anchor: "start" | "middle" | "end" }> = {
  surat_bowen: { dx: -14, dy: -12, anchor: "end" },
  gladstone_lng: { dx: 14, dy: -6, anchor: "start" },
  wallumbilla: { dx: -16, dy: -10, anchor: "end" },
  brisbane: { dx: 14, dy: 4, anchor: "start" },
  cooper: { dx: -14, dy: -6, anchor: "end" },
  moomba: { dx: -16, dy: 4, anchor: "end" },
  sydney: { dx: 15, dy: 4, anchor: "start" },
  adelaide: { dx: -15, dy: 4, anchor: "end" },
  iona: { dx: 0, dy: -16, anchor: "middle" },
  otway: { dx: -12, dy: 18, anchor: "end" },
  melbourne: { dx: 0, dy: 24, anchor: "middle" },
  gippsland: { dx: 14, dy: 14, anchor: "start" },
  hobart: { dx: 14, dy: 5, anchor: "start" },
};

// Custom midpoint offsets for pipeline badges so none overlap nodes or each other
const PIPE_LABEL_OFFSETS: Record<string, { dx: number; dy: number }> = {
  surat_wall: { dx: -36, dy: -4 },
  wall_gladstone: { dx: 24, dy: 10 },
  rbp: { dx: 6, dy: -15 },
  swqp: { dx: -4, dy: -17 },
  cooper_moomba: { dx: -44, dy: 2 },
  msp: { dx: 6, dy: -16 },
  map: { dx: -34, dy: -4 },
  egp: { dx: 36, dy: 4 },
  longford_melb: { dx: 4, dy: -16 },
  swp_vic: { dx: 2, dy: -14 },
  otway_iona: { dx: -36, dy: 10 },
  sea_gas: { dx: -26, dy: 16 },
  tgp: { dx: 34, dy: 4 },
};

function getPipeColor(flow: PipelineFlowResult | undefined): string {
  if (!flow || flow.direction === "inactive" || flow.volume < 0.5) {
    return "#94A3B8"; // Slate grey for inactive
  }
  if (flow.utilisation >= 0.95) return "#DC2626"; // Red critical bottleneck
  if (flow.utilisation >= 0.80) return "#D97706"; // Amber congestion
  return "#0D9488"; // Teal normal flow
}

function getPipeWidth(flow: PipelineFlowResult | undefined): number {
  if (!flow || flow.volume < 0.5) return 2.2;
  // Smooth sqrt scale: 50 TJ/d -> 3.0px, 350 TJ/d -> 5.4px, 3300 TJ/d -> 9.0px
  return Math.max(2.6, Math.min(9.5, 1.8 + Math.sqrt(flow.volume) * 0.14));
}

export const NetworkMap: React.FC<NetworkMapProps> = ({
  network,
  yearResult,
  selectedYear,
}) => {
  const [hoveredPipeId, setHoveredPipeId] = useState<string | null>(null);
  const [selectedPipeId, setSelectedPipeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const nodeMap = useMemo(() => {
    const m = new Map<string, NodeSpec>();
    network.nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [network.nodes]);

  const pipeMap = useMemo(() => {
    const m = new Map<string, PipelineTopology>();
    network.pipelines.forEach((p) => m.set(p.id, p));
    return m;
  }, [network.pipelines]);

  const inspectedPipeId = selectedPipeId ?? hoveredPipeId;
  const inspectedPipe = inspectedPipeId ? pipeMap.get(inspectedPipeId) ?? null : null;
  const inspectedPipeFlow =
    inspectedPipeId && yearResult ? yearResult.pipelines[inspectedPipeId] ?? null : null;

  const inspectedNode =
    !selectedPipeId && selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  const renderNodeShape = (node: NodeSpec, isSelected: boolean) => {
    const stroke = isSelected ? "#0F172A" : "#FFFFFF";
    const strokeW = isSelected ? 2.5 : 1.8;

    switch (node.type) {
      case "basin": {
        // Triangle
        const r = 9.5;
        const pts = `${node.x},${node.y - r} ${node.x - r * 0.92},${node.y + r * 0.78} ${node.x + r * 0.92},${node.y + r * 0.78}`;
        return (
          <polygon
            points={pts}
            fill="#0F766E"
            stroke={stroke}
            strokeWidth={strokeW}
            className="transition-transform"
          />
        );
      }
      case "hub": {
        // Diamond
        const r = 9.5;
        const pts = `${node.x},${node.y - r} ${node.x + r},${node.y} ${node.x},${node.y + r} ${node.x - r},${node.y}`;
        return (
          <polygon
            points={pts}
            fill="#1E293B"
            stroke={stroke}
            strokeWidth={strokeW}
          />
        );
      }
      case "storage": {
        // Square
        const s = 15;
        return (
          <rect
            x={node.x - s / 2}
            y={node.y - s / 2}
            width={s}
            height={s}
            rx={2.5}
            fill="#0369A1"
            stroke={stroke}
            strokeWidth={strokeW}
          />
        );
      }
      case "demand":
      default: {
        // Circle (highlight ring if unserved demand > 0)
        const demRes = yearResult?.demand[node.id];
        const hasUnserved = demRes && demRes.unserved > 0.1;
        return (
          <g>
            {hasUnserved && (
              <circle
                cx={node.x}
                cy={node.y}
                r={13}
                fill="none"
                stroke="#DC2626"
                strokeWidth={2}
                strokeDasharray="3 2"
              />
            )}
            <circle
              cx={node.x}
              cy={node.y}
              r={8}
              fill={hasUnserved ? "#DC2626" : "#334155"}
              stroke={stroke}
              strokeWidth={strokeW}
            />
          </g>
        );
      }
    }
  };

  return (
    <div className="relative flex flex-col rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* Top bar inside map card */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            East Coast Transmission Network — {selectedYear}
          </h2>
          <p className="text-xs text-slate-500">
            Click or hover any pipeline or node to inspect optimised flows, direction, and capacity.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0D9488]" />
            &le;80%
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
            80–95%
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" />
            &gt;95%
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" />
            Inactive
          </span>
        </div>
      </div>

      {/* Interactive SVG Map */}
      <div className="relative w-full overflow-hidden bg-[#F5F7F9]">
        <svg
          viewBox="0 0 720 690"
          className="h-auto max-h-[640px] w-full select-none"
          role="img"
          aria-label="Simplified Australian East Coast Gas Transmission Network Map"
          onClick={() => {
            setSelectedPipeId(null);
            setSelectedNodeId(null);
          }}
        >
          {/* Simplified Eastern Australia Mainland Silhouette */}
          <path
            d="M 110 60 L 505 60 L 560 95 L 605 145 L 635 225 L 632 290 L 602 360 L 570 435 L 545 505 L 525 562 L 455 572 L 415 558 L 365 570 L 295 576 L 235 540 L 185 485 L 155 460 L 130 430 L 110 420 Z"
            fill="#FAF8F4"
            stroke="#CBD5E1"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />

          {/* Subtle State Boundaries (QLD / NSW / SA / VIC) */}
          {/* QLD-NSW border */}
          <path
            d="M 270 295 L 622 295"
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={1.1}
            strokeDasharray="4 4"
          />
          {/* SA-QLD/NSW/VIC border */}
          <path
            d="M 270 110 L 270 555"
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={1.1}
            strokeDasharray="4 4"
          />
          {/* NSW-VIC border (Murray River simplified) */}
          <path
            d="M 270 465 L 395 485 L 542 505"
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={1.1}
            strokeDasharray="4 4"
          />

          {/* Tasmania Silhouette */}
          <path
            d="M 408 615 L 478 615 L 486 648 L 462 678 L 424 676 L 402 645 Z"
            fill="#FAF8F4"
            stroke="#CBD5E1"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />

          {/* Subtle State Watermark Labels */}
          <text x="350" y="105" className="fill-slate-300 text-[18px] font-semibold tracking-[0.22em]">
            QLD
          </text>
          <text x="155" y="345" className="fill-slate-300 text-[18px] font-semibold tracking-[0.22em]">
            SA
          </text>
          <text x="370" y="425" className="fill-slate-300 text-[18px] font-semibold tracking-[0.22em]">
            NSW
          </text>
          <text x="355" y="542" className="fill-slate-300 text-[13px] font-semibold tracking-[0.2em]">
            VIC
          </text>
          <text x="505" y="672" className="fill-slate-300 text-[13px] font-semibold tracking-[0.2em]">
            TAS
          </text>

          {/* Pipelines */}
          {network.pipelines.map((pipe) => {
            const fromNode = nodeMap.get(pipe.from_node);
            const toNode = nodeMap.get(pipe.to_node);
            if (!fromNode || !toNode) return null;

            const flow = yearResult?.pipelines[pipe.id];
            const color = getPipeColor(flow);
            const width = getPipeWidth(flow);
            const isHovered = hoveredPipeId === pipe.id;
            const isSelected = selectedPipeId === pipe.id;

            // Actual flow endpoints (swap when direction === 'backward')
            const isReversed = flow?.direction === "backward";
            const sx = isReversed ? toNode.x : fromNode.x;
            const sy = isReversed ? toNode.y : fromNode.y;
            const ex = isReversed ? fromNode.x : toNode.x;
            const ey = isReversed ? fromNode.y : toNode.y;

            const dx = ex - sx;
            const dy = ey - sy;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;

            // Midpoint for directional chevron arrow
            const mx = (sx + ex) / 2;
            const my = (sy + ey) / 2;
            const arrowSize = Math.max(5.5, width * 0.95);
            const tipX = mx + ux * (arrowSize * 0.65);
            const tipY = my + uy * (arrowSize * 0.65);
            const baseX = mx - ux * (arrowSize * 0.65);
            const baseY = my - uy * (arrowSize * 0.65);
            const perpX = -uy * (arrowSize * 0.65);
            const perpY = ux * (arrowSize * 0.65);

            const isActive = flow && flow.direction !== "inactive" && flow.volume >= 0.5;
            const labelOffset = PIPE_LABEL_OFFSETS[pipe.id] ?? { dx: 0, dy: -14 };
            const lx = (fromNode.x + toNode.x) / 2 + labelOffset.dx;
            const ly = (fromNode.y + toNode.y) / 2 + labelOffset.dy;

            const labelText = flow
              ? `${pipe.short_name} · ${flow.volume.toFixed(0)}`
              : pipe.short_name;
            const pillW = Math.max(58, labelText.length * 5.9 + 12);

            return (
              <g
                key={pipe.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredPipeId(pipe.id)}
                onMouseLeave={() => setHoveredPipeId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNodeId(null);
                  setSelectedPipeId((prev) => (prev === pipe.id ? null : pipe.id));
                }}
              >
                {/* Wide invisible hit target for easy hover/click */}
                <line
                  x1={fromNode.x}
                  y1={fromNode.y}
                  x2={toNode.x}
                  y2={toNode.y}
                  stroke="transparent"
                  strokeWidth={18}
                />

                {/* Dashed expansion overlay when expansion is planned or active */}
                {flow?.expansion_planned && (
                  <line
                    x1={fromNode.x}
                    y1={fromNode.y}
                    x2={toNode.x}
                    y2={toNode.y}
                    stroke={flow.expansion_active ? "#0F766E" : "#64748B"}
                    strokeWidth={width + 6}
                    strokeDasharray="6 4"
                    strokeOpacity={flow.expansion_active ? 0.35 : 0.28}
                    strokeLinecap="round"
                  />
                )}

                {/* Selection / hover halo */}
                {(isHovered || isSelected) && (
                  <line
                    x1={fromNode.x}
                    y1={fromNode.y}
                    x2={toNode.x}
                    y2={toNode.y}
                    stroke="#0F172A"
                    strokeWidth={width + 4}
                    strokeOpacity={0.18}
                    strokeLinecap="round"
                  />
                )}

                {/* Main pipeline line */}
                <line
                  x1={sx}
                  y1={sy}
                  x2={ex}
                  y2={ey}
                  stroke={color}
                  strokeWidth={width}
                  strokeLinecap="round"
                  strokeOpacity={isActive ? 0.92 : 0.55}
                />

                {/* Subtle directional flow animation */}
                {isActive && (
                  <line
                    x1={sx}
                    y1={sy}
                    x2={ex}
                    y2={ey}
                    stroke="#FFFFFF"
                    strokeWidth={Math.max(1.2, width * 0.32)}
                    strokeOpacity={0.55}
                    className={
                      flow.utilisation >= 0.95 ? "flow-animated-fast" : "flow-animated"
                    }
                  />
                )}

                {/* Directional arrowhead matching actual optimised flow direction */}
                {isActive && (
                  <polygon
                    points={`${tipX},${tipY} ${baseX + perpX},${baseY + perpY} ${baseX - perpX},${baseY - perpY}`}
                    fill={color}
                    stroke="#FFFFFF"
                    strokeWidth={1}
                  />
                )}

                {/* Non-overlapping pipeline label pill (always shown for major pipelines, or on hover/select) */}
                {(pipe.is_major || isHovered || isSelected) && (
                  <g transform={`translate(${lx}, ${ly})`}>
                    <rect
                      x={-pillW / 2}
                      y={-9}
                      width={pillW}
                      height={18}
                      rx={4}
                      fill="#FFFFFF"
                      fillOpacity={0.93}
                      stroke={
                        flow && flow.utilisation >= 0.95
                          ? "#FCA5A5"
                          : flow && flow.utilisation >= 0.8
                            ? "#FCD34D"
                            : "#E2E8F0"
                      }
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={3.5}
                      textAnchor="middle"
                      className="font-mono text-[9.5px] font-semibold"
                      fill={
                        flow && flow.utilisation >= 0.95
                          ? "#B91C1C"
                          : flow && flow.utilisation >= 0.8
                            ? "#B45309"
                            : "#0F172A"
                      }
                    >
                      {labelText}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {network.nodes.map((node) => {
            const offset = NODE_LABEL_OFFSETS[node.id] ?? { dx: 12, dy: 4, anchor: "start" };
            const isSelected = selectedNodeId === node.id;
            return (
              <g
                key={node.id}
                className="cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedPipeId(null);
                  setSelectedNodeId((prev) => (prev === node.id ? null : node.id));
                }}
              >
                {renderNodeShape(node, isSelected)}
                <text
                  x={node.x + offset.dx}
                  y={node.y + offset.dy}
                  textAnchor={offset.anchor}
                  className="text-[11px] font-semibold"
                  fill="#0F172A"
                  style={{ paintOrder: "stroke", stroke: "#FAF8F4", strokeWidth: 3.2 }}
                >
                  {node.short_name}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Bottom-left compact shape & expansion legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-md border border-slate-200/90 bg-white/95 px-3 py-2 text-[11px] text-slate-600 shadow-sm">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-1">
              <svg width="10" height="10" viewBox="0 0 12 12">
                <polygon points="6,1 1,10 11,10" fill="#0F766E" />
              </svg>
              Basin
            </span>
            <span className="flex items-center gap-1">
              <svg width="10" height="10" viewBox="0 0 12 12">
                <polygon points="6,1 11,6 6,11 1,6" fill="#1E293B" />
              </svg>
              Hub
            </span>
            <span className="flex items-center gap-1">
              <svg width="10" height="10" viewBox="0 0 12 12">
                <circle cx="6" cy="6" r="4.5" fill="#334155" />
              </svg>
              Demand
            </span>
            <span className="flex items-center gap-1">
              <svg width="10" height="10" viewBox="0 0 12 12">
                <rect x="2" y="2" width="8" height="8" rx="1.5" fill="#0369A1" />
              </svg>
              Storage
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block w-4 border-t-2 border-dashed border-teal-700" />
              Expansion
            </span>
          </div>
          <div className="mt-1 text-[10px] text-slate-400">
            Labels show pipeline flow in TJ/day · arrows show optimised direction
          </div>
        </div>

        {/* Floating Pipeline Inspector Card */}
        {inspectedPipe && inspectedPipeFlow && (
          <div className="absolute right-3 top-3 z-10 w-72 rounded-lg border border-slate-200 bg-white p-3.5 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs font-semibold text-teal-700">
                    {inspectedPipe.short_name}
                  </span>
                  {inspectedPipeFlow.direction === "backward" && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      REVERSED
                    </span>
                  )}
                  {inspectedPipeFlow.expansion_active && (
                    <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700">
                      EXPANDED
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-[#0F172A]">{inspectedPipe.name}</h3>
              </div>
              {selectedPipeId && (
                <button
                  type="button"
                  onClick={() => setSelectedPipeId(null)}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
              <span className="font-medium">
                {
                  nodeMap.get(
                    inspectedPipeFlow.direction === "backward"
                      ? inspectedPipe.to_node
                      : inspectedPipe.from_node
                  )?.short_name
                }
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-medium">
                {
                  nodeMap.get(
                    inspectedPipeFlow.direction === "backward"
                      ? inspectedPipe.from_node
                      : inspectedPipe.to_node
                  )?.short_name
                }
              </span>
              <span className="ml-auto text-[11px] capitalize text-slate-400">
                ({inspectedPipeFlow.direction})
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs">
              <div>
                <div className="text-[11px] text-slate-500">Flow Volume</div>
                <div className="font-mono font-semibold text-[#0F172A]">
                  {inspectedPipeFlow.volume.toFixed(1)} TJ/d
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Effective Capacity</div>
                <div className="font-mono font-semibold text-[#0F172A]">
                  {inspectedPipeFlow.capacity.toFixed(0)} TJ/d
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Utilisation</div>
                <div
                  className={`font-mono font-semibold ${
                    inspectedPipeFlow.utilisation >= 0.95
                      ? "text-red-600"
                      : inspectedPipeFlow.utilisation >= 0.8
                        ? "text-amber-600"
                        : "text-teal-700"
                  }`}
                >
                  {(inspectedPipeFlow.utilisation * 100).toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Applied Tariff</div>
                <div className="font-mono font-semibold text-[#0F172A]">
                  ${inspectedPipeFlow.tariff_applied.toFixed(2)}/GJ
                </div>
              </div>
            </div>

            {inspectedPipeFlow.expansion_planned && (
              <div className="mt-2 rounded bg-slate-50 px-2 py-1 text-[11px] text-slate-600">
                Expansion:{" "}
                <span className="font-mono font-medium">
                  +{(inspectedPipeFlow.capacity - inspectedPipeFlow.base_capacity > 0
                    ? inspectedPipeFlow.capacity - inspectedPipeFlow.base_capacity
                    : 0
                  ).toFixed(0)}{" "}
                  TJ/d
                </span>{" "}
                from {inspectedPipeFlow.commissioning_year} (
                {inspectedPipeFlow.expansion_active ? "active" : "pending"})
              </div>
            )}
          </div>
        )}

        {/* Floating Node Inspector Card */}
        {inspectedNode && yearResult && (
          <div className="absolute right-3 top-3 z-10 w-72 rounded-lg border border-slate-200 bg-white p-3.5 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                  {inspectedNode.type} · {inspectedNode.state}
                </span>
                <h3 className="mt-1 text-sm font-semibold text-[#0F172A]">
                  {inspectedNode.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">{inspectedNode.description}</p>

            {/* Basin details */}
            {yearResult.supply[inspectedNode.id] && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500">Production</div>
                  <div className="font-mono font-semibold text-[#0F172A]">
                    {yearResult.supply[inspectedNode.id].production.toFixed(1)} TJ/d
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Max Capacity</div>
                  <div className="font-mono font-semibold text-[#0F172A]">
                    {yearResult.supply[inspectedNode.id].max_production.toFixed(0)} TJ/d
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Unit Cost</div>
                  <div className="font-mono font-semibold text-[#0F172A]">
                    ${yearResult.supply[inspectedNode.id].unit_cost.toFixed(2)}/GJ
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Utilisation</div>
                  <div className="font-mono font-semibold text-teal-700">
                    {(yearResult.supply[inspectedNode.id].utilisation * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            )}

            {/* Demand details */}
            {yearResult.demand[inspectedNode.id] && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500">Demand</div>
                  <div className="font-mono font-semibold text-[#0F172A]">
                    {yearResult.demand[inspectedNode.id].demand.toFixed(1)} TJ/d
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Served</div>
                  <div className="font-mono font-semibold text-teal-700">
                    {yearResult.demand[inspectedNode.id].served.toFixed(1)} TJ/d
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Unserved</div>
                  <div
                    className={`font-mono font-semibold ${
                      yearResult.demand[inspectedNode.id].unserved > 0.1
                        ? "text-red-600"
                        : "text-slate-600"
                    }`}
                  >
                    {yearResult.demand[inspectedNode.id].unserved.toFixed(1)} TJ/d
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Fulfilment</div>
                  <div className="font-mono font-semibold text-[#0F172A]">
                    {yearResult.demand[inspectedNode.id].served_pct.toFixed(1)}%
                  </div>
                </div>
              </div>
            )}

            {/* Storage details */}
            {yearResult.storage[inspectedNode.id] && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500">Injection</div>
                  <div className="font-mono font-semibold text-teal-700">
                    {yearResult.storage[inspectedNode.id].injection.toFixed(1)} TJ/d
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Withdrawal</div>
                  <div className="font-mono font-semibold text-amber-700">
                    {yearResult.storage[inspectedNode.id].withdrawal.toFixed(1)} TJ/d
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">End Inventory</div>
                  <div className="font-mono font-semibold text-[#0F172A]">
                    {yearResult.storage[inspectedNode.id].end_inventory.toLocaleString()} TJ
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Fill Level</div>
                  <div className="font-mono font-semibold text-[#0F172A]">
                    {(yearResult.storage[inspectedNode.id].utilisation * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
