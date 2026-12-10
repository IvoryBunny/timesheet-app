# GasFlow — Mathematical Formulation

GasFlow formulates the Australian East Coast gas market (2027–2030) as a **joint multi-year linear program (LP)** solved to global optimality via Pyomo and HiGHS (`highspy`). All four years are optimised simultaneously so inter-temporal decisions—specifically underground gas storage injection and withdrawal at Iona—anticipate future southern supply decline and pipeline bottlenecks.

---

## 1. Sets

| Symbol | Description | Elements in Default Network |
|---|---|---|
| \( \mathcal{T} \) | Ordered set of model years | `2027, 2028, 2029, 2030` |
| \( \mathcal{N} \) | Network nodes (13 total) | Basins: `surat_bowen`, `cooper`, `otway`, `gippsland`; Hubs: `wallumbilla`, `moomba`; Demand: `gladstone_lng`, `brisbane`, `sydney`, `melbourne`, `adelaide`, `hobart`; Storage: `iona` |
| \( \mathcal{P} \) | Bidirectional transmission pipelines (13 total) | `surat_wall`, `wall_gladstone`, `rbp`, `swqp`, `cooper_moomba`, `msp`, `map`, `egp`, `longford_melb`, `swp_vic`, `otway_iona`, `sea_gas`, `tgp` |
| \( \mathcal{S} \) | Gas supply sources (each mapped to a basin node \( n(s) \in \mathcal{N} \)) | `surat_bowen`, `cooper`, `otway`, `gippsland` |
| \( \mathcal{D} \) | Demand centres (each mapped to a demand node \( n(d) \in \mathcal{N} \)) | `gladstone_lng`, `brisbane`, `sydney`, `melbourne`, `adelaide`, `hobart` |
| \( \mathcal{K} \) | Underground storage facilities (mapped to \( n(k) \in \mathcal{N} \)) | `iona` |

Each pipeline \( p \in \mathcal{P} \) has a nominal orientation \( (u_p, v_p) \in \mathcal{N} \times \mathcal{N} \) (`from_node` to `to_node`).

---

## 2. Units & Conversions

- **Daily average flow rates** (production, pipeline flows, demand served/unserved, storage injection/withdrawal): **TJ/day**
- **Storage inventory**: **TJ**
- **Unit prices, tariffs, and penalties**: **AUD/GJ**
- **Objective and annual costs**: **AUD**
- **Exact calendar duration** \( D_t \): `365` days for 2027, 2029, 2030; `366` days for leap year 2028.
- **Energy conversion**: \( \kappa = 1000\ \text{GJ/TJ} \).

A daily flow rate \( x \) (TJ/day) sustained across year \( t \) represents \( D_t \cdot x \) TJ = \( 1000 \cdot D_t \cdot x \) GJ, so at price \( c \) (AUD/GJ) its annual cost is \( 1000 \cdot D_t \cdot c \cdot x \) AUD.

---

## 3. Parameters

- \( \overline{Q}_{s,t} \ge 0 \): maximum production capacity of supply source \( s \) in year \( t \) (TJ/day)
- \( c^{\text{prod}}_{s,t} \ge 0 \): marginal production cost of supply source \( s \) in year \( t \) (AUD/GJ)
- \( L_{d,t} \ge 0 \): gas demand at demand centre \( d \) in year \( t \) (TJ/day)
- \( c^{\text{unserved}} > 0 \): value of lost load / unserved demand penalty (default `50.0` AUD/GJ)
- \( \overline{F}^{\text{base}}_p \ge 0 \): baseline pipeline capacity (TJ/day)
- \( \Delta F_p \ge 0 \), \( t^{\text{comm}}_p \in \mathcal{T} \cup \{\varnothing\} \): exogenous expansion capacity (TJ/day) and commissioning year (not a decision variable)
- Effective pipeline capacity in year \( t \):
  \[
  \overline{F}_{p,t} = \overline{F}^{\text{base}}_p + \begin{cases} \Delta F_p & \text{if } \Delta F_p > 0 \text{ and } t^{\text{comm}}_p \neq \varnothing \text{ and } t \ge t^{\text{comm}}_p \\ 0 & \text{otherwise} \end{cases}
  \]
- \( \tau^{\text{fwd}}_p > 0,\ \tau^{\text{bwd}}_p > 0 \): strictly positive directional transport tariffs (AUD/GJ)
- Storage parameters for \( k \in \mathcal{K} \):
  - \( I^{\text{init}}_k,\ I^{\min}_k,\ I^{\max}_k,\ I^{\text{term}}_k \): initial, min, max, and min terminal inventory (TJ)
  - \( \overline{J}_k,\ \overline{W}_k \): max daily injection and withdrawal rates (TJ/day)
  - \( c^{\text{inj}}_k > 0,\ c^{\text{wdr}}_k > 0 \): strictly positive injection and withdrawal operating costs (AUD/GJ)

---

## 4. Decision Variables (All Non-Negative)

- \( q_{s,t} \ge 0 \): production from supply source \( s \) in year \( t \) (TJ/day)
- \( f^{\text{fwd}}_{p,t} \ge 0 \): forward flow on pipeline \( p \) (\( u_p \to v_p \)) in year \( t \) (TJ/day)
- \( f^{\text{bwd}}_{p,t} \ge 0 \): reverse flow on pipeline \( p \) (\( v_p \to u_p \)) in year \( t \) (TJ/day)
- \( y_{d,t} \ge 0 \): demand served at demand centre \( d \) in year \( t \) (TJ/day)
- \( u_{d,t} \ge 0 \): unserved demand at demand centre \( d \) in year \( t \) (TJ/day)
- \( j_{k,t} \ge 0 \): storage injection at facility \( k \) in year \( t \) (TJ/day)
- \( w_{k,t} \ge 0 \): storage withdrawal at facility \( k \) in year \( t \) (TJ/day)
- \( I_{k,t} \ge 0 \): end-of-year storage inventory at facility \( k \) at end of year \( t \) (TJ)

