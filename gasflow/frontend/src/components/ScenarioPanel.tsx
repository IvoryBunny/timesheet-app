import React, { useState } from "react";
import { Loader2, Play, RotateCcw } from "lucide-react";
import type { NetworkTopology, ScenarioConfig } from "../types";

interface ScenarioPanelProps {
  network: NetworkTopology;
  scenario: ScenarioConfig;
  selectedYear: number;
  onChange: (updated: ScenarioConfig) => void;
  onRun: () => void;
  onReset: () => void;
  isSolving: boolean;
  isDirty: boolean;
  error: string | null;
}

type TabKey = "pipelines" | "demand" | "supply" | "storage";

const FEATURED_PIPELINE_ORDER = [
  "msp",
  "swqp",
  "egp",
  "map",
  "sea_gas",
  "swp_vic",
  "rbp",
  "tgp",
  "longford_melb",
  "otway_iona",
  "cooper_moomba",
  "surat_wall",
  "wall_gladstone",
];

export const ScenarioPanel: React.FC<ScenarioPanelProps> = ({
  network,
  scenario,
  selectedYear,
  onChange,
  onRun,
  onReset,
  isSolving,
  isDirty,
  error,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>("pipelines");
  const yrKey = String(selectedYear);

  const updatePipeline = (
    pipeId: string,
    field: "base_capacity" | "expansion_capacity" | "commissioning_year" | "tariff_fwd" | "tariff_bwd",
    value: number | null
  ) => {
    const prev = scenario.pipelines[pipeId];
    const nextPipe = { ...prev, [field]: value };
    // Auto-default commissioning_year to 2029 if user enters expansion_capacity > 0
    if (field === "expansion_capacity" && typeof value === "number" && value > 0 && !nextPipe.commissioning_year) {
      nextPipe.commissioning_year = 2029;
    }
    if (field === "expansion_capacity" && (value === 0 || value === null)) {
      nextPipe.commissioning_year = null;
    }
    onChange({
      ...scenario,
      pipelines: { ...scenario.pipelines, [pipeId]: nextPipe },
    });
  };

  const updateDemand = (demandId: string, val: number) => {
    onChange({
      ...scenario,
      demand: {
        ...scenario.demand,
        [demandId]: { ...scenario.demand[demandId], [yrKey]: val },
      },
    });
  };

  const updateSupply = (supplyId: string, field: "max_production" | "cost", val: number) => {
    const prev = scenario.supply[supplyId];
    onChange({
      ...scenario,
      supply: {
        ...scenario.supply,
        [supplyId]: {
          ...prev,
          [field]: { ...prev[field], [yrKey]: val },
        },
      },
    });
  };

  const updateStorage = (
    storageId: string,
    field: keyof ScenarioConfig["storage"][string],
    val: number
  ) => {
    const prev = scenario.storage[storageId];
    onChange({
      ...scenario,
      storage: {
        ...scenario.storage,
        [storageId]: { ...prev, [field]: val },
      },
    });
  };

  const orderedPipelines = [...network.pipelines].sort((a, b) => {
    const ia = FEATURED_PIPELINE_ORDER.indexOf(a.id);
    const ib = FEATURED_PIPELINE_ORDER.indexOf(b.id);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  return (
    <aside className="flex h-full flex-col rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#0F172A]">Scenario Configuration</h2>
          <span className="font-mono text-[11px] text-slate-500">Year {selectedYear}</span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{scenario.description}</p>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-200 bg-[#F8F7F4] text-xs font-medium">
        {(
          [
            ["pipelines", "Pipelines"],
            ["demand", "Demand"],
            ["supply", "Supply"],
            ["storage", "Storage"],
          ] as [TabKey, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`border-b-2 py-2.5 text-center transition-colors ${
              activeTab === key
                ? "border-[#0F172A] bg-white font-semibold text-[#0F172A]"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Scrollable parameter body */}
      <div className="max-h-[505px] flex-1 overflow-y-auto px-4 py-3">
        {activeTab === "pipelines" && (
          <div className="space-y-3">
            {orderedPipelines.map((pipe) => {
              const cfg = scenario.pipelines[pipe.id];
              if (!cfg) return null;
              return (
                <div
                  key={pipe.id}
                  className="rounded-md border border-slate-200/80 bg-[#FAF9F7] p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {pipe.short_name}
                    </span>
                    <span className="text-[11px] text-slate-500">{pipe.name}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="text-[10px] font-medium text-slate-500">Base (TJ/d)</span>
                      <input
                        type="number"
                        min={0}
                        step={10}
                        value={cfg.base_capacity}
                        onChange={(e) =>
                          updatePipeline(pipe.id, "base_capacity", Math.max(0, Number(e.target.value)))
                        }
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-[#0F172A] focus:border-teal-600 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-medium text-slate-500">Expand (+TJ/d)</span>
                      <input
                        type="number"
                        min={0}
                        step={10}
                        value={cfg.expansion_capacity}
                        onChange={(e) =>
                          updatePipeline(
                            pipe.id,
                            "expansion_capacity",
                            Math.max(0, Number(e.target.value))
                          )
                        }
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-[#0F172A] focus:border-teal-600 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-medium text-slate-500">From Year</span>
                      <select
                        value={cfg.commissioning_year ?? ""}
                        disabled={cfg.expansion_capacity <= 0}
                        onChange={(e) =>
                          updatePipeline(
                            pipe.id,
                            "commissioning_year",
                            e.target.value ? Number(e.target.value) : null
                          )
                        }
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs text-[#0F172A] disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <option value="">—</option>
                        {network.years.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10px] text-slate-500">Fwd Tariff ($/GJ)</span>
                      <input
                        type="number"
                        min={0.05}
                        step={0.05}
                        value={cfg.tariff_fwd}
                        onChange={(e) =>
                          updatePipeline(
                            pipe.id,
                            "tariff_fwd",
                            Math.max(0.05, Number(e.target.value))
                          )
                        }
                        className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-slate-500">Rev Tariff ($/GJ)</span>
                      <input
                        type="number"
                        min={0.05}
                        step={0.05}
                        value={cfg.tariff_bwd}
                        onChange={(e) =>
                          updatePipeline(
                            pipe.id,
                            "tariff_bwd",
                            Math.max(0.05, Number(e.target.value))
                          )
                        }
                        className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === "demand" && (
          <div className="space-y-2.5">
            <p className="text-[11px] text-slate-500">
              Editing daily average demand (TJ/day) for <strong className="text-[#0F172A]">{selectedYear}</strong>.
            </p>
            {network.demand_centres.map((dc) => {
              const val = scenario.demand[dc.id]?.[yrKey] ?? 0;
              return (
                <div
                  key={dc.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-[#FAF9F7] px-3 py-2"
                >
                  <span className="text-xs font-medium text-[#0F172A]">{dc.name}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      step={5}
                      value={val}
                      onChange={(e) => updateDemand(dc.id, Math.max(0, Number(e.target.value)))}
                      className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right font-mono text-xs text-[#0F172A] focus:border-teal-600 focus:outline-none"
                    />
                    <span className="font-mono text-[11px] text-slate-400">TJ/d</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === "supply" && (
          <div className="space-y-2.5">
            <p className="text-[11px] text-slate-500">
              Editing basin max capacity and marginal cost for{" "}
              <strong className="text-[#0F172A]">{selectedYear}</strong>.
            </p>
            {network.supply_sources.map((ss) => {
              const cfg = scenario.supply[ss.id];
              if (!cfg) return null;
              return (
                <div
                  key={ss.id}
                  className="rounded-md border border-slate-200/80 bg-[#FAF9F7] p-2.5"
                >
                  <div className="text-xs font-semibold text-[#0F172A]">{ss.name}</div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10px] text-slate-500">Max Prod (TJ/d)</span>
                      <input
                        type="number"
                        min={0}
                        step={10}
                        value={cfg.max_production[yrKey] ?? 0}
                        onChange={(e) =>
                          updateSupply(ss.id, "max_production", Math.max(0, Number(e.target.value)))
                        }
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-[#0F172A]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-slate-500">Unit Cost ($/GJ)</span>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={cfg.cost[yrKey] ?? 0}
                        onChange={(e) =>
                          updateSupply(ss.id, "cost", Math.max(0, Number(e.target.value)))
                        }
                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-[#0F172A]"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === "storage" && (
          <div className="space-y-3">
            {network.storage_facilities.map((st) => {
              const cfg = scenario.storage[st.id];
              if (!cfg) return null;
              return (
                <div
                  key={st.id}
                  className="rounded-md border border-slate-200/80 bg-[#FAF9F7] p-3"
                >
                  <div className="text-xs font-semibold text-[#0F172A]">{st.name}</div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                    {(
                      [
                        ["initial_inventory", "Initial Inv (TJ)", 500],
                        ["min_terminal_inventory", "Min Terminal (TJ)", 500],
                        ["max_inventory", "Max Inv (TJ)", 1000],
                        ["min_inventory", "Min Inv (TJ)", 500],
                        ["max_injection", "Max Inj (TJ/d)", 10],
                        ["max_withdrawal", "Max Wdr (TJ/d)", 10],
                        ["injection_cost", "Inj Cost ($/GJ)", 0.05],
                        ["withdrawal_cost", "Wdr Cost ($/GJ)", 0.05],
                      ] as const
                    ).map(([field, label, step]) => (
                      <label key={field} className="block">
                        <span className="text-[10px] text-slate-500">{label}</span>
                        <input
                          type="number"
                          min={field.includes("cost") ? 0.01 : 0}
                          step={step}
                          value={cfg[field]}
                          onChange={(e) =>
                            updateStorage(
                              st.id,
                              field,
                              Math.max(field.includes("cost") ? 0.01 : 0, Number(e.target.value))
                            )
                          }
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-[#0F172A]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Validation / Solver Error banner */}
      {error && (
        <div className="mx-4 mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Action Footer */}
      <div className="flex items-center gap-2 border-t border-slate-200 bg-[#FAF9F7] px-4 py-3">
        <button
          type="button"
          onClick={onRun}
          disabled={isSolving}
          className="flex flex-1 items-center justify-center gap-2 rounded-md bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1E293B] disabled:opacity-60"
        >
          {isSolving ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Solving LP…
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              {isDirty ? "Run Optimisation (Apply Changes)" : "Run Optimisation"}
            </>
          )}
        </button>
        <button
          type="button"
          onClick={onReset}
          disabled={isSolving}
          title="Reset to preset defaults"
          className="flex items-center justify-center rounded-md border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-[#0F172A] disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
};
