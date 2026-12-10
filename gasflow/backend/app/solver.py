from __future__ import annotations

import time
from dataclasses import dataclass

import pyomo.environ as pyo
from pyomo.contrib.appsi.base import TerminationCondition as AppsiTC
from pyomo.contrib.appsi.solvers import Highs


@dataclass
class SolveOutcome:
    status: str
    is_optimal: bool
    solve_time_ms: float
    message: str


def solve_model(model: pyo.ConcreteModel) -> SolveOutcome:
    """Solve the Pyomo LP with HiGHS and explicitly check TerminationCondition."""
    solver = Highs()
    solver.config.load_solution = False
    solver.config.stream_solver = False

    start = time.perf_counter()
    results = solver.solve(model)
    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)

    tc = results.termination_condition
    if tc == AppsiTC.optimal:
        solver.load_vars()
        return SolveOutcome(
            status="optimal",
            is_optimal=True,
            solve_time_ms=elapsed_ms,
            message="Solved to global optimality via HiGHS.",
        )

    status_map = {
        AppsiTC.infeasible: "infeasible",
        AppsiTC.infeasibleOrUnbounded: "infeasible_or_unbounded",
        AppsiTC.unbounded: "unbounded",
        AppsiTC.maxTimeLimit: "time_limit",
        AppsiTC.maxIterations: "iteration_limit",
    }
    status_str = status_map.get(tc, str(tc).lower())
    return SolveOutcome(
        status=status_str,
        is_optimal=False,
        solve_time_ms=elapsed_ms,
        message=f"Solver did not reach optimality: termination_condition={status_str}.",
    )
