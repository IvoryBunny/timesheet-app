from __future__ import annotations

import copy
import pytest
import pyomo.environ as pyo

from app.api_schemas import (
    DemandCentreSpec,
    NetworkTopology,
    NodeSpec,
    PipelineParams,
    PipelineTopology,
    ScenarioConfig,
    StorageFacilitySpec,
    StorageParams,
    SupplyParams,
    SupplySourceSpec,
)
from app.model import build_model, effective_pipeline_capacity
from app.results import extract_results
from app.scenario import load_network, load_scenarios, validate_scenario_against_network
from app.solver import solve_model


@pytest.fixture(scope="module")
def network() -> NetworkTopology:
    return load_network()


@pytest.fixture(scope="module")
def scenarios() -> dict[str, ScenarioConfig]:
    return load_scenarios()


def _solve_scenario(network: NetworkTopology, scenario: ScenarioConfig):
    validate_scenario_against_network(scenario, network)
    model = build_model(network, scenario)
    outcome = solve_model(model)
    kpis, years = extract_results(model, network, scenario) if outcome.is_optimal else (None, {})
    return model, outcome, kpis, years


def test_analytical_two_node_two_year_hand_calculated():
    """Independently hand-calculated 2-node, 2-year LP verifying:
    - Multi-year storage arbitrage (inject in 2027 to cover 2028 supply deficit)
    - Leap-year duration conversion (365 days in 2027, 366 days in 2028)
    - Exogenous pipeline expansion commissioning in 2028 (100 -> 120 TJ/d)
    - Unserved demand when demand (130) exceeds expanded pipe cap (120)
    - Exact AUD cost breakdown:
        2027: prod=$164,300,000 + trans=$29,200,000 + stor=$732,000 + unserved=$0 = $194,232,000
        2028: prod=$183,000,000 + trans=$43,920,000 + stor=$2,196,000 + unserved=$183,000,000 = $412,116,000
        Grand Total = $606,348,000 AUD
    """
    net = NetworkTopology(
        years=[2027, 2028],
        days_per_year={2027: 365, 2028: 366},
        units={"flow": "TJ/day", "inventory": "TJ", "price": "AUD/GJ", "cost": "AUD"},
        nodes=[
            NodeSpec(id="A", name="Node A", short_name="A", type="basin", state="QLD", x=0, y=0, description=""),
            NodeSpec(id="B", name="Node B", short_name="B", type="demand", state="NSW", x=100, y=0, description=""),
        ],
        pipelines=[
            PipelineTopology(id="P1", name="Pipe 1", short_name="P1", from_node="A", to_node="B", is_major=True)
        ],
        supply_sources=[SupplySourceSpec(id="S1", name="Supply 1", node="A")],
        demand_centres=[DemandCentreSpec(id="D1", name="Demand 1", node="B")],
        storage_facilities=[StorageFacilitySpec(id="K1", name="Storage 1", node="A")],
    )
    sc = ScenarioConfig(
        id="analytical",
        name="Analytical Test",
        unserved_penalty=50.0,
        supply={
            "S1": SupplyParams(
                max_production={2027: 110.0, 2028: 100.0},
                cost={2027: 5.0, 2028: 5.0},
            )
        },
        demand={"D1": {2027: 80.0, 2028: 130.0}},
        pipelines={
            "P1": PipelineParams(
                base_capacity=100.0,
                tariff_fwd=1.0,
                tariff_bwd=1.2,
                expansion_capacity=20.0,
                commissioning_year=2028,
            )
        },
        storage={
            "K1": StorageParams(
                max_inventory=20000.0,
                min_inventory=0.0,
                initial_inventory=3660.0,
                min_terminal_inventory=0.0,
                max_injection=50.0,
                max_withdrawal=50.0,
                injection_cost=0.2,
                withdrawal_cost=0.3,
            )
        },
    )

    _, outcome, kpis, years = _solve_scenario(net, sc)
    assert outcome.is_optimal
    assert outcome.status == "optimal"

    # 2027 assertions
    y27 = years[2027]
    assert y27.pipelines["P1"].capacity == pytest.approx(100.0)
    assert y27.pipelines["P1"].flow_fwd == pytest.approx(80.0, abs=1e-4)
    assert y27.pipelines["P1"].flow_bwd == pytest.approx(0.0, abs=1e-4)
    assert y27.demand["D1"].served == pytest.approx(80.0, abs=1e-4)
    assert y27.demand["D1"].unserved == pytest.approx(0.0, abs=1e-4)
    assert y27.storage["K1"].injection == pytest.approx(3660.0 / 365.0, abs=1e-3)
    assert y27.storage["K1"].withdrawal == pytest.approx(0.0, abs=1e-4)
    assert y27.storage["K1"].end_inventory == pytest.approx(7320.0, abs=1e-2)
    assert y27.supply["S1"].production == pytest.approx(80.0 + 3660.0 / 365.0, abs=1e-3)
    assert y27.costs.production_aud == pytest.approx(164_300_000.0, rel=1e-6)
    assert y27.costs.transport_aud == pytest.approx(29_200_000.0, rel=1e-6)
    assert y27.costs.storage_aud == pytest.approx(732_000.0, rel=1e-6)
    assert y27.costs.unserved_aud == pytest.approx(0.0, abs=1e-2)
    assert y27.costs.total_aud == pytest.approx(194_232_000.0, rel=1e-6)

    # 2028 assertions
    y28 = years[2028]
    assert y28.pipelines["P1"].capacity == pytest.approx(120.0)
    assert y28.pipelines["P1"].expansion_active is True
    assert y28.pipelines["P1"].flow_fwd == pytest.approx(120.0, abs=1e-4)
    assert y28.demand["D1"].served == pytest.approx(120.0, abs=1e-4)
    assert y28.demand["D1"].unserved == pytest.approx(10.0, abs=1e-4)
    assert y28.supply["S1"].production == pytest.approx(100.0, abs=1e-4)
    assert y28.storage["K1"].withdrawal == pytest.approx(20.0, abs=1e-4)
    assert y28.storage["K1"].end_inventory == pytest.approx(0.0, abs=1e-2)
    assert y28.costs.production_aud == pytest.approx(183_000_000.0, rel=1e-6)
    assert y28.costs.transport_aud == pytest.approx(43_920_000.0, rel=1e-6)
    assert y28.costs.storage_aud == pytest.approx(2_196_000.0, rel=1e-6)
    assert y28.costs.unserved_aud == pytest.approx(183_000_000.0, rel=1e-6)
    assert y28.costs.total_aud == pytest.approx(412_116_000.0, rel=1e-6)

    assert kpis is not None
    assert kpis.total_system_cost_aud == pytest.approx(606_348_000.0, rel=1e-6)


