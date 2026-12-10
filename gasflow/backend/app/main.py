from __future__ import annotations

import uuid
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .agent import is_assistant_enabled, run_assistant
from .api_schemas import (
    AssistantRequest,
    AssistantResponse,
    CompareRequest,
    CompareResponse,
    NetworkTopology,
    OptimiseRequest,
    OptimiseResponse,
    ScenarioConfig,
    ScenarioSummary,
    YearComparison,
)
from .model import build_model
from .results import extract_results
from .scenario import (
    list_scenario_summaries,
    load_network,
    load_scenarios,
    validate_scenario_against_network,
)
from .solver import solve_model

# Load gasflow/.env if present
load_dotenv(Path(__file__).resolve().parents[2] / ".env")

app = FastAPI(
    title="GasFlow — Australian East Coast Gas Market Simulator",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

NETWORK: NetworkTopology = load_network()
SCENARIOS: dict[str, ScenarioConfig] = load_scenarios()
RUN_STORE: dict[str, OptimiseResponse] = {}


def execute_optimise(scenario: ScenarioConfig) -> OptimiseResponse:
    try:
        validate_scenario_against_network(scenario, NETWORK)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    model = build_model(NETWORK, scenario)
    outcome = solve_model(model)
    run_id = str(uuid.uuid4())

    if outcome.is_optimal:
        kpis, years_res = extract_results(model, NETWORK, scenario)
    else:
        kpis, years_res = None, {}

    response = OptimiseResponse(
        run_id=run_id,
        scenario_id=scenario.id,
        scenario_name=scenario.name,
        status=outcome.status,
        is_optimal=outcome.is_optimal,
        solve_time_ms=outcome.solve_time_ms,
        message=outcome.message,
        scenario=scenario.model_copy(deep=True),
        kpis=kpis,
        years=years_res,
    )
    RUN_STORE[run_id] = response
    return response


def compute_compare(base: OptimiseResponse, scen: OptimiseResponse) -> CompareResponse:
    if not base.is_optimal or not scen.is_optimal or not base.kpis or not scen.kpis:
        raise HTTPException(
            status_code=400,
            detail="Both base and scenario runs must have optimal solutions to compare.",
        )

    cost_delta = scen.kpis.total_system_cost_aud - base.kpis.total_system_cost_aud
    cost_delta_pct = (
        (cost_delta / base.kpis.total_system_cost_aud) * 100.0
        if base.kpis.total_system_cost_aud > 0
        else 0.0
    )
    unserved_delta = scen.kpis.total_unserved_pj - base.kpis.total_unserved_pj
    max_util_delta = scen.kpis.max_pipeline_utilisation - base.kpis.max_pipeline_utilisation

    year_comps: list[YearComparison] = []
    for yr in sorted(NETWORK.years):
        b_yr = base.years[yr]
        s_yr = scen.years[yr]
        pipe_flow_deltas = {
            p_id: round(s_yr.pipelines[p_id].volume - b_yr.pipelines[p_id].volume, 4)
            for p_id in b_yr.pipelines
        }
        pipe_util_deltas = {
            p_id: round(s_yr.pipelines[p_id].utilisation - b_yr.pipelines[p_id].utilisation, 4)
            for p_id in b_yr.pipelines
        }
        year_comps.append(
            YearComparison(
                year=yr,
                base_cost_aud=b_yr.costs.total_aud,
                scenario_cost_aud=s_yr.costs.total_aud,
                cost_delta_aud=round(s_yr.costs.total_aud - b_yr.costs.total_aud, 2),
                base_unserved_tj_d=b_yr.total_unserved_tj_d,
                scenario_unserved_tj_d=s_yr.total_unserved_tj_d,
                unserved_delta_tj_d=round(
                    s_yr.total_unserved_tj_d - b_yr.total_unserved_tj_d, 4
                ),
                base_max_util=b_yr.max_pipeline_utilisation,
                scenario_max_util=s_yr.max_pipeline_utilisation,
                pipeline_flow_deltas=pipe_flow_deltas,
                pipeline_util_deltas=pipe_util_deltas,
            )
        )

    return CompareResponse(
        base_run_id=base.run_id,
        scenario_run_id=scen.run_id,
        base_scenario_name=base.scenario_name,
        scenario_name=scen.scenario_name,
        cost_delta_aud=round(cost_delta, 2),
        cost_delta_pct=round(cost_delta_pct, 2),
        unserved_delta_pj=round(unserved_delta, 2),
        max_util_delta=round(max_util_delta, 4),
        years=year_comps,
    )


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "assistant_enabled": is_assistant_enabled(),
        "runs_cached": len(RUN_STORE),
    }


@app.get("/api/network", response_model=NetworkTopology)
def get_network() -> NetworkTopology:
    return NETWORK


@app.get("/api/scenarios", response_model=list[ScenarioSummary])
def get_scenarios() -> list[ScenarioSummary]:
    return list_scenario_summaries(SCENARIOS)


@app.get("/api/scenarios/{scenario_id}", response_model=ScenarioConfig)
def get_scenario(scenario_id: str) -> ScenarioConfig:
    if scenario_id not in SCENARIOS:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found")
    return SCENARIOS[scenario_id]


@app.post("/api/optimise", response_model=OptimiseResponse)
def optimise(req: OptimiseRequest) -> OptimiseResponse:
    return execute_optimise(req.scenario)


@app.get("/api/results/{run_id}", response_model=OptimiseResponse)
def get_results(run_id: str) -> OptimiseResponse:
    if run_id not in RUN_STORE:
        raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found")
    return RUN_STORE[run_id]


@app.post("/api/compare", response_model=CompareResponse)
def compare(req: CompareRequest) -> CompareResponse:
    if req.base_run_id not in RUN_STORE:
        raise HTTPException(status_code=404, detail=f"Base run '{req.base_run_id}' not found")
    if req.scenario_run_id not in RUN_STORE:
        raise HTTPException(status_code=404, detail=f"Scenario run '{req.scenario_run_id}' not found")
    return compute_compare(RUN_STORE[req.base_run_id], RUN_STORE[req.scenario_run_id])


@app.post("/api/assistant", response_model=AssistantResponse)
def assistant(req: AssistantRequest) -> AssistantResponse:
    return run_assistant(
        req=req,
        network=NETWORK,
        run_store=RUN_STORE,
        execute_optimise=execute_optimise,
        compute_compare=compute_compare,
    )


# Optionally serve built frontend if present
_FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if _FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=str(_FRONTEND_DIST), html=True), name="frontend")
