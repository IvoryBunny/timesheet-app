import React from "react";
import { ArrowDownRight, ArrowUpRight, GitCompare } from "lucide-react";
import type { CompareResponse } from "../types";

interface ComparePanelProps {
  comparison: CompareResponse | null;
  isSameAsBase: boolean;
}

function fmtMoneyDelta(aud: number): string {
  const sign = aud > 0 ? "+" : aud < 0 ? "-" : "";
  const abs = Math.abs(aud);
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  return `${sign}$${abs.toFixed(0)}`;
}

export const ComparePanel: React.FC<ComparePanelProps> = ({ comparison, isSameAsBase }) => {
  if (!comparison || isSameAsBase) {
    return (
      <section className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
          <GitCompare className="h-4 w-4 text-teal-700" />
          <span>Base Case Comparison</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          The Base Case run is retained in memory. Switch to another preset scenario (e.g.{" "}
          <span className="font-medium text-slate-700">MSP &amp; SWQP Expansion</span>) or modify
          parameters and click <span className="font-medium text-slate-700">Run Optimisation</span>{" "}
          to see side-by-side cost, flow, and reliability deltas here.
        </p>
      </section>
    );
  }

  const costImproved = comparison.cost_delta_aud <= 0;
  const unservedImproved = comparison.unserved_delta_pj <= 0;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <GitCompare className="h-4 w-4 text-teal-700" />
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Scenario Comparison: <span className="text-slate-500">{comparison.base_scenario_name}</span>{" "}
            vs. <span className="text-teal-700">{comparison.scenario_name}</span>
          </h3>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono font-semibold ${
              costImproved ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
            }`}
          >
            {costImproved ? (
              <ArrowDownRight className="h-3.5 w-3.5" />
            ) : (
              <ArrowUpRight className="h-3.5 w-3.5" />
            )}
            4-Yr Cost: {fmtMoneyDelta(comparison.cost_delta_aud)} ({comparison.cost_delta_pct > 0 ? "+" : ""}
            {comparison.cost_delta_pct.toFixed(2)}%)
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono font-semibold ${
              unservedImproved ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
            }`}
          >
            Unserved: {comparison.unserved_delta_pj > 0 ? "+" : ""}
            {comparison.unserved_delta_pj.toFixed(2)} PJ
          </span>
        </div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
              <th className="py-2 pr-3 font-medium">Year</th>
              <th className="py-2 px-3 text-right font-medium">Base Cost</th>
              <th className="py-2 px-3 text-right font-medium">Scenario Cost</th>
              <th className="py-2 px-3 text-right font-medium">Cost Delta</th>
              <th className="py-2 px-3 text-right font-medium">Unserved Delta</th>
              <th className="py-2 px-3 text-right font-medium">MSP Flow Delta</th>
              <th className="py-2 pl-3 text-right font-medium">SWQP Flow Delta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono">
            {comparison.years.map((yr) => {
              const mspDelta = yr.pipeline_flow_deltas.msp ?? 0;
              const swqpDelta = yr.pipeline_flow_deltas.swqp ?? 0;
              return (
                <tr key={yr.year} className="hover:bg-slate-50/70">
                  <td className="py-2 pr-3 font-semibold text-[#0F172A]">{yr.year}</td>
                  <td className="py-2 px-3 text-right text-slate-600">
                    ${(yr.base_cost_aud / 1e9).toFixed(2)}B
                  </td>
                  <td className="py-2 px-3 text-right text-[#0F172A]">
                    ${(yr.scenario_cost_aud / 1e9).toFixed(2)}B
                  </td>
                  <td
                    className={`py-2 px-3 text-right font-semibold ${
                      yr.cost_delta_aud < -1e5
                        ? "text-emerald-700"
                        : yr.cost_delta_aud > 1e5
                          ? "text-red-600"
                          : "text-slate-500"
                    }`}
                  >
                    {fmtMoneyDelta(yr.cost_delta_aud)}
                  </td>
                  <td
                    className={`py-2 px-3 text-right font-semibold ${
                      yr.unserved_delta_tj_d < -0.1
                        ? "text-emerald-700"
                        : yr.unserved_delta_tj_d > 0.1
                          ? "text-red-600"
                          : "text-slate-500"
                    }`}
                  >
                    {yr.unserved_delta_tj_d > 0 ? "+" : ""}
                    {yr.unserved_delta_tj_d.toFixed(1)} TJ/d
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700">
                    {mspDelta > 0 ? "+" : ""}
                    {mspDelta.toFixed(0)} TJ/d
                  </td>
                  <td className="py-2 pl-3 text-right text-slate-700">
                    {swqpDelta > 0 ? "+" : ""}
                    {swqpDelta.toFixed(0)} TJ/d
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
