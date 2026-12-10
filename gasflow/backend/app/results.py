from __future__ import annotations

import pyomo.environ as pyo

from .api_schemas import (
    AggregateKpis,
    CostBreakdown,
    DemandResult,
    NetworkTopology,
    PipelineFlowResult,
    ScenarioConfig,
    StorageResult,
    SupplyResult,
    YearResult,
)
from .model import GJ_PER_TJ

FLOW_EPS = 1e-6


def _val(var) -> float:
    v = pyo.value(var)
    if v is None:
        return 0.0
    return 0.0 if abs(v) < FLOW_EPS else float(v)


def extract_results(
    model: pyo.ConcreteModel,
    network: NetworkTopology,
    scenario: ScenarioConfig,
) -> tuple[AggregateKpis, dict[int, YearResult]]:
    """Extract per-year and aggregate results from an optimally solved Pyomo model."""
    years_out: dict[int, YearResult] = {}

    total_prod_cost = 0.0
    total_trans_cost = 0.0
    total_stor_cost = 0.0
    total_unserved_cost = 0.0
    total_demand_tj = 0.0
    total_served_tj = 0.0
    total_unserved_tj = 0.0

    overall_max_util = 0.0
    bottleneck_pipe: str | None = None
    bottleneck_year: int | None = None

    pipe_meta = {p.id: p for p in network.pipelines}
    supply_meta = {s.id: s for s in network.supply_sources}
    demand_meta = {d.id: d for d in network.demand_centres}
    storage_meta = {st.id: st for st in network.storage_facilities}

    for t in sorted(network.years):
        days = int(network.days_per_year[t])
        gj_factor = days * GJ_PER_TJ

        supply_res: dict[str, SupplyResult] = {}
        yr_prod_tj_d = 0.0
        yr_prod_cost = 0.0
        for s_id, s_spec in supply_meta.items():
            prod = _val(model.prod[s_id, t])
            max_p = float(pyo.value(model.max_prod[s_id, t]))
            unit_c = float(pyo.value(model.prod_cost[s_id, t]))
            cost_aud = prod * gj_factor * unit_c
            yr_prod_tj_d += prod
            yr_prod_cost += cost_aud
            supply_res[s_id] = SupplyResult(
                supply_id=s_id,
                node=s_spec.node,
                production=round(prod, 4),
                max_production=round(max_p, 4),
                utilisation=round(prod / max_p, 4) if max_p > 0 else 0.0,
                unit_cost=round(unit_c, 4),
                annual_cost_aud=round(cost_aud, 2),
            )

        demand_res: dict[str, DemandResult] = {}
        yr_dem_tj_d = 0.0
        yr_srv_tj_d = 0.0
        yr_unsrv_tj_d = 0.0
        yr_unserved_cost = 0.0
        for d_id, d_spec in demand_meta.items():
            dem = float(pyo.value(model.demand[d_id, t]))
            srv = _val(model.served[d_id, t])
            unsrv = _val(model.unserved[d_id, t])
            u_cost = unsrv * gj_factor * float(scenario.unserved_penalty)
            yr_dem_tj_d += dem
            yr_srv_tj_d += srv
            yr_unsrv_tj_d += unsrv
            yr_unserved_cost += u_cost
            demand_res[d_id] = DemandResult(
                demand_id=d_id,
                node=d_spec.node,
                demand=round(dem, 4),
                served=round(srv, 4),
                unserved=round(unsrv, 4),
                served_pct=round((srv / dem) * 100.0, 2) if dem > 0 else 100.0,
                unserved_cost_aud=round(u_cost, 2),
            )

        pipe_res: dict[str, PipelineFlowResult] = {}
        yr_trans_cost = 0.0
        yr_max_util = 0.0
        congested: list[str] = []
        for p_id, p_spec in pipe_meta.items():
            fwd = _val(model.flow_fwd[p_id, t])
            bwd = _val(model.flow_bwd[p_id, t])
            cap = float(pyo.value(model.pipe_cap[p_id, t]))
            p_cfg = scenario.pipelines[p_id]
            vol = fwd + bwd
            net = fwd - bwd
            if fwd > FLOW_EPS and fwd >= bwd:
                direction = "forward"
                tariff_applied = p_cfg.tariff_fwd
            elif bwd > FLOW_EPS:
                direction = "backward"
                tariff_applied = p_cfg.tariff_bwd
            else:
                direction = "inactive"
                tariff_applied = p_cfg.tariff_fwd

            util = (vol / cap) if cap > 0 else 0.0
            if util > yr_max_util:
                yr_max_util = util
            if util > overall_max_util:
                overall_max_util = util
                bottleneck_pipe = p_id
                bottleneck_year = t
            if util >= 0.80:
                congested.append(p_id)

            yr_trans_cost += (fwd * p_cfg.tariff_fwd + bwd * p_cfg.tariff_bwd) * gj_factor
            exp_planned = p_cfg.expansion_capacity > 0 and p_cfg.commissioning_year is not None
            exp_active = exp_planned and t >= p_cfg.commissioning_year  # type: ignore[operator]

            pipe_res[p_id] = PipelineFlowResult(
                pipeline_id=p_id,
                from_node=p_spec.from_node,
                to_node=p_spec.to_node,
                flow_fwd=round(fwd, 4),
                flow_bwd=round(bwd, 4),
                net_flow=round(net, 4),
                direction=direction,
                volume=round(vol, 4),
                capacity=round(cap, 4),
                base_capacity=round(p_cfg.base_capacity, 4),
                expansion_capacity=round(p_cfg.expansion_capacity, 4),
                expansion_active=exp_active,
                expansion_planned=exp_planned,
                commissioning_year=p_cfg.commissioning_year,
                utilisation=round(util, 4),
                tariff_applied=round(tariff_applied, 4),
            )

        stor_res: dict[str, StorageResult] = {}
        yr_stor_cost = 0.0
        for k_id, k_spec in storage_meta.items():
            inj = _val(model.inj[k_id, t])
            wdr = _val(model.wdr[k_id, t])
            inv = _val(model.inv[k_id, t])
            k_cfg = scenario.storage[k_id]
            s_cost = (inj * k_cfg.injection_cost + wdr * k_cfg.withdrawal_cost) * gj_factor
            yr_stor_cost += s_cost
            stor_res[k_id] = StorageResult(
                storage_id=k_id,
                node=k_spec.node,
                injection=round(inj, 4),
                withdrawal=round(wdr, 4),
                end_inventory=round(inv, 4),
                min_inventory=round(k_cfg.min_inventory, 4),
                max_inventory=round(k_cfg.max_inventory, 4),
                utilisation=round(inv / k_cfg.max_inventory, 4) if k_cfg.max_inventory > 0 else 0.0,
                annual_cost_aud=round(s_cost, 2),
            )

        yr_total_cost = yr_prod_cost + yr_trans_cost + yr_stor_cost + yr_unserved_cost
        total_prod_cost += yr_prod_cost
        total_trans_cost += yr_trans_cost
        total_stor_cost += yr_stor_cost
        total_unserved_cost += yr_unserved_cost
        total_demand_tj += yr_dem_tj_d * days
        total_served_tj += yr_srv_tj_d * days
        total_unserved_tj += yr_unsrv_tj_d * days

        years_out[t] = YearResult(
            year=t,
            days=days,
            total_production_tj_d=round(yr_prod_tj_d, 4),
            total_demand_tj_d=round(yr_dem_tj_d, 4),
            total_served_tj_d=round(yr_srv_tj_d, 4),
            total_unserved_tj_d=round(yr_unsrv_tj_d, 4),
            max_pipeline_utilisation=round(yr_max_util, 4),
            congested_pipelines=congested,
            costs=CostBreakdown(
                production_aud=round(yr_prod_cost, 2),
                transport_aud=round(yr_trans_cost, 2),
                storage_aud=round(yr_stor_cost, 2),
                unserved_aud=round(yr_unserved_cost, 2),
                total_aud=round(yr_total_cost, 2),
            ),
            supply=supply_res,
            demand=demand_res,
            pipelines=pipe_res,
            storage=stor_res,
        )

    total_sys_cost = total_prod_cost + total_trans_cost + total_stor_cost + total_unserved_cost
    kpis = AggregateKpis(
        total_system_cost_aud=round(total_sys_cost, 2),
        total_production_cost_aud=round(total_prod_cost, 2),
        total_transport_cost_aud=round(total_trans_cost, 2),
        total_storage_cost_aud=round(total_stor_cost, 2),
        total_unserved_cost_aud=round(total_unserved_cost, 2),
        total_demand_pj=round(total_demand_tj / 1000.0, 2),
        total_served_pj=round(total_served_tj / 1000.0, 2),
        total_unserved_pj=round(total_unserved_tj / 1000.0, 2),
        served_pct=round((total_served_tj / total_demand_tj) * 100.0, 2) if total_demand_tj > 0 else 100.0,
        max_pipeline_utilisation=round(overall_max_util, 4),
        bottleneck_pipeline=bottleneck_pipe,
        bottleneck_year=bottleneck_year,
    )
    return kpis, years_out
