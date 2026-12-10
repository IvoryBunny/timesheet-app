from __future__ import annotations

import pyomo.environ as pyo


def add_constraints(m: pyo.ConcreteModel) -> None:
    """Attach physical, capacity, demand, and storage constraints to the Pyomo model."""
    years = list(m.T)
    first_year = years[0]
    last_year = years[-1]
    prev_year_map = {years[i]: years[i - 1] for i in range(1, len(years))}

    # 1. Nodal mass balance (TJ/day) for every node n and year t:
    #    production + incoming_flows + storage_withdrawals
    #    == served_demand + outgoing_flows + storage_injections
    def nodal_balance_rule(model: pyo.ConcreteModel, n: str, t: int):
        inflow_prod = sum(model.prod[s, t] for s in model.S if model.supply_node[s] == n)
        inflow_pipe = sum(
            model.flow_fwd[p, t] for p in model.P if model.pipe_to[p] == n
        ) + sum(
            model.flow_bwd[p, t] for p in model.P if model.pipe_from[p] == n
        )
        inflow_stor = sum(model.wdr[k, t] for k in model.K if model.storage_node[k] == n)

        outflow_dem = sum(model.served[d, t] for d in model.D if model.demand_node[d] == n)
        outflow_pipe = sum(
            model.flow_fwd[p, t] for p in model.P if model.pipe_from[p] == n
        ) + sum(
            model.flow_bwd[p, t] for p in model.P if model.pipe_to[p] == n
        )
        outflow_stor = sum(model.inj[k, t] for k in model.K if model.storage_node[k] == n)

        return inflow_prod + inflow_pipe + inflow_stor == outflow_dem + outflow_pipe + outflow_stor

    m.nodal_balance = pyo.Constraint(m.N, m.T, rule=nodal_balance_rule)

    # 2. Supply capacity (TJ/day)
    def supply_cap_rule(model: pyo.ConcreteModel, s: str, t: int):
        return model.prod[s, t] <= model.max_prod[s, t]

    m.supply_capacity = pyo.Constraint(m.S, m.T, rule=supply_cap_rule)

    # 3. Shared directional pipeline capacity (TJ/day) — includes exogenous expansion from commissioning year
    def pipe_cap_rule(model: pyo.ConcreteModel, p: str, t: int):
        return model.flow_fwd[p, t] + model.flow_bwd[p, t] <= model.pipe_cap[p, t]

    m.pipeline_capacity = pyo.Constraint(m.P, m.T, rule=pipe_cap_rule)

    # 4. Demand satisfaction (TJ/day): served + unserved == demand (implies served <= demand)
    def demand_balance_rule(model: pyo.ConcreteModel, d: str, t: int):
        return model.served[d, t] + model.unserved[d, t] == model.demand[d, t]

    m.demand_balance = pyo.Constraint(m.D, m.T, rule=demand_balance_rule)

    # 5. Storage inventory balance (TJ): explicit annual-duration conversion via days[t]
    def storage_balance_rule(model: pyo.ConcreteModel, k: str, t: int):
        prev_inv = (
            model.stor_init_inv[k]
            if t == first_year
            else model.inv[k, prev_year_map[t]]
        )
        return model.inv[k, t] == prev_inv + model.days[t] * (model.inj[k, t] - model.wdr[k, t])

    m.storage_balance = pyo.Constraint(m.K, m.T, rule=storage_balance_rule)

    # 6. Storage inventory min/max bounds (TJ)
    def storage_min_inv_rule(model: pyo.ConcreteModel, k: str, t: int):
        return model.inv[k, t] >= model.stor_min_inv[k]

    def storage_max_inv_rule(model: pyo.ConcreteModel, k: str, t: int):
        return model.inv[k, t] <= model.stor_max_inv[k]

    m.storage_min_inv = pyo.Constraint(m.K, m.T, rule=storage_min_inv_rule)
    m.storage_max_inv = pyo.Constraint(m.K, m.T, rule=storage_max_inv_rule)

    # 7. Storage injection and withdrawal rate limits (TJ/day)
    def storage_max_inj_rule(model: pyo.ConcreteModel, k: str, t: int):
        return model.inj[k, t] <= model.stor_max_inj[k]

    def storage_max_wdr_rule(model: pyo.ConcreteModel, k: str, t: int):
        return model.wdr[k, t] <= model.stor_max_wdr[k]

    m.storage_max_inj = pyo.Constraint(m.K, m.T, rule=storage_max_inj_rule)
    m.storage_max_wdr = pyo.Constraint(m.K, m.T, rule=storage_max_wdr_rule)

    # 8. Minimum terminal inventory at end of final year (TJ)
    def storage_terminal_rule(model: pyo.ConcreteModel, k: str):
        return model.inv[k, last_year] >= model.stor_min_term_inv[k]

    m.storage_terminal_inv = pyo.Constraint(m.K, rule=storage_terminal_rule)
