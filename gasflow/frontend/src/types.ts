export type NodeType = "basin" | "hub" | "demand" | "storage";

export interface NodeSpec {
  id: string;
  name: string;
  short_name: string;
  type: NodeType;
  state: string;
  x: number;
  y: number;
  description: string;
}

export interface PipelineTopology {
  id: string;
  name: string;
  short_name: string;
  from_node: string;
  to_node: string;
  is_major: boolean;
}

export interface SupplySourceSpec {
  id: string;
  name: string;
  node: string;
}

export interface DemandCentreSpec {
  id: string;
  name: string;
  node: string;
}

export interface StorageFacilitySpec {
  id: string;
  name: string;
  node: string;
}

export interface NetworkTopology {
  years: number[];
  days_per_year: Record<string, number>;
  units: Record<string, string>;
  nodes: NodeSpec[];
  pipelines: PipelineTopology[];
  supply_sources: SupplySourceSpec[];
  demand_centres: DemandCentreSpec[];
  storage_facilities: StorageFacilitySpec[];
}

export interface SupplyParams {
  max_production: Record<string, number>;
  cost: Record<string, number>;
}

export interface PipelineParams {
  base_capacity: number;
  tariff_fwd: number;
  tariff_bwd: number;
  expansion_capacity: number;
  commissioning_year: number | null;
}

export interface StorageParams {
  max_inventory: number;
  min_inventory: number;
  initial_inventory: number;
  min_terminal_inventory: number;
  max_injection: number;
  max_withdrawal: number;
  injection_cost: number;
  withdrawal_cost: number;
}

export interface ScenarioConfig {
  id: string;
  name: string;
  description: string;
  unserved_penalty: number;
  supply: Record<string, SupplyParams>;
  demand: Record<string, Record<string, number>>;
  pipelines: Record<string, PipelineParams>;
  storage: Record<string, StorageParams>;
}

export interface ScenarioSummary {
  id: string;
  name: string;
  description: string;
}

export interface PipelineFlowResult {
  pipeline_id: string;
  from_node: string;
  to_node: string;
  flow_fwd: number;
  flow_bwd: number;
  net_flow: number;
  direction: "forward" | "backward" | "inactive";
  volume: number;
  capacity: number;
  base_capacity: number;
  expansion_capacity: number;
  expansion_active: boolean;
  expansion_planned: boolean;
  commissioning_year: number | null;
  utilisation: number;
  tariff_applied: number;
}

export interface SupplyResult {
  supply_id: string;
  node: string;
  production: number;
  max_production: number;
  utilisation: number;
  unit_cost: number;
  annual_cost_aud: number;
}

export interface DemandResult {
  demand_id: string;
  node: string;
  demand: number;
  served: number;
  unserved: number;
  served_pct: number;
  unserved_cost_aud: number;
}

export interface StorageResult {
  storage_id: string;
  node: string;
  injection: number;
  withdrawal: number;
  end_inventory: number;
  min_inventory: number;
  max_inventory: number;
  utilisation: number;
  annual_cost_aud: number;
}

export interface CostBreakdown {
  production_aud: number;
  transport_aud: number;
  storage_aud: number;
  unserved_aud: number;
  total_aud: number;
}

export interface YearResult {
  year: number;
  days: number;
  total_production_tj_d: number;
  total_demand_tj_d: number;
  total_served_tj_d: number;
  total_unserved_tj_d: number;
  max_pipeline_utilisation: number;
  congested_pipelines: string[];
  costs: CostBreakdown;
  supply: Record<string, SupplyResult>;
  demand: Record<string, DemandResult>;
  pipelines: Record<string, PipelineFlowResult>;
  storage: Record<string, StorageResult>;
}

export interface AggregateKpis {
  total_system_cost_aud: number;
  total_production_cost_aud: number;
  total_transport_cost_aud: number;
  total_storage_cost_aud: number;
  total_unserved_cost_aud: number;
  total_demand_pj: number;
  total_served_pj: number;
  total_unserved_pj: number;
  served_pct: number;
  max_pipeline_utilisation: number;
  bottleneck_pipeline: string | null;
  bottleneck_year: number | null;
}

export interface OptimiseResponse {
  run_id: string;
  scenario_id: string;
  scenario_name: string;
  status: string;
  is_optimal: boolean;
  solve_time_ms: number;
  message: string;
  scenario: ScenarioConfig;
  kpis: AggregateKpis | null;
  years: Record<string, YearResult>;
}

export interface YearComparison {
  year: number;
  base_cost_aud: number;
  scenario_cost_aud: number;
  cost_delta_aud: number;
  base_unserved_tj_d: number;
  scenario_unserved_tj_d: number;
  unserved_delta_tj_d: number;
  base_max_util: number;
  scenario_max_util: number;
  pipeline_flow_deltas: Record<string, number>;
  pipeline_util_deltas: Record<string, number>;
}

export interface CompareResponse {
  base_run_id: string;
  scenario_run_id: string;
  base_scenario_name: string;
  scenario_name: string;
  cost_delta_aud: number;
  cost_delta_pct: number;
  unserved_delta_pj: number;
  max_util_delta: number;
  years: YearComparison[];
}

export interface AssistantStep {
  stage: "understanding" | "updating" | "optimising" | "comparing" | "complete" | "error";
  title: string;
  detail: string;
}

export interface AssistantResponse {
  reply: string;
  steps: AssistantStep[];
  updated_scenario: ScenarioConfig | null;
  optimisation_result: OptimiseResponse | null;
  comparison: CompareResponse | null;
  enabled: boolean;
}
