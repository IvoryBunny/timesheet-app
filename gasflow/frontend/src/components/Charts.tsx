import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CompareResponse, NetworkTopology, OptimiseResponse } from "../types";

interface ChartsProps {
  network: NetworkTopology;
  activeRun: OptimiseResponse | null;
  selectedYear: number;
  comparison: CompareResponse | null;
}

export const Charts: React.FC<ChartsProps> = ({
  network,
  activeRun,
  selectedYear,
  comparison,
}) => {
  if (!activeRun || !activeRun.is_optimal) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        Charts will populate once the LP optimisation reaches an optimal solution.
      </div>
    );
  }

  const years = network.years;

  // 1. Supply & Demand by Year (TJ/day)
  const supplyDemandData = years.map((y) => {
    const yr = activeRun.years[String(y)];
    return {
      year: String(y),
      "Surat/Bowen": Math.round(yr.supply.surat_bowen?.production ?? 0),
      Gippsland: Math.round(yr.supply.gippsland?.production ?? 0),
      Cooper: Math.round(yr.supply.cooper?.production ?? 0),
      Otway: Math.round(yr.supply.otway?.production ?? 0),
      "Total Demand": Math.round(yr.total_demand_tj_d),
      Unserved: Math.round(yr.total_unserved_tj_d),
    };
  });

  // 2. System Cost by Year (AUD Billions)
  const costData = years.map((y) => {
    const c = activeRun.years[String(y)].costs;
    return {
      year: String(y),
      Production: Number((c.production_aud / 1e9).toFixed(2)),
      Transport: Number((c.transport_aud / 1e9).toFixed(2)),
      Storage: Number((c.storage_aud / 1e9).toFixed(3)),
      "Unserved Penalty": Number((c.unserved_aud / 1e9).toFixed(2)),
    };
  });

  // 3. Pipeline Utilisation in selectedYear (major trunk pipelines)
  const yrRes = activeRun.years[String(selectedYear)];
  const pipeUtilData = network.pipelines
    .filter((p) => p.is_major)
    .map((p) => {
      const flow = yrRes?.pipelines[p.id];
      const pct = flow ? Number((flow.utilisation * 100).toFixed(1)) : 0;
      return {
        id: p.id,
        name: p.short_name,
        utilisation: pct,
        volume: flow ? Math.round(flow.volume) : 0,
        capacity: flow ? Math.round(flow.capacity) : 0,
      };
    })
    .sort((a, b) => b.utilisation - a.utilisation);

  // 4. Base vs Active Scenario Comparison by Year (or Iona Storage Inventory if viewing Base Case)
  const isComparing =
    comparison && comparison.base_run_id !== comparison.scenario_run_id;

  const compareChartData = isComparing
    ? comparison.years.map((yc) => ({
        year: String(yc.year),
        "Base Case ($B)": Number((yc.base_cost_aud / 1e9).toFixed(2)),
        "Active Scenario ($B)": Number((yc.scenario_cost_aud / 1e9).toFixed(2)),
      }))
    : years.map((y) => {
        const st = activeRun.years[String(y)].storage.iona;
        return {
          year: String(y),
          "End Inventory (TJ)": Math.round(st?.end_inventory ?? 0),
          "Min Bound (TJ)": Math.round(st?.min_inventory ?? 0),
        };
      });

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Chart 1: Supply & Demand by Year */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Supply Dispatch &amp; Demand by Year
          </h3>
          <span className="font-mono text-[11px] text-slate-500">TJ/day</span>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={supplyDemandData} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#475569" }} />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  borderColor: "#E2E8F0",
                  borderRadius: 6,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Surat/Bowen" stackId="sup" fill="#0F766E" />
              <Bar dataKey="Gippsland" stackId="sup" fill="#0D9488" />
              <Bar dataKey="Cooper" stackId="sup" fill="#38BDF8" />
              <Bar dataKey="Otway" stackId="sup" fill="#64748B" />
              <Bar dataKey="Unserved" stackId="sup" fill="#DC2626" />
              <Bar dataKey="Total Demand" fill="#1E293B" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: System Cost by Year */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Annual System Cost Breakdown
          </h3>
          <span className="font-mono text-[11px] text-slate-500">AUD Billions</span>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={costData} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#475569" }} />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} unit="B" />
              <Tooltip
                formatter={(val: number) => [`$${val.toFixed(2)}B`, ""]}
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  borderColor: "#E2E8F0",
                  borderRadius: 6,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Production" stackId="cost" fill="#1E293B" />
              <Bar dataKey="Transport" stackId="cost" fill="#0D9488" />
              <Bar dataKey="Storage" stackId="cost" fill="#0369A1" />
              <Bar dataKey="Unserved Penalty" stackId="cost" fill="#DC2626" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 3: Pipeline Utilisation */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Pipeline Utilisation ({selectedYear})
          </h3>
          <span className="font-mono text-[11px] text-slate-500">% of effective capacity</span>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={pipeUtilData}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis type="number" domain={[0, 105]} unit="%" tick={{ fontSize: 11, fill: "#475569" }} />
              <YAxis
                type="category"
                dataKey="name"
                width={72}
                interval={0}
                tick={{ fontSize: 11, fill: "#0F172A" }}
              />
              <Tooltip
                formatter={(val: number, _name, item) => [
                  `${val}% (${item.payload.volume}/${item.payload.capacity} TJ/d)`,
                  "Utilisation",
                ]}
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  borderColor: "#E2E8F0",
                  borderRadius: 6,
                  fontSize: 12,
                }}
              />
              <ReferenceLine x={80} stroke="#D97706" strokeDasharray="3 3" />
              <ReferenceLine x={95} stroke="#DC2626" strokeDasharray="3 3" />
              <Bar dataKey="utilisation" radius={[0, 3, 3, 0]}>
                {pipeUtilData.map((entry) => (
                  <Cell
                    key={entry.id}
                    fill={
                      entry.utilisation >= 95
                        ? "#DC2626"
                        : entry.utilisation >= 80
                          ? "#D97706"
                          : entry.utilisation < 0.5
                            ? "#94A3B8"
                            : "#0D9488"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 4: Base vs Scenario Cost Comparison OR Iona Storage Trajectory */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            {isComparing
              ? "Base vs. Active Scenario Annual Cost"
              : "Iona Storage End-of-Year Inventory"}
          </h3>
          <span className="font-mono text-[11px] text-slate-500">
            {isComparing ? "AUD Billions" : "TJ (max 26,000 TJ)"}
          </span>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {isComparing ? (
              <BarChart data={compareChartData} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#475569" }} />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} unit="B" />
                <Tooltip
                  formatter={(val: number) => [`$${val.toFixed(2)}B`, ""]}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2E8F0",
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Base Case ($B)" fill="#94A3B8" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Active Scenario ($B)" fill="#0D9488" radius={[3, 3, 0, 0]} />
              </BarChart>
            ) : (
              <BarChart data={compareChartData} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#475569" }} />
                <YAxis domain={[0, 28000]} tick={{ fontSize: 11, fill: "#475569" }} />
                <Tooltip
                  formatter={(val: number) => [`${val.toLocaleString()} TJ`, ""]}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E2E8F0",
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine
                  y={6000}
                  stroke="#D97706"
                  strokeDasharray="3 3"
                  label={{ value: "Min Terminal (6,000 TJ)", position: "insideTopRight", fontSize: 10, fill: "#B45309" }}
                />
                <Bar dataKey="End Inventory (TJ)" fill="#0369A1" radius={[3, 3, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
};
