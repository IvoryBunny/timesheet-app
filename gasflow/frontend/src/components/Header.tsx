import React from "react";
import { Activity, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import type { OptimiseResponse, ScenarioSummary } from "../types";

interface HeaderProps {
  scenarios: ScenarioSummary[];
  activeScenarioId: string;
  activeScenarioName: string;
  onSelectPreset: (id: string) => void;
  years: number[];
  selectedYear: number;
  onSelectYear: (year: number) => void;
  activeRun: OptimiseResponse | null;
  isSolving: boolean;
  isDirty: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  scenarios,
  activeScenarioId,
  activeScenarioName,
  onSelectPreset,
  years,
  selectedYear,
  onSelectYear,
  activeRun,
  isSolving,
  isDirty,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-4 px-5 py-3">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-white">
            <Activity className="h-5 w-5 text-teal-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-[#0F172A]">
                GasFlow
              </h1>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                East Coast LP · 2027–2030
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Australian East Coast Gas Market Dispatch &amp; Transmission Simulator
            </p>
          </div>
        </div>

        {/* Center controls: Scenario switcher + Year selector */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Scenario
            </span>
            <select
              aria-label="Select preset scenario"
              value={activeScenarioId}
              onChange={(e) => onSelectPreset(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-[#0F172A] shadow-sm focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
            >
              {scenarios.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
            {isDirty && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200">
                Modified
              </span>
            )}
          </div>

          <div className="h-5 w-px bg-slate-200" />

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Year
            </span>
            <div className="inline-flex rounded-md border border-slate-200 bg-[#F8F7F4] p-0.5">
              {years.map((yr) => {
                const active = yr === selectedYear;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => onSelectYear(yr)}
                    className={`rounded px-3 py-1 font-mono text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#0F172A] text-white shadow-sm"
                        : "text-slate-600 hover:text-[#0F172A]"
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Solver status + execution time */}
        <div className="flex items-center gap-2.5">
          {isSolving ? (
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
              <span>Solving LP via HiGHS…</span>
            </div>
          ) : activeRun ? (
            <div
              className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium ${
                activeRun.is_optimal
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
              title={`${activeScenarioName}: ${activeRun.message}`}
            >
              {activeRun.is_optimal ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
              )}
              <span className="capitalize">{activeRun.status}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono">{activeRun.solve_time_ms.toFixed(1)} ms</span>
            </div>
          ) : (
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
              Not solved
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