---

## 5. Objective Function

Minimise total 4-year system cost (AUD):

\[
\min \sum_{t \in \mathcal{T}} \kappa D_t \left[
  \sum_{s \in \mathcal{S}} c^{\text{prod}}_{s,t} q_{s,t}
  + \sum_{p \in \mathcal{P}} \left(\tau^{\text{fwd}}_p f^{\text{fwd}}_{p,t} + \tau^{\text{bwd}}_p f^{\text{bwd}}_{p,t}\right)
  + \sum_{k \in \mathcal{K}} \left(c^{\text{inj}}_k j_{k,t} + c^{\text{wdr}}_k w_{k,t}\right)
  + \sum_{d \in \mathcal{D}} c^{\text{unserved}} u_{d,t}
\right]
\]

**Prevention of Simultaneous Counterflows**: Because \( \tau^{\text{fwd}}_p > 0 \) and \( \tau^{\text{bwd}}_p > 0 \) strictly, any feasible point with \( f^{\text{fwd}}_{p,t} > 0 \) and \( f^{\text{bwd}}_{p,t} > 0 \) can be strictly improved in objective value by subtracting \( \delta = \min(f^{\text{fwd}}_{p,t}, f^{\text{bwd}}_{p,t}) \) from both variables without altering net nodal inflows or violating capacity. Thus at every optimal solution, \( f^{\text{fwd}}_{p,t} \cdot f^{\text{bwd}}_{p,t} = 0 \). By the same argument, \( c^{\text{inj}}_k > 0 \) and \( c^{\text{wdr}}_k > 0 \) guarantee \( j_{k,t} \cdot w_{k,t} = 0 \).

---

## 6. Constraints

1. **Nodal Mass Balance** (\( \forall n \in \mathcal{N},\ t \in \mathcal{T} \)):
   \[
   \sum_{s: n(s)=n} q_{s,t}
   + \sum_{p: v_p=n} f^{\text{fwd}}_{p,t}
   + \sum_{p: u_p=n} f^{\text{bwd}}_{p,t}
   + \sum_{k: n(k)=n} w_{k,t}
   \;=\;
   \sum_{d: n(d)=n} y_{d,t}
   + \sum_{p: u_p=n} f^{\text{fwd}}_{p,t}
   + \sum_{p: v_p=n} f^{\text{bwd}}_{p,t}
   + \sum_{k: n(k)=n} j_{k,t}
   \]

2. **Supply Capacity** (\( \forall s \in \mathcal{S},\ t \in \mathcal{T} \)):
   \[
   q_{s,t} \le \overline{Q}_{s,t}
   \]

3. **Shared Directional Pipeline Capacity** (\( \forall p \in \mathcal{P},\ t \in \mathcal{T} \)):
   \[
   f^{\text{fwd}}_{p,t} + f^{\text{bwd}}_{p,t} \le \overline{F}_{p,t}
   \]

4. **Demand Satisfaction** (\( \forall d \in \mathcal{D},\ t \in \mathcal{T} \)):
   \[
   y_{d,t} + u_{d,t} = L_{d,t}
   \]
   (Together with \( u_{d,t} \ge 0 \), this enforces \( y_{d,t} \le L_{d,t} \).)

5. **Storage Inventory Balance** (\( \forall k \in \mathcal{K},\ t \in \mathcal{T} \)):
   \[
   I_{k,t} = I_{k,t-1} + D_t \cdot (j_{k,t} - w_{k,t}), \quad \text{with } I_{k,t_0 - 1} := I^{\text{init}}_k
   \]

6. **Storage Inventory Bounds & Terminal Floor** (\( \forall k \in \mathcal{K},\ t \in \mathcal{T} \)):
   \[
   I^{\min}_k \le I_{k,t} \le I^{\max}_k, \qquad I_{k, t_{\text{last}}} \ge I^{\text{term}}_k
   \]

7. **Storage Injection & Withdrawal Rate Limits** (\( \forall k \in \mathcal{K},\ t \in \mathcal{T} \)):
   \[
   j_{k,t} \le \overline{J}_k, \qquad w_{k,t} \le \overline{W}_k
   \]

---

## 7. Simplifications & Modelling Assumptions

- **Annual Temporal Resolution**: Each year is modelled as a single steady-state daily average (`TJ/day`) scaled by calendar days (`365`/`366`). Intra-year seasonal peaks (e.g., Victorian winter heating spikes) and daily linepack dynamics are not captured; Iona storage therefore acts as an inter-year strategic buffer rather than a seasonal summer-to-winter cycling facility.
- **Simplified Network Topology**: Regional gathering systems, Queensland LNG export pipelines (GLNG/APLNG/QCLNG), and the Victorian Principal Transmission System (Longford–Melbourne) are aggregated into single representative links.
- **Exogenous Expansions**: Pipeline augmentations are scenario inputs (capacity + commissioning year), not capital-cost-optimised integer investment decisions.
- **Linear Costs & No Compressor Fuel Loss**: Production costs and tariffs are linear and pipeline compressor fuel losses are omitted.
- **Synthetic Data**: Volumes, capacities, and costs are calibrated to reflect realistic Australian East Coast structural dynamics (Gippsland decline, Queensland LNG dominance, north-to-south transmission bottlenecks) rather than confidential commercial contracts.
