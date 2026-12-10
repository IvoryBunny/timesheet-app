import React, { useCallback, useEffect, useState } from "react";
import {
  compareRuns,
  fetchHealth,
  fetchNetwork,
  fetchScenario,
  fetchScenarios,
  runOptimisation,
  sendAssistantMessage,
} from "./api";
import { AssistantPanel } from "./components/AssistantPanel";
import { Charts } from "./components/Charts";
import { ComparePanel } from "./components/ComparePanel";
import { Header } from "./components/Header";
import { KpiStrip } from "./components/KpiStrip";
import { NetworkMap } from "./components/NetworkMap";
import { ScenarioPanel } from "./components/ScenarioPanel";
import type {
  AssistantStep,
  CompareResponse,
  NetworkTopology,
  OptimiseResponse,
  ScenarioConfig,
  ScenarioSummary,
} from "./types";

export default function App() {
  const [network, setNetwork] = useState<NetworkTopology | null>(null);
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [activeScenarioId, setActiveScenarioId] = useState<string>("base");
  const [scenario, setScenario] = useState<ScenarioConfig | null>(null);
  const [presetSnapshot, setPresetSnapshot] = useState<ScenarioConfig | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(2029);

  const [baseRun, setBaseRun] = useState<OptimiseResponse | null>(null);
  const [activeRun, setActiveRun] = useState<OptimiseResponse | null>(null);
  const [comparison, setComparison] = useState<CompareResponse | null>(null);

  const [isSolving, setIsSolving] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const [assistantEnabled, setAssistantEnabled] = useState<boolean>(false);
  const [assistantBusy, setAssistantBusy] = useState<boolean>(false);
  const [assistantHistory, setAssistantHistory] = useState<
    { role: "user" | "assistant"; text: string; steps?: AssistantStep[] }[]
  >([]);

  // Initial load: network, scenario list, base case, and initial solve
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [health, net, scenList, baseSc] = await Promise.all([
          fetchHealth(),
          fetchNetwork(),
          fetchScenarios(),
          fetchScenario("base"),
        ]);
        if (cancelled) return;
        setAssistantEnabled(health.assistant_enabled);
        setNetwork(net);
        setScenarios(scenList);
        setScenario(baseSc);
        setPresetSnapshot(baseSc);

        setIsSolving(true);
        const run = await runOptimisation(baseSc);
        if (cancelled) return;
        setBaseRun(run);
        setActiveRun(run);
        setIsDirty(false);
      } catch (err) {
        if (!cancelled) {
          setBootError(err instanceof Error ? err.message : "Failed to initialize GasFlow backend.");
        }
      } finally {
        if (!cancelled) setIsSolving(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const executeAndCompare = useCallback(
    async (sc: ScenarioConfig, currentBase: OptimiseResponse | null) => {
      setIsSolving(true);
      setError(null);
      try {
        const run = await runOptimisation(sc);
        setActiveRun(run);
        setIsDirty(false);

        if (!run.is_optimal) {
          setError(run.message);
          setComparison(null);
          return run;
        }

        const refBase = currentBase ?? run;
        if (!currentBase) setBaseRun(run);

        if (refBase && refBase.is_optimal && refBase.run_id !== run.run_id) {
          const cmp = await compareRuns(refBase.run_id, run.run_id);
          setComparison(cmp);
        } else {
          setComparison(null);
        }
        return run;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Optimisation failed.");
        return null;
      } finally {
        setIsSolving(false);
      }
    },
    []
  );

  const handleSelectPreset = async (id: string) => {
    setActiveScenarioId(id);
    setError(null);
    try {
      const sc = await fetchScenario(id);
      setScenario(sc);
      setPresetSnapshot(sc);
      const run = await executeAndCompare(sc, baseRun);
      if (id === "base" && run && run.is_optimal) {
        setBaseRun(run);
        setComparison(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load scenario.");
    }
  };

  const handleScenarioEdit = (updated: ScenarioConfig) => {
    setScenario(updated);
    setIsDirty(true);
  };

  const handleRunClick = () => {
    if (!scenario) return;
    executeAndCompare(scenario, baseRun);
  };

  const handleReset = () => {
    if (!presetSnapshot) return;
    setScenario(presetSnapshot);
    setError(null);
    if (activeScenarioId === "base" && baseRun && baseRun.is_optimal) {
      setActiveRun(baseRun);
      setComparison(null);
      setIsDirty(false);
    } else {
      void executeAndCompare(presetSnapshot, baseRun);
    }
  };

  const handleAssistantSend = async (message: string) => {
    if (!scenario) return;
    setAssistantBusy(true);
    setAssistantHistory((prev) => [...prev, { role: "user", text: message }]);
    try {
      const res = await sendAssistantMessage({
        message,
        current_scenario: scenario,
        base_run_id: baseRun?.run_id ?? null,
        active_run_id: activeRun?.run_id ?? null,
      });
      setAssistantHistory((prev) => [
        ...prev,
        { role: "assistant", text: res.reply, steps: res.steps },
      ]);
      if (res.updated_scenario) {
        setScenario(res.updated_scenario);
        setIsDirty(!res.optimisation_result);
      }
      if (res.optimisation_result) {
        setActiveRun(res.optimisation_result);
        if (!res.optimisation_result.is_optimal) {
          setComparison(null);
          setError(res.optimisation_result.message);
        } else {
          setError(null);
        }
      }
      if (res.comparison) {
        setComparison(res.comparison);
      } else if (
        res.optimisation_result?.is_optimal &&
        baseRun?.is_optimal &&
        baseRun.run_id !== res.optimisation_result.run_id
      ) {
        const cmp = await compareRuns(baseRun.run_id, res.optimisation_result.run_id);
        setComparison(cmp);
      } else if (res.optimisation_result?.is_optimal) {
        setComparison(null);
      }
      return res;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Assistant request failed.";
      setAssistantHistory((prev) => [
        ...prev,
        {
          role: "assistant",
          text: msg,
          steps: [{ stage: "error", title: "Request failed", detail: msg }],
        },
      ]);
    } finally {
      setAssistantBusy(false);
    }
  };

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F7F4] p-6">
        <div className="max-w-md rounded-lg border border-red-200 bg-white p-6 shadow-sm">
          <h1 className="text-base font-semibold text-red-700">Unable to connect to GasFlow API</h1>
          <p className="mt-2 text-xs text-slate-600">{bootError}</p>
        </div>
      </div>
    );
  }

  if (!network || !scenario) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F7F4] text-sm text-slate-600">
        Loading Australian East Coast Gas Network…
      </div>
    );
  }

  const activeYearResult = activeRun?.is_optimal
    ? activeRun.years[String(selectedYear)] ?? null
    : null;

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#0F172A]">
      <Header
        scenarios={scenarios}
        activeScenarioId={activeScenarioId}
        activeScenarioName={scenario.name}
        onSelectPreset={handleSelectPreset}
        years={network.years}
        selectedYear={selectedYear}
        onSelectYear={setSelectedYear}
        activeRun={activeRun}
        isSolving={isSolving}
        isDirty={isDirty}
      />

      <main className="mx-auto max-w-[1480px] space-y-4 px-5 py-4">
        {/* KPI Strip */}
        <KpiStrip
          activeRun={activeRun}
          selectedYear={selectedYear}
          comparison={comparison}
          network={network}
        />

        {/* Collapsible AI Assistant */}
        <AssistantPanel
          enabled={assistantEnabled}
          isBusy={assistantBusy}
          history={assistantHistory}
          onSend={handleAssistantSend}
        />

        {/* Main Workspace: ~67% SVG Map + ~33% Scenario Config */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <NetworkMap
              network={network}
              yearResult={activeYearResult}
              selectedYear={selectedYear}
            />
          </div>
          <div className="lg:col-span-4">
            <ScenarioPanel
              network={network}
              scenario={scenario}
              selectedYear={selectedYear}
              onChange={handleScenarioEdit}
              onRun={handleRunClick}
              onReset={handleReset}
              isSolving={isSolving}
              isDirty={isDirty}
              error={error}
            />
          </div>
        </div>

        {/* Comparison Table */}
        <ComparePanel
          comparison={comparison}
          isSameAsBase={!baseRun || !activeRun || baseRun.run_id === activeRun.run_id}
        />

        {/* Analytics Charts */}
        <Charts
          network={network}
          activeRun={activeRun}
          selectedYear={selectedYear}
          comparison={comparison}
        />

        {/* Subtle Footer */}
        <footer className="border-t border-slate-200/80 pt-3 pb-6 text-center text-[11px] text-slate-400">
          GasFlow · Joint 4-Year LP (Pyomo + HiGHS) · Synthetic Australian East Coast Market Data (2027–2030) · Annual Aggregation Model
        </footer>
      </main>
    </div>
  );
}