def test_nodal_mass_balance_all_scenarios(network, scenarios):
    for sid, sc in scenarios.items():
        _, outcome, _, years = _solve_scenario(network, sc)
        assert outcome.is_optimal, f"{sid} did not solve optimally"
        for t, yr in years.items():
            for node in network.nodes:
                nid = node.id
                inflow = (
                    sum(s.production for s in yr.supply.values() if s.node == nid)
                    + sum(p.flow_fwd for p in yr.pipelines.values() if p.to_node == nid)
                    + sum(p.flow_bwd for p in yr.pipelines.values() if p.from_node == nid)
                    + sum(st.withdrawal for st in yr.storage.values() if st.node == nid)
                )
                outflow = (
                    sum(d.served for d in yr.demand.values() if d.node == nid)
                    + sum(p.flow_fwd for p in yr.pipelines.values() if p.from_node == nid)
                    + sum(p.flow_bwd for p in yr.pipelines.values() if p.to_node == nid)
                    + sum(st.injection for st in yr.storage.values() if st.node == nid)
                )
                assert inflow == pytest.approx(outflow, abs=1e-2), (
                    f"Mass balance violated at {nid} in {t} ({sid}): in={inflow}, out={outflow}"
                )


def test_supply_and_pipeline_capacities_and_demand_satisfaction(network, scenarios):
    for sid, sc in scenarios.items():
        _, outcome, _, years = _solve_scenario(network, sc)
        assert outcome.is_optimal
        for t, yr in years.items():
            for s_id, s_res in yr.supply.items():
                assert 0.0 <= s_res.production <= sc.supply[s_id].max_production[t] + 1e-4

            for p_id, p_res in yr.pipelines.items():
                p_cfg = sc.pipelines[p_id]
                expected_cap = effective_pipeline_capacity(
                    p_cfg.base_capacity, p_cfg.expansion_capacity, p_cfg.commissioning_year, t
                )
                assert p_res.capacity == pytest.approx(expected_cap)
                assert p_res.flow_fwd >= 0.0
                assert p_res.flow_bwd >= 0.0
                assert p_res.flow_fwd + p_res.flow_bwd <= expected_cap + 1e-4

            for d_id, d_res in yr.demand.items():
                dem = sc.demand[d_id][t]
                assert d_res.served >= 0.0
                assert d_res.unserved >= 0.0
                assert d_res.served <= dem + 1e-4
                assert d_res.served + d_res.unserved == pytest.approx(dem, abs=1e-3)


def test_bidirectional_no_counterflows_and_reversal_works(network, scenarios):
    # 1. Verify zero simultaneous counterflows across all scenarios & pipelines
    for sid, sc in scenarios.items():
        _, outcome, _, years = _solve_scenario(network, sc)
        assert outcome.is_optimal
        for t, yr in years.items():
            for p_id, p_res in yr.pipelines.items():
                assert not (p_res.flow_fwd > 1e-4 and p_res.flow_bwd > 1e-4), (
                    f"Simultaneous counterflow on {p_id} in {t} ({sid})"
                )

    # 2. Construct a scenario that forces flow reversal on EGP (Sydney -> Gippsland)
    #    by cutting Gippsland production to 0 in 2029 while expanding MSP so Sydney has surplus
    rev_sc = copy.deepcopy(scenarios["base"])
    rev_sc.id = "reversal_test"
    rev_sc.supply["gippsland"].max_production[2029] = 0.0
    rev_sc.pipelines["msp"].expansion_capacity = 400.0
    rev_sc.pipelines["msp"].commissioning_year = 2029
    rev_sc.pipelines["swqp"].expansion_capacity = 400.0
    rev_sc.pipelines["swqp"].commissioning_year = 2029

    _, outcome, _, years = _solve_scenario(network, rev_sc)
    assert outcome.is_optimal
    # EGP is defined gippsland -> sydney; in 2027 it flows forward, in 2029 it must reverse (backward)
    assert years[2027].pipelines["egp"].direction == "forward"
    assert years[2027].pipelines["egp"].flow_fwd > 50.0
    assert years[2029].pipelines["egp"].direction == "backward"
    assert years[2029].pipelines["egp"].flow_bwd > 50.0
    assert years[2029].pipelines["egp"].flow_fwd == pytest.approx(0.0, abs=1e-4)


