# GasFlow — Two-Minute Live Demo Script

**Goal:** Identify the emerging East Coast transmission bottleneck in 2029–2030, expand the Moomba to Sydney Pipeline (MSP) from 2029 using the AI analyst (or manual config), and quantify the resulting flow, congestion, and cost improvements.

---

## 0:00 – 0:30 · Orient & Identify the Bottleneck (Base Case)

1. Open GasFlow at `http://localhost:5173`. The dashboard automatically loads and solves the **Base Case (2027–2030)** via HiGHS (notice the green `Optimal · ~15 ms` badge in the top right).
2. Click through the **Year Selector** (`2027` → `2028` → `2029` → `2030`):
   - In **2027**, Gippsland Basin supplies Melbourne, Hobart, and 290 TJ/d to Sydney via EGP; MSP is lightly loaded (25%, teal) and there is zero unserved demand.
   - In **2029**, Gippsland production declines to 440 TJ/d. **MSP turns bright red at 100.0% utilisation (320 / 320 TJ/d)**, SEA Gas reverses direction (Adelaide → Iona), and **27.0 TJ/d** of demand goes unserved (rising to **107.2 TJ/d** in 2030, totalling **48.98 PJ** unserved and **$68.33B** 4-year system cost).
3. Hover over **MSP** on the SVG map to inspect its flow (`320.0 TJ/d`), capacity (`320 TJ/d`), utilisation (`100.0%`), and tariff (`$1.35/GJ`).

---

## 0:30 – 1:20 · Expand MSP from 2029 via AI Analyst (or Config Panel)

### Path A — With `OPENAI_API_KEY` set (AI Market Analyst):
1. Click **AI Market Analyst** to expand the collapsible assistant panel.
2. Click the suggested prompt (or type):
   > *"Expand MSP by 180 TJ/d from 2029 and compare against the base case"*
3. Watch the visible execution steps stream back:
   - `understanding` → `updating` (`msp expansion=+180 TJ/d, commissioning=2029`) → `optimising` (`HiGHS optimal`) → `comparing` (`vs Base Case`).
4. The dashboard updates automatically with the new solved run.

### Path B — Without `OPENAI_API_KEY` (Manual Config):
1. In the **Scenario Configuration** panel (Pipelines tab), locate **MSP** at the top.
2. Set **Expand (+TJ/d)** to `180` and **From Year** to `2029`.
3. Click **Run Optimisation (Apply Changes)** (or simply switch the preset dropdown to **MSP & SWQP Expansion (2029)**).

---

## 1:20 – 2:00 · Inspect Resulting Flow, Congestion & Cost Changes

1. Look at the **SVG Map** in **2029** and **2030**:
   - **MSP** now displays a **dashed expansion overlay**, drops from red (`100%`) to **teal (`75.4%` in 2029)** and **amber (`87.0%` in 2030)**, carrying **377 TJ/d** in 2029 and **435 TJ/d** in 2030.
   - **SWQP** increases southbound flow from Queensland (`365 → 472 TJ/d` in 2030) to feed the expanded MSP.
   - Verify **2027–2028** remain unchanged (`320 TJ/d` capacity), confirming exogenous commissioning-year timing.
2. Check the **KPI Strip** and **Scenario Comparison Table**:
   - **Unserved Demand** drops from **48.98 PJ → 0.00 PJ** (`-48.98 PJ`).
   - **4-Year Total System Cost** drops from **$68.33B → $66.44B** — a **$1.89B (-2.76%)** reduction in total system cost (largely from eliminating unserved demand penalties).
3. Scroll to the **Charts** below to show the annual Base vs. Active Scenario cost comparison and updated Pipeline Utilisation bar chart.
