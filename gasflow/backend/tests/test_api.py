from __future__ import annotations

import copy
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_get_network_and_scenarios():
    r_net = client.get("/api/network")
    assert r_net.status_code == 200
    net = r_net.json()
    assert net["years"] == [2027, 2028, 2029, 2030]
    assert len(net["nodes"]) == 13
    assert len(net["pipelines"]) == 13

    r_list = client.get("/api/scenarios")
    assert r_list.status_code == 200
    ids = {s["id"] for s in r_list.json()}
    assert ids == {"base", "demand_growth", "pipeline_expansion", "supply_disruption"}

    r_base = client.get("/api/scenarios/base")
    assert r_base.status_code == 200
    assert r_base.json()["id"] == "base"

    r_missing = client.get("/api/scenarios/nonexistent")
    assert r_missing.status_code == 404


def test_optimise_get_results_and_compare():
    base_sc = client.get("/api/scenarios/base").json()
    exp_sc = client.get("/api/scenarios/pipeline_expansion").json()

    r_base = client.post("/api/optimise", json={"scenario": base_sc})
    assert r_base.status_code == 200
    base_res = r_base.json()
    assert base_res["is_optimal"] is True
    assert base_res["status"] == "optimal"
    assert base_res["solve_time_ms"] >= 0
    base_run_id = base_res["run_id"]

    # Retrieve stored result
    r_get = client.get(f"/api/results/{base_run_id}")
    assert r_get.status_code == 200
    assert r_get.json()["run_id"] == base_run_id

    r_exp = client.post("/api/optimise", json={"scenario": exp_sc})
    assert r_exp.status_code == 200
    exp_res = r_exp.json()
    assert exp_res["is_optimal"] is True

    # Compare base vs pipeline_expansion
    r_cmp = client.post(
        "/api/compare",
        json={"base_run_id": base_run_id, "scenario_run_id": exp_res["run_id"]},
    )
    assert r_cmp.status_code == 200
    cmp_data = r_cmp.json()
    assert cmp_data["cost_delta_aud"] < 0
    assert cmp_data["unserved_delta_pj"] < 0
    assert len(cmp_data["years"]) == 4


def test_api_input_validation_errors():
    base_sc = client.get("/api/scenarios/base").json()

    # 1. Zero or negative tariff rejected (must be strictly positive)
    bad_tariff = copy.deepcopy(base_sc)
    bad_tariff["pipelines"]["msp"]["tariff_fwd"] = 0.0
    r1 = client.post("/api/optimise", json={"scenario": bad_tariff})
    assert r1.status_code == 422

    # 2. Negative demand rejected
    bad_demand = copy.deepcopy(base_sc)
    bad_demand["demand"]["sydney"]["2027"] = -10.0
    r2 = client.post("/api/optimise", json={"scenario": bad_demand})
    assert r2.status_code == 422

    # 3. Expansion capacity without commissioning year rejected
    bad_exp = copy.deepcopy(base_sc)
    bad_exp["pipelines"]["msp"]["expansion_capacity"] = 100.0
    bad_exp["pipelines"]["msp"]["commissioning_year"] = None
    r3 = client.post("/api/optimise", json={"scenario": bad_exp})
    assert r3.status_code == 422

    # 4. Invalid storage bounds (min > max) rejected
    bad_stor = copy.deepcopy(base_sc)
    bad_stor["storage"]["iona"]["min_inventory"] = 30000.0
    r4 = client.post("/api/optimise", json={"scenario": bad_stor})
    assert r4.status_code == 422

    # 5. Missing pipeline rejected
    bad_pipe = copy.deepcopy(base_sc)
    del bad_pipe["pipelines"]["msp"]
    r5 = client.post("/api/optimise", json={"scenario": bad_pipe})
    assert r5.status_code == 422

    # 6. Unknown run_id returns 404
    assert client.get("/api/results/does-not-exist").status_code == 404


def test_api_infeasible_reported_not_optimal():
    base_sc = client.get("/api/scenarios/base").json()
    inf_sc = copy.deepcopy(base_sc)
    inf_sc["storage"]["iona"]["initial_inventory"] = 5000.0
    inf_sc["storage"]["iona"]["min_terminal_inventory"] = 20000.0
    inf_sc["storage"]["iona"]["max_injection"] = 0.0

    r = client.post("/api/optimise", json={"scenario": inf_sc})
    assert r.status_code == 200
    body = r.json()
    assert body["is_optimal"] is False
    assert body["status"] == "infeasible"
    assert body["kpis"] is None


def test_assistant_graceful_without_api_key(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    base_sc = client.get("/api/scenarios/base").json()
    r = client.post(
        "/api/assistant",
        json={"message": "Expand MSP by 150 TJ/d from 2029", "current_scenario": base_sc},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["enabled"] is False
    assert len(body["steps"]) >= 1