def test_storage_inventory_balance_and_bounds(network, scenarios):
    for sid, sc in scenarios.items():
        _, outcome, _, years = _solve_scenario(network, sc)
        assert outcome.is_optimal
        for k_id, k_cfg in sc.storage.items():
            prev_inv = k_cfg.initial_inventory
            sorted_years = sorted(network.years)
            for t in sorted_years:
                st = years[t].storage[k_id]
                days = network.days_per_year[t]
                # No simultaneous injection and withdrawal
                assert not (st.injection > 1e-4 and st.withdrawal > 1e-4)
                assert 0.0 <= st.injection <= k_cfg.max_injection + 1e-4
                assert 0.0 <= st.withdrawal <= k_cfg.max_withdrawal + 1e-4
                expected_inv = prev_inv + days * (st.injection - st.withdrawal)
                assert st.end_inventory == pytest.approx(expected_inv, abs=1.0)
                assert k_cfg.min_inventory - 1e-3 <= st.end_inventory <= k_cfg.max_inventory + 1e-3
                prev_inv = st.end_inventory
            # Terminal inventory constraint
            assert prev_inv >= k_cfg.min_terminal_inventory - 1e-3


def test_expansion_commissioning_year_timing(network, scenarios):
    exp_sc = scenarios["pipeline_expansion"]
    _, outcome, _, years = _solve_scenario(network, exp_sc)
    assert outcome.is_optimal

    for t in [2027, 2028]:
        assert years[t].pipelines["msp"].capacity == pytest.approx(320.0)
        assert years[t].pipelines["msp"].expansion_active is False
        assert years[t].pipelines["msp"].expansion_planned is True
    for t in [2029, 2030]:
        assert years[t].pipelines["msp"].capacity == pytest.approx(500.0)
        assert years[t].pipelines["msp"].expansion_active is True
        assert years[t].pipelines["msp"].volume > 320.0  # Actually uses the expanded capacity


def test_infeasible_model_termination_handling(network, scenarios):
    """Force infeasibility via unreachable min_terminal_inventory with zero injection."""
    inf_sc = copy.deepcopy(scenarios["base"])
    inf_sc.id = "infeasible_case"
    inf_sc.storage["iona"].initial_inventory = 5000.0
    inf_sc.storage["iona"].min_terminal_inventory = 20000.0
    inf_sc.storage["iona"].max_injection = 0.0

    _, outcome, kpis, years = _solve_scenario(network, inf_sc)
    assert outcome.is_optimal is False
    assert outcome.status == "infeasible"
    assert kpis is None
    assert years == {}


def test_scenario_regression_meaningful_differences(network, scenarios):
    _, out_base, kpi_base, yrs_base = _solve_scenario(network, scenarios["base"])
    _, out_exp, kpi_exp, yrs_exp = _solve_scenario(network, scenarios["pipeline_expansion"])
    _, out_dem, kpi_dem, _ = _solve_scenario(network, scenarios["demand_growth"])
    _, out_dis, kpi_dis, _ = _solve_scenario(network, scenarios["supply_disruption"])

    assert all(o.is_optimal for o in [out_base, out_exp, out_dem, out_dis])
    assert kpi_base and kpi_exp and kpi_dem and kpi_dis

    # Base case has visible MSP bottleneck in 2029-2030
    assert yrs_base[2029].pipelines["msp"].utilisation >= 0.99
    assert yrs_base[2030].pipelines["msp"].utilisation >= 0.99

    # Pipeline expansion relieves MSP bottleneck, eliminates unserved demand, lowers system cost
    assert kpi_exp.total_system_cost_aud < kpi_base.total_system_cost_aud
    assert kpi_exp.total_unserved_pj < kpi_base.total_unserved_pj
    assert kpi_exp.total_unserved_pj == pytest.approx(0.0, abs=1e-3)
    assert yrs_exp[2029].pipelines["msp"].utilisation < 0.90

    # Demand growth and supply disruption both increase cost and unserved demand vs base
    assert kpi_dem.total_system_cost_aud > kpi_base.total_system_cost_aud
    assert kpi_dem.total_unserved_pj > kpi_base.total_unserved_pj
    assert kpi_dis.total_system_cost_aud > kpi_base.total_system_cost_aud
    assert kpi_dis.total_unserved_pj > kpi_base.total_unserved_pj
