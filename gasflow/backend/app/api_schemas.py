from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field, model_validator


class NodeSpec(BaseModel):
    id: str
    name: str
    short_name: str
    type: Literal["basin", "hub", "demand", "storage"]
    state: str
    x: float
    y: float
    description: str


class PipelineTopology(BaseModel):
    id: str
    name: str
    short_name: str
    from_node: str
    to_node: str
    is_major: bool = True


class SupplySourceSpec(BaseModel):
    id: str
    name: str
    node: str


class DemandCentreSpec(BaseModel):
    id: str
    name: str
    node: str


class StorageFacilitySpec(BaseModel):
    id: str
    name: str
    node: str


class NetworkTopology(BaseModel):
    years: list[int]
    days_per_year: dict[int, int]
    units: dict[str, str]
    nodes: list[NodeSpec]
    pipelines: list[PipelineTopology]
    supply_sources: list[SupplySourceSpec]
    demand_centres: list[DemandCentreSpec]
    storage_facilities: list[StorageFacilitySpec]


class SupplyParams(BaseModel):
    max_production: dict[int, float]
    cost: dict[int, float]

    @model_validator(mode="after")
    def validate_non_negative(self) -> "SupplyParams":
        for yr, val in self.max_production.items():
            if val < 0:
                raise ValueError(f"max_production for year {yr} must be >= 0")
        for yr, val in self.cost.items():
            if val < 0:
                raise ValueError(f"production cost for year {yr} must be >= 0")
        return self


class PipelineParams(BaseModel):
    base_capacity: float = Field(ge=0)
    tariff_fwd: float = Field(gt=0, description="Strictly positive forward tariff (AUD/GJ)")
    tariff_bwd: float = Field(gt=0, description="Strictly positive backward tariff (AUD/GJ)")
    expansion_capacity: float = Field(default=0.0, ge=0)
    commissioning_year: Optional[int] = None


class StorageParams(BaseModel):
    max_inventory: float = Field(ge=0)
    min_inventory: float = Field(ge=0)
    initial_inventory: float = Field(ge=0)
    min_terminal_inventory: float = Field(ge=0)
    max_injection: float = Field(ge=0)
    max_withdrawal: float = Field(ge=0)
    injection_cost: float = Field(gt=0, description="Strictly positive injection cost (AUD/GJ)")
    withdrawal_cost: float = Field(gt=0, description="Strictly positive withdrawal cost (AUD/GJ)")

    @model_validator(mode="after")
    def validate_bounds(self) -> "StorageParams":
        if self.min_inventory > self.max_inventory:
            raise ValueError("min_inventory cannot exceed max_inventory")
        if not (self.min_inventory <= self.initial_inventory <= self.max_inventory):
            raise ValueError("initial_inventory must lie within [min_inventory, max_inventory]")
        if not (self.min_inventory <= self.min_terminal_inventory <= self.max_inventory):
            raise ValueError("min_terminal_inventory must lie within [min_inventory, max_inventory]")
        return self


class ScenarioConfig(BaseModel):
    id: str
    name: str
    description: str = ""
    unserved_penalty: float = Field(default=50.0, gt=0)
    supply: dict[str, SupplyParams]
    demand: dict[str, dict[int, float]]
    pipelines: dict[str, PipelineParams]
    storage: dict[str, StorageParams]

    @model_validator(mode="after")
    def validate_demand_non_negative(self) -> "ScenarioConfig":
        for d_id, yearly in self.demand.items():
            for yr, val in yearly.items():
                if val < 0:
                    raise ValueError(f"demand for {d_id} in year {yr} must be >= 0")
        return self


class ScenarioSummary(BaseModel):
    id: str
    name: str
    description: str


class OptimiseRequest(BaseModel):
    scenario: ScenarioConfig


class PipelineFlowResult(BaseModel):
    pipeline_id: str
    from_node: str
    to_node: str
    flow_fwd: float
    flow_bwd: float
    net_flow: float
    direction: Literal["forward", "backward", "inactive"]
    volume: float
    capacity: float
    base_capacity: float
    expansion_capacity: float = 0.0
    expansion_active: bool
    expansion_planned: bool
    commissioning_year: Optional[int]
    utilisation: float
    tariff_applied: float


class SupplyResult(BaseModel):
    supply_id: str
    node: str
    production: float
    max_production: float
    utilisation: float
    unit_cost: float
    annual_cost_aud: float


class DemandResult(BaseModel):
    demand_id: str
    node: str
    demand: float
    served: float
    unserved: float
    served_pct: float
    unserved_cost_aud: float


class StorageResult(BaseModel):
    storage_id: str
    node: str
    injection: float
    withdrawal: float
    end_inventory: float
    min_inventory: float
    max_inventory: float
    utilisation: float
    annual_cost_aud: float


class CostBreakdown(BaseModel):
    production_aud: float
    transport_aud: float
    storage_aud: float
    unserved_aud: float
    total_aud: float


class YearResult(BaseModel):
    year: int
    days: int
    total_production_tj_d: float
    total_demand_tj_d: float
    total_served_tj_d: float
    total_unserved_tj_d: float
    max_pipeline_utilisation: float
    congested_pipelines: list[str]
    costs: CostBreakdown
    supply: dict[str, SupplyResult]
    demand: dict[str, DemandResult]
    pipelines: dict[str, PipelineFlowResult]
    storage: dict[str, StorageResult]


class AggregateKpis(BaseModel):
    total_system_cost_aud: float
    total_production_cost_aud: float
    total_transport_cost_aud: float
    total_storage_cost_aud: float
    total_unserved_cost_aud: float
    total_demand_pj: float
    total_served_pj: float
    total_unserved_pj: float
    served_pct: float
    max_pipeline_utilisation: float
    bottleneck_pipeline: Optional[str]
    bottleneck_year: Optional[int]


class OptimiseResponse(BaseModel):
    run_id: str
    scenario_id: str
    scenario_name: str
    status: str
    is_optimal: bool
    solve_time_ms: float
    message: str
    scenario: ScenarioConfig
    kpis: Optional[AggregateKpis] = None
    years: dict[int, YearResult] = Field(default_factory=dict)


class CompareRequest(BaseModel):
    base_run_id: str
    scenario_run_id: str


class YearComparison(BaseModel):
    year: int
    base_cost_aud: float
    scenario_cost_aud: float
    cost_delta_aud: float
    base_unserved_tj_d: float
    scenario_unserved_tj_d: float
    unserved_delta_tj_d: float
    base_max_util: float
    scenario_max_util: float
    pipeline_flow_deltas: dict[str, float]
    pipeline_util_deltas: dict[str, float]


class CompareResponse(BaseModel):
    base_run_id: str
    scenario_run_id: str
    base_scenario_name: str
    scenario_name: str
    cost_delta_aud: float
    cost_delta_pct: float
    unserved_delta_pj: float
    max_util_delta: float
    years: list[YearComparison]


class AssistantStep(BaseModel):
    stage: Literal["understanding", "updating", "optimising", "comparing", "complete", "error"]
    title: str
    detail: str


class AssistantRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    current_scenario: ScenarioConfig
    base_run_id: Optional[str] = None
    active_run_id: Optional[str] = None


class AssistantResponse(BaseModel):
    reply: str
    steps: list[AssistantStep]
    updated_scenario: Optional[ScenarioConfig] = None
    optimisation_result: Optional[OptimiseResponse] = None
    comparison: Optional[CompareResponse] = None
    enabled: bool = True
