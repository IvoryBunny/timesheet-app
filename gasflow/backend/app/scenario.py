from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .api_schemas import NetworkTopology, ScenarioConfig, ScenarioSummary

DATA_DIR = Path(__file__).resolve().parent / "data"


def load_network(path: Path | None = None) -> NetworkTopology:
    file_path = path or (DATA_DIR / "network.json")
    raw = json.loads(file_path.read_text(encoding="utf-8"))
    # Convert string year keys in days_per_year to int
    if "days_per_year" in raw:
        raw["days_per_year"] = {int(k): int(v) for k, v in raw["days_per_year"].items()}
    return NetworkTopology.model_validate(raw)


def _normalize_scenario_dict(raw: dict[str, Any]) -> dict[str, Any]:
    data = json.loads(json.dumps(raw))
    for s_val in data.get("supply", {}).values():
        if "max_production" in s_val:
            s_val["max_production"] = {int(k): float(v) for k, v in s_val["max_production"].items()}
        if "cost" in s_val:
            s_val["cost"] = {int(k): float(v) for k, v in s_val["cost"].items()}
    for d_id, d_val in data.get("demand", {}).items():
        data["demand"][d_id] = {int(k): float(v) for k, v in d_val.items()}
    return data


def load_scenarios(path: Path | None = None) -> dict[str, ScenarioConfig]:
    file_path = path or (DATA_DIR / "scenarios.json")
    raw = json.loads(file_path.read_text(encoding="utf-8"))
    scenarios: dict[str, ScenarioConfig] = {}
    for s_id, s_data in raw.items():
        scenarios[s_id] = ScenarioConfig.model_validate(_normalize_scenario_dict(s_data))
    return scenarios


def list_scenario_summaries(scenarios: dict[str, ScenarioConfig]) -> list[ScenarioSummary]:
    return [
        ScenarioSummary(id=sc.id, name=sc.name, description=sc.description)
        for sc in scenarios.values()
    ]


def validate_scenario_against_network(
    scenario: ScenarioConfig, network: NetworkTopology
) -> None:
    """Validate that a ScenarioConfig matches the network topology and year set."""
    expected_years = set(network.years)

    expected_supply = {s.id for s in network.supply_sources}
    if set(scenario.supply.keys()) != expected_supply:
        missing = expected_supply - set(scenario.supply.keys())
        extra = set(scenario.supply.keys()) - expected_supply
        raise ValueError(f"Supply source mismatch: missing={sorted(missing)}, extra={sorted(extra)}")
    for s_id, s_params in scenario.supply.items():
        if set(s_params.max_production.keys()) != expected_years:
            raise ValueError(f"Supply '{s_id}' max_production must specify years {sorted(expected_years)}")
        if set(s_params.cost.keys()) != expected_years:
            raise ValueError(f"Supply '{s_id}' cost must specify years {sorted(expected_years)}")

    expected_demand = {d.id for d in network.demand_centres}
    if set(scenario.demand.keys()) != expected_demand:
        missing = expected_demand - set(scenario.demand.keys())
        extra = set(scenario.demand.keys()) - expected_demand
        raise ValueError(f"Demand centre mismatch: missing={sorted(missing)}, extra={sorted(extra)}")
    for d_id, d_yearly in scenario.demand.items():
        if set(d_yearly.keys()) != expected_years:
            raise ValueError(f"Demand '{d_id}' must specify years {sorted(expected_years)}")

    expected_pipelines = {p.id for p in network.pipelines}
    if set(scenario.pipelines.keys()) != expected_pipelines:
        missing = expected_pipelines - set(scenario.pipelines.keys())
        extra = set(scenario.pipelines.keys()) - expected_pipelines
        raise ValueError(f"Pipeline mismatch: missing={sorted(missing)}, extra={sorted(extra)}")
    for p_id, p_params in scenario.pipelines.items():
        if p_params.expansion_capacity > 0 and p_params.commissioning_year is None:
            raise ValueError(
                f"Pipeline '{p_id}' has expansion_capacity > 0 but commissioning_year is not set"
            )
        if p_params.commissioning_year is not None and p_params.commissioning_year not in expected_years:
            raise ValueError(
                f"Pipeline '{p_id}' commissioning_year {p_params.commissioning_year} "
                f"must be within {sorted(expected_years)}"
            )

    expected_storage = {st.id for st in network.storage_facilities}
    if set(scenario.storage.keys()) != expected_storage:
        missing = expected_storage - set(scenario.storage.keys())
        extra = set(scenario.storage.keys()) - expected_storage
        raise ValueError(f"Storage mismatch: missing={sorted(missing)}, extra={sorted(extra)}")
