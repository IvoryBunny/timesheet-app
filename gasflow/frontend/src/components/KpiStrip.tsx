import React from "react";
import type { CompareResponse, NetworkTopology, OptimiseResponse } from "../types";

interface KpiStripProps {
  activeRun: OptimiseResponse | null;
  selectedYear: number;
  comparison: CompareResponse | null;
  network: NetworkTopology | null;
}

function formatAud(aud: number): string {
  const sign = aud < 0 ? "-" : "";
  const abs = Math.abs(aud);
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;
}

export const KpiStrip: React.FC<KpiStripProps> = ({
  activeRun,
  selectedYear,
  comparison,
  network,
}) => {
  const kpis = activeRun?.kpis ?? null;
  const yr = activeRun?.years?.[String(selectedYear)] ?? null;

  const pipeName = (id: string | null) => {
    if (!id) return "—";
    const found = network?.pipelines.find((p) => p.id === id);
    return found ? found.short_name : id.toUpperCase();
  };

  // Find selected year's highest-utilisation pipeline
  let yrBottleneckId: string | null = null;
  let yrMaxUtil = 0;
  if (yr) {
    for (const [pid, p] of Object.entries(yr.pipelines)) {
      if (p.utilisation > yrMaxUtil) {
        yrMaxUtil = p.utilisation;
        yrBottleneckId = pid;
      }
    }
  }

  const utilColor =
    yrMaxUtil >= 0.95
      ? "text-red-600"
      : yrMaxUtil >= 0.8
        ? "text-amber-600"
        : "text-teal-700";

  const unservedVal = yr?.total_unserved_tj_d ?? 0;
  const unservedColor = unservedVal > 0.05 ? "text-red-600" : "text-teal-700";

  const isComparingDiff =
    comparison && comparison.base_run_id !== comparison.scenario_run_id;

  return (
    <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      {/* 1. Total System Cost */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total System Cost ({selectedYear})
          </span>
          {isComparingDiff && comparison && (
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                comparison.cost_delta_aud <= 0
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {comparison.cost_delta_aud > 0 ? "+" : ""}
              {formatAud(comparison.cost_delta_aud)} (4y)
            </span>
          )}
        </div>
        <div className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-[#0F172A]">
          {yr ? formatAud(yr.costs.total_aud) : "—"}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          4-yr total:{" "}
          <span className="font-mono font-medium text-slate-700">
            {kpis ? formatAud(kpis.total_system_cost_aud) : "—"}
          </span>{" "}
          AUD
        </div>
      </div>

      {/* 2. Demand Served */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Demand Served ({selectedYear})
          </span>
          {yr && (
            <span className="font-mono text-xs font-medium text-teal-700">
              {((yr.total_served_tj_d / Math.max(yr.total_demand_tj_d, 1e-6)) * 100).toFixed(1)}%
            </span>
          )}
        </div>
        <div className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-[#0F172A]">
          {yr ? `${yr.total_served_tj_d.toFixed(0)} TJ/d` : "—"}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          4-yr served:{" "}
          <span className="font-mono font-medium text-slate-700">
            {kpis ? `${kpis.total_served_pj.toFixed(1)} / ${kpis.total_demand_pj.toFixed(1)} PJ` : "—"}
          </span>
        </div>
      </div>

      {/* 3. Unserved Demand */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Unserved Demand ({selectedYear})
          </span>
          {isComparingDiff && comparison && (
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                comparison.unserved_delta_pj <= 0
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {comparison.unserved_delta_pj > 0 ? "+" : ""}
              {comparison.unserved_delta_pj.toFixed(1)} PJ
            </span>
          )}
        </div>
        <div className={`mt-1.5 font-mono text-2xl font-semibold tracking-tight ${unservedColor}`}>
          {yr ? `${yr.total_unserved_tj_d.toFixed(1)} TJ/d` : "—"}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          4-yr shortfall:{" "}
          <span className="font-mono font-medium text-slate-700">
            {kpis ? `${kpis.total_unserved_pj.toFixed(2)} PJ` : "—"}
          </span>
        </div>
      </div>

      {/* 4. Max Pipeline Utilisation */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Max Pipeline Utilisation ({selectedYear})
          </span>
          {yrBottleneckId && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
              {pipeName(yrBottleneckId)}
            </span>
          )}
        </div>
        <div className={`mt-1.5 font-mono text-2xl font-semibold tracking-tight ${utilColor}`}>
          {yr ? `${(yrMaxUtil * 100).toFixed(1)}%` : "—"}
        </div>
        <div className="mt-1 text-xs text-slate-500">
          4-yr peak:{" "}
          <span className="font-mono font-medium text-slate-700">
            {kpis
              ? `${(kpis.max_pipeline_utilisation * 100).toFixed(1)}% (${pipeName(kpis.bottleneck_pipeline)} ${kpis.bottleneck_year ?? ""})`
              : "—"}
          </span>
        </div>
      </div>
    </section>
  );
};
