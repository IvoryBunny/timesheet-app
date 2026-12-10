import type {
  AssistantResponse,
  CompareResponse,
  NetworkTopology,
  OptimiseResponse,
  ScenarioConfig,
  ScenarioSummary,
} from "./types";

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? body);
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export function fetchHealth(): Promise<{ status: string; assistant_enabled: boolean }> {
  return request("/health");
}

export function fetchNetwork(): Promise<NetworkTopology> {
  return request("/network");
}

export function fetchScenarios(): Promise<ScenarioSummary[]> {
  return request("/scenarios");
}

export function fetchScenario(id: string): Promise<ScenarioConfig> {
  return request(`/scenarios/${encodeURIComponent(id)}`);
}

export function runOptimisation(scenario: ScenarioConfig): Promise<OptimiseResponse> {
  return request("/optimise", {
    method: "POST",
    body: JSON.stringify({ scenario }),
  });
}

export function compareRuns(baseRunId: string, scenarioRunId: string): Promise<CompareResponse> {
  return request("/compare", {
    method: "POST",
    body: JSON.stringify({
      base_run_id: baseRunId,
      scenario_run_id: scenarioRunId,
    }),
  });
}

export function sendAssistantMessage(payload: {
  message: string;
  current_scenario: ScenarioConfig;
  base_run_id: string | null;
  active_run_id: string | null;
}): Promise<AssistantResponse> {
  return request("/assistant", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
