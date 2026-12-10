from __future__ import annotations

import copy
import json
import os
from typing import Any, Callable

from openai import OpenAI

from .api_schemas import (
    AssistantRequest,
    AssistantResponse,
    AssistantStep,
    CompareResponse,
    NetworkTopology,
    OptimiseResponse,
    ScenarioConfig,
)
from .scenario import validate_scenario_against_network

SYSTEM_PROMPT = """You are GasFlow Analyst, an Australian East Coast gas market optimisation assistant (2027-2030).
You help users inspect scenario assumptions, modify market/pipeline/supply/demand/storage parameters, run the Pyomo/HiGHS linear programming optimiser, and compare results against the base case.

Available pipeline IDs: surat_wall, wall_gladstone, rbp, swqp, cooper_moomba, msp, map, egp, longford_melb, swp_vic, otway_iona, sea_gas, tgp.
Available supply IDs: surat_bowen, cooper, otway, gippsland.
Available demand IDs: gladstone_lng, brisbane, sydney, melbourne, adelaide, hobart.
Available storage IDs: iona.
Model years: 2027, 2028, 2029, 2030.

Always use the provided tools to read assumptions, apply parameter updates, run the real LP optimiser, and compare against the base case. Never invent numbers — cite only numbers returned by the tools. Keep your final response concise, quantitative, and clear (AUD billions/millions, TJ/day, PJ, % utilisation)."""

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_current_assumptions",
            "description": "Read the current scenario assumptions (pipelines, supply, demand, storage) and summary of the active optimisation run if available.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_scenario_parameters",
            "description": "Update one or more scenario parameters: pipeline capacity/expansion/commissioning year/tariffs, supply max production or cost, demand, or storage bounds.",
            "parameters": {
                "type": "object",
                "properties": {
                    "scenario_name": {
                        "type": "string",
                        "description": "Optional descriptive name for the modified scenario.",
                    },
                    "pipeline_updates": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "pipeline_id": {"type": "string"},
                                "base_capacity": {"type": "number"},
                                "expansion_capacity": {"type": "number"},
                                "commissioning_year": {"type": ["integer", "null"]},
                                "tariff_fwd": {"type": "number"},
                                "tariff_bwd": {"type": "number"},
                            },
                            "required": ["pipeline_id"],
                        },
                    },
                    "demand_updates": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "demand_id": {"type": "string"},
                                "year": {"type": "integer"},
                                "value_tj_d": {"type": "number"},
                            },
                            "required": ["demand_id", "year", "value_tj_d"],
                        },
                    },
                    "supply_updates": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "supply_id": {"type": "string"},
                                "year": {"type": "integer"},
                                "max_production": {"type": "number"},
                                "cost": {"type": "number"},
                            },
                            "required": ["supply_id", "year"],
                        },
                    },
                    "storage_updates": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "storage_id": {"type": "string"},
                                "max_inventory": {"type": "number"},
                                "min_inventory": {"type": "number"},
                                "initial_inventory": {"type": "number"},
                                "min_terminal_inventory": {"type": "number"},
                                "max_injection": {"type": "number"},
                                "max_withdrawal": {"type": "number"},
                                "injection_cost": {"type": "number"},
                                "withdrawal_cost": {"type": "number"},
                            },
                            "required": ["storage_id"],
                        },
                    },
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "run_optimisation",
            "description": "Run the 4-year Pyomo/HiGHS gas market LP optimisation on the current (possibly updated) scenario.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "compare_with_base",
            "description": "Compare the latest optimisation run against the retained base case run.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
]


def is_assistant_enabled() -> bool:
    return bool(os.getenv("OPENAI_API_KEY", "").strip())


