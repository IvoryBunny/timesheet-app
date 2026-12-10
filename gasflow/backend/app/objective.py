from __future__ import annotations

import pyomo.environ as pyo


def add_objective(m: pyo.ConcreteModel) -> None:
    """Minimise total 4-year system cost in AUD.

    Unit conversion:
      flow (TJ/day) * days[t] (days/year) * 1000 (GJ/TJ) * unit_cost (AUD/GJ) = AUD
    """

    def total_cost_rule(model: pyo.ConcreteModel):
        prod_cost = sum(
            model.prod_cost[s, t] * model.prod[s, t] * model.days[t] * model.gj_per_tj
            for s in model.S
            for t in model.T
        )
        transport_cost = sum(
            (model.tariff_fwd[p] * model.flow_fwd[p, t] + model.tariff_bwd[p] * model.flow_bwd[p, t])
            * model.days[t]
            * model.gj_per_tj
            for p in model.P
            for t in model.T
        )
        storage_cost = sum(
            (model.stor_inj_cost[k] * model.inj[k, t] + model.stor_wdr_cost[k] * model.wdr[k, t])
            * model.days[t]
            * model.gj_per_tj
            for k in model.K
            for t in model.T
        )
        unserved_cost = sum(
            model.unserved_penalty * model.unserved[d, t] * model.days[t] * model.gj_per_tj
            for d in model.D
            for t in model.T
        )
        return prod_cost + transport_cost + storage_cost + unserved_cost

    m.total_system_cost = pyo.Objective(rule=total_cost_rule, sense=pyo.minimize)
