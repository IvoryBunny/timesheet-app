from __future__ import annotations

import pyomo.environ as pyo

from .api_schemas import NetworkTopology, ScenarioConfig
from .constraints import add_constraints
from .objective import add_objective

GJ_PER_TJ = 1000.0


def effective_pipeline_capacity(
    base_capacity: float,
    expansion_capacity: float,
    commissioning_year: int | None,
    year: int,
) -> float:
    if expansion_capacity > 0 and commissioning_year is not None and year >= commissioning_year:
        return base_capacity + expansion_capacity
    return base_capacity


def build_model(network: NetworkTopology, scenario: ScenarioConfig) -> pyo.ConcreteModel:
    """Build the joint multi-year East Coast Gas Market LP model in Pyomo."""
    m = pyo.ConcreteModel(name=f"gasflow_{scenario.id}")

    years = sorted(network.years)
    nodes = [n.id for n in network.nodes]
    pipelines = [p.id for p in network.pipelines]
    supply_sources = [s.id for s in network.supply_sources]
    demand_centres = [d.id for d in network.demand_centres]
    storages = [st.id for st in network.storage_facilities]

    # Sets
    m.T = pyo.Set(initialize=years, ordered=True)
    m.N = pyo.Set(initialize=nodes)
    m.P = pyo.Set(initialize=pipelines)
    m.S = pyo.Set(initialize=supply_sources)
    m.D = pyo.Set(initialize=demand_centres)
    m.K = pyo.Set(initialize=storages)

    # Topology mappings (stored on model for constraint builders)
    m.pipe_from = {p.id: p.from_node for p in network.pipelines}
    m.pipe_to = {p.id: p.to_node for p in network.pipelines}
    m.supply_node = {s.id: s.node for s in network.supply_sources}
    m.demand_node = {d.id: d.node for d in network.demand_centres}
    m.storage_node = {st.id: st.node for st in network.storage_facilities}

    # Parameters
    m.days = pyo.Param(m.T, initialize={t: float(network.days_per_year[t]) for t in years})
    m.gj_per_tj = pyo.Param(initialize=GJ_PER_TJ)
    m.unserved_penalty = pyo.Param(initialize=float(scenario.unserved_penalty))

    m.max_prod = pyo.Param(
        m.S,
        m.T,
        initialize={
            (s, t): float(scenario.supply[s].max_production[t])
            for s in supply_sources
            for t in years
        },
    )
    m.prod_cost = pyo.Param(
        m.S,
        m.T,
        initialize={
            (s, t): float(scenario.supply[s].cost[t])
            for s in supply_sources
            for t in years
        },
    )

    m.demand = pyo.Param(
        m.D,
        m.T,
        initialize={
            (d, t): float(scenario.demand[d][t])
            for d in demand_centres
            for t in years
        },
    )

    m.pipe_cap = pyo.Param(
        m.P,
        m.T,
        initialize={
            (p, t): float(
                effective_pipeline_capacity(
                    scenario.pipelines[p].base_capacity,
                    scenario.pipelines[p].expansion_capacity,
                    scenario.pipelines[p].commissioning_year,
                    t,
                )
            )
            for p in pipelines
            for t in years
        },
    )
    m.tariff_fwd = pyo.Param(
        m.P, initialize={p: float(scenario.pipelines[p].tariff_fwd) for p in pipelines}
    )
    m.tariff_bwd = pyo.Param(
        m.P, initialize={p: float(scenario.pipelines[p].tariff_bwd) for p in pipelines}
    )

    m.stor_max_inv = pyo.Param(
        m.K, initialize={k: float(scenario.storage[k].max_inventory) for k in storages}
    )
    m.stor_min_inv = pyo.Param(
        m.K, initialize={k: float(scenario.storage[k].min_inventory) for k in storages}
    )
    m.stor_init_inv = pyo.Param(
        m.K, initialize={k: float(scenario.storage[k].initial_inventory) for k in storages}
    )
    m.stor_min_term_inv = pyo.Param(
        m.K, initialize={k: float(scenario.storage[k].min_terminal_inventory) for k in storages}
    )
    m.stor_max_inj = pyo.Param(
        m.K, initialize={k: float(scenario.storage[k].max_injection) for k in storages}
    )
    m.stor_max_wdr = pyo.Param(
        m.K, initialize={k: float(scenario.storage[k].max_withdrawal) for k in storages}
    )
    m.stor_inj_cost = pyo.Param(
        m.K, initialize={k: float(scenario.storage[k].injection_cost) for k in storages}
    )
    m.stor_wdr_cost = pyo.Param(
        m.K, initialize={k: float(scenario.storage[k].withdrawal_cost) for k in storages}
    )

    # Decision variables (all non-negative)
    m.prod = pyo.Var(m.S, m.T, domain=pyo.NonNegativeReals)        # TJ/day
    m.flow_fwd = pyo.Var(m.P, m.T, domain=pyo.NonNegativeReals)    # TJ/day
    m.flow_bwd = pyo.Var(m.P, m.T, domain=pyo.NonNegativeReals)    # TJ/day
    m.served = pyo.Var(m.D, m.T, domain=pyo.NonNegativeReals)      # TJ/day
    m.unserved = pyo.Var(m.D, m.T, domain=pyo.NonNegativeReals)    # TJ/day
    m.inj = pyo.Var(m.K, m.T, domain=pyo.NonNegativeReals)         # TJ/day
    m.wdr = pyo.Var(m.K, m.T, domain=pyo.NonNegativeReals)         # TJ/day
    m.inv = pyo.Var(m.K, m.T, domain=pyo.NonNegativeReals)         # TJ

    # Add constraints and objective
    add_constraints(m)
    add_objective(m)

    return m