def run_assistant(
    req: AssistantRequest,
    network: NetworkTopology,
    run_store: dict[str, OptimiseResponse],
    execute_optimise: Callable[[ScenarioConfig], OptimiseResponse],
    compute_compare: Callable[[OptimiseResponse, OptimiseResponse], CompareResponse],
) -> AssistantResponse:
    """Execute the OpenAI tool-calling analyst loop and return visible execution steps."""
    if not is_assistant_enabled():
        return AssistantResponse(
            reply="AI Assistant is unavailable because OPENAI_API_KEY is not configured. You can still edit all scenario parameters manually and run the optimiser directly.",
            steps=[
                AssistantStep(
                    stage="error",
                    title="API key not configured",
                    detail="Set OPENAI_API_KEY in gasflow/.env or your shell environment to enable the AI analyst.",
                )
            ],
            enabled=False,
        )

    steps: list[AssistantStep] = [
        AssistantStep(
            stage="understanding",
            title="Understanding request",
            detail=f"Interpreting: \"{req.message[:140]}\"",
        )
    ]

    working_scenario = copy.deepcopy(req.current_scenario)
    scenario_modified = False
    latest_run: OptimiseResponse | None = (
        run_store.get(req.active_run_id) if req.active_run_id else None
    )
    latest_comparison: CompareResponse | None = None

    client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    model_name = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

    messages: list[dict[str, Any]] = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": req.message},
    ]

    try:
        for _ in range(8):
            response = client.chat.completions.create(
                model=model_name,
                messages=messages,  # type: ignore[arg-type]
                tools=TOOLS,  # type: ignore[arg-type]
                tool_choice="auto",
                temperature=0.1,
            )
            msg = response.choices[0].message
            if not msg.tool_calls:
                steps.append(
                    AssistantStep(
                        stage="complete",
                        title="Analysis ready",
                        detail="Synthesised solver results and recommendations.",
                    )
                )
                return AssistantResponse(
                    reply=msg.content or "Completed analysis.",
                    steps=steps,
                    updated_scenario=working_scenario if scenario_modified else None,
                    optimisation_result=latest_run if scenario_modified or latest_run != run_store.get(req.active_run_id or "") else None,
                    comparison=latest_comparison,
                    enabled=True,
                )

            messages.append(
                {
                    "role": "assistant",
                    "content": msg.content,
                    "tool_calls": [
                        {
                            "id": tc.id,
                            "type": "function",
                            "function": {
                                "name": tc.function.name,
                                "arguments": tc.function.arguments,
                            },
                        }
                        for tc in msg.tool_calls
                    ],
                }
            )

            for tc in msg.tool_calls:
                fn_name = tc.function.name
                args = json.loads(tc.function.arguments or "{}")
                tool_output: dict[str, Any]

                if fn_name == "get_current_assumptions":
                    active_summary = None
                    if latest_run and latest_run.kpis:
                        active_summary = {
                            "run_id": latest_run.run_id,
                            "status": latest_run.status,
                            "kpis": latest_run.kpis.model_dump(),
                            "congested_by_year": {
                                str(y): yr.congested_pipelines
                                for y, yr in latest_run.years.items()
                            },
                            "msp_by_year": {
                                str(y): yr.pipelines["msp"].model_dump()
                                for y, yr in latest_run.years.items()
                                if "msp" in yr.pipelines
                            },
                        }
                    tool_output = {
                        "scenario": working_scenario.model_dump(),
                        "active_run_summary": active_summary,
                    }

                elif fn_name == "update_scenario_parameters":
                    changes: list[str] = []
                    candidate = copy.deepcopy(working_scenario)
                    if args.get("scenario_name"):
                        candidate.name = str(args["scenario_name"])
                    for pu in args.get("pipeline_updates", []):
                        pid = pu["pipeline_id"]
                        if pid not in candidate.pipelines:
                            raise ValueError(f"Unknown pipeline_id: {pid}")
                        p_cfg = candidate.pipelines[pid]
                        if "base_capacity" in pu and pu["base_capacity"] is not None:
                            p_cfg.base_capacity = float(pu["base_capacity"])
                            changes.append(f"{pid} base_cap={p_cfg.base_capacity} TJ/d")
                        if "expansion_capacity" in pu and pu["expansion_capacity"] is not None:
                            p_cfg.expansion_capacity = float(pu["expansion_capacity"])
                            changes.append(f"{pid} expansion=+{p_cfg.expansion_capacity} TJ/d")
                        if "commissioning_year" in pu:
                            p_cfg.commissioning_year = (
                                int(pu["commissioning_year"])
                                if pu["commissioning_year"] is not None
                                else None
                            )
                            changes.append(f"{pid} commissioning={p_cfg.commissioning_year}")
                        if "tariff_fwd" in pu and pu["tariff_fwd"] is not None:
                            p_cfg.tariff_fwd = float(pu["tariff_fwd"])
                        if "tariff_bwd" in pu and pu["tariff_bwd"] is not None:
                            p_cfg.tariff_bwd = float(pu["tariff_bwd"])

                    for du in args.get("demand_updates", []):
                        did = du["demand_id"]
                        yr = int(du["year"])
                        if did not in candidate.demand:
                            raise ValueError(f"Unknown demand_id: {did}")
                        candidate.demand[did][yr] = float(du["value_tj_d"])
                        changes.append(f"{did} {yr} demand={du['value_tj_d']} TJ/d")

                    for su in args.get("supply_updates", []):
                        sid = su["supply_id"]
                        yr = int(su["year"])
                        if sid not in candidate.supply:
                            raise ValueError(f"Unknown supply_id: {sid}")
                        if "max_production" in su and su["max_production"] is not None:
                            candidate.supply[sid].max_production[yr] = float(su["max_production"])
                            changes.append(f"{sid} {yr} max_prod={su['max_production']} TJ/d")
                        if "cost" in su and su["cost"] is not None:
                            candidate.supply[sid].cost[yr] = float(su["cost"])
                            changes.append(f"{sid} {yr} cost=${su['cost']}/GJ")

                    for stu in args.get("storage_updates", []):
                        kid = stu["storage_id"]
                        if kid not in candidate.storage:
                            raise ValueError(f"Unknown storage_id: {kid}")
                        st_cfg = candidate.storage[kid]
                        for field in (
                            "max_inventory",
                            "min_inventory",
                            "initial_inventory",
                            "min_terminal_inventory",
                            "max_injection",
                            "max_withdrawal",
                            "injection_cost",
                            "withdrawal_cost",
                        ):
                            if field in stu and stu[field] is not None:
                                setattr(st_cfg, field, float(stu[field]))
                                changes.append(f"{kid} {field}={stu[field]}")

                    validated = ScenarioConfig.model_validate(candidate.model_dump())
                    validate_scenario_against_network(validated, network)
                    working_scenario = validated
                    scenario_modified = True
                    steps.append(
                        AssistantStep(
                            stage="updating",
                            title="Updated scenario parameters",
                            detail=", ".join(changes) if changes else "Applied scenario updates.",
                        )
                    )
                    tool_output = {"status": "updated", "changes": changes}

                elif fn_name == "run_optimisation":
                    latest_run = execute_optimise(working_scenario)
                    latest_comparison = None
                    steps.append(
                        AssistantStep(
                            stage="optimising",
                            title=f"Optimised via HiGHS ({latest_run.status})",
                            detail=(
                                f"Solved in {latest_run.solve_time_ms:.1f} ms — "
                                f"total cost ${latest_run.kpis.total_system_cost_aud / 1e9:.3f}B, "
                                f"unserved {latest_run.kpis.total_unserved_pj:.2f} PJ."
                                if latest_run.is_optimal and latest_run.kpis
                                else latest_run.message
                            ),
                        )
                    )
                    tool_output = {
                        "run_id": latest_run.run_id,
                        "status": latest_run.status,
                        "is_optimal": latest_run.is_optimal,
                        "solve_time_ms": latest_run.solve_time_ms,
                        "kpis": latest_run.kpis.model_dump() if latest_run.kpis else None,
                        "years_summary": {
                            str(y): {
                                "cost_aud": yr.costs.total_aud,
                                "unserved_tj_d": yr.total_unserved_tj_d,
                                "max_util": yr.max_pipeline_utilisation,
                                "congested": yr.congested_pipelines,
                                "msp_util": yr.pipelines["msp"].utilisation if "msp" in yr.pipelines else None,
                                "msp_vol": yr.pipelines["msp"].volume if "msp" in yr.pipelines else None,
                                "swqp_vol": yr.pipelines["swqp"].volume if "swqp" in yr.pipelines else None,
                            }
                            for y, yr in latest_run.years.items()
                        },
                    }

                elif fn_name == "compare_with_base":
                    base_run = run_store.get(req.base_run_id) if req.base_run_id else None
                    if not base_run or not latest_run:
                        tool_output = {"error": "Base run or latest run is not available for comparison."}
                    elif not base_run.is_optimal or not latest_run.is_optimal:
                        tool_output = {"error": "Cannot compare non-optimal runs."}
                    else:
                        latest_comparison = compute_compare(base_run, latest_run)
                        steps.append(
                            AssistantStep(
                                stage="comparing",
                                title="Compared against base case",
                                detail=(
                                    f"Cost delta: ${latest_comparison.cost_delta_aud / 1e6:+,.1f}M "
                                    f"({latest_comparison.cost_delta_pct:+.2f}%), "
                                    f"unserved delta: {latest_comparison.unserved_delta_pj:+.2f} PJ."
                                ),
                            )
                        )
                        tool_output = latest_comparison.model_dump()
                else:
                    tool_output = {"error": f"Unknown tool: {fn_name}"}

                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc.id,
                        "content": json.dumps(tool_output),
                    }
                )

        return AssistantResponse(
            reply="Completed tool execution.",
            steps=steps,
            updated_scenario=working_scenario if scenario_modified else None,
            optimisation_result=latest_run,
            comparison=latest_comparison,
            enabled=True,
        )
    except Exception as exc:
        steps.append(
            AssistantStep(
                stage="error",
                title="Assistant error",
                detail=str(exc),
            )
        )
        return AssistantResponse(
            reply=f"The assistant encountered an error: {exc}",
            steps=steps,
            updated_scenario=working_scenario if scenario_modified else None,
            optimisation_result=latest_run,
            comparison=latest_comparison,
            enabled=True,
        )
