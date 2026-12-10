# GasFlow — Australian East Coast Gas Market Simulator (2027–2030)

GasFlow is a self-contained local web application that simulates the Australian East Coast gas transmission network across 2027–2030 using a **joint 4-year linear program (LP)** solved with **Pyomo + HiGHS (`highspy`)**.

## Quick Start (Single Command)

### Prerequisites
- Python 3.11+ and [`uv`](https://docs.astral.sh/uv/)
- Node.js 18+ and `npm`

### Run Everything
```bash
cd gasflow
./start.sh
```
This installs/syncs dependencies if needed, launches FastAPI on `http://localhost:8000`, and launches the Vite React dashboard on `http://localhost:5173`.

### Optional AI Analyst
Copy `.env.example` to `.env` and add your `OPENAI_API_KEY`:
```bash
cp .env.example .env
```
The application is **100% functional without an OpenAI key**; when absent, the collapsible AI Market Analyst panel gracefully displays as disabled.

---

## Architecture

```
gasflow/
  start.sh                 # Single-command startup (FastAPI + Vite)
  .env.example             # Optional OPENAI_API_KEY config
  README.md                # Setup, architecture, assumptions, limitations
  MODEL_FORMULATION.md     # Complete LP math formulation & unit conversions
  DEMO_SCRIPT.md           # Two-minute live demo walkthrough
  backend/
    pyproject.toml         # Python deps managed via uv
    app/
      main.py              # FastAPI app, CORS, in-memory run store, routes
      data/                # Synthetic network topology & 4 calibrated scenarios (JSON)
      scenario.py          # Scenario loading & network consistency validation
      model.py             # Pyomo ConcreteModel (sets, params, variables)
      constraints.py       # Nodal mass balance, capacities, storage, expansion timing
      objective.py         # 4-year total system cost minimisation (AUD)
      solver.py            # HiGHS (appsi_highs) execution & TerminationCondition check
      results.py           # Flow, demand, storage, cost & utilisation extraction
      agent.py             # Optional OpenAI tool-calling analyst
      api_schemas.py       # Pydantic request/response schemas
    tests/
      test_optimisation.py # Math & physics tests + hand-calculated analytical case
      test_api.py          # FastAPI endpoint & input validation tests
  frontend/
    src/
      App.tsx api.ts types.ts
      components/
        Header.tsx KpiStrip.tsx NetworkMap.tsx ScenarioPanel.tsx
        ComparePanel.tsx Charts.tsx AssistantPanel.tsx
```

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Service health & AI assistant availability |
| `GET` | `/api/network` | Network topology, coordinates, and static metadata |
| `GET` | `/api/scenarios` | List preset scenarios (`base`, `demand_growth`, `pipeline_expansion`, `supply_disruption`) |
| `GET` | `/api/scenarios/{id}` | Retrieve full assumptions for a preset scenario |
| `POST` | `/api/optimise` | Validate scenario, solve 4-year LP via HiGHS, return status, solve time, KPIs & per-year results |
| `GET` | `/api/results/{run_id}` | Retrieve a previously solved run from in-memory store |
| `POST` | `/api/compare` | Compare a retained base run against an alternative scenario run |
| `POST` | `/api/assistant` | Optional OpenAI tool-calling analyst with visible execution steps |

---

## Running Tests

```bash
cd gasflow/backend
uv run pytest -v
```
Tests verify nodal mass balance, supply/pipeline capacities, bidirectional flow (strictly zero simultaneous counterflows and working flow reversal), storage inventory balance with leap-year day conversions, expansion commissioning-year timing, explicit non-optimal/infeasible termination handling, API validation, scenario regressions, and an independently hand-calculated 2-node, 2-year analytical case.

---

## Key Assumptions & Limitations

- **Annual Aggregation vs. Seasonal Storage**: Each year is represented by an annual average daily rate (`TJ/day`) scaled by calendar days (`365` in 2027/2029/2030, `366` in 2028). Consequently, intra-year winter demand peaks (especially in Victoria and NSW) and seasonal storage cycling are smoothed out; Iona underground storage operates as a multi-year strategic reserve rather than a seasonal summer-injection / winter-withdrawal buffer.
- **Exogenous Capacity Expansions**: Pipeline expansions (capacity and commissioning year) are scenario inputs rather than endogenous mixed-integer investment decisions with capital expenditure.
- **Synthetic Market Data**: Capacities, basin decline curves, demands, and tariffs are synthetic and calibrated to illustrate realistic East Coast market dynamics (Gippsland decline, Gladstone LNG dominance, north-to-south MSP congestion).
- **In-Memory State**: Optimisation runs are stored in process memory without a database and reset when the backend restarts.

See [`MODEL_FORMULATION.md`](./MODEL_FORMULATION.md) for the complete mathematical specification.
