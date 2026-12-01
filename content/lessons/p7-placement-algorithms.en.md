# P7: Global → Legalization → Detailed and Force-Directed vs Simulated Annealing

## Goal

Understand the three-stage placement pipeline (**Global → Legalization → Detailed**), compare **Force-Directed** and **Simulated Annealing**, and connect placement quality to [PPA tradeoffs](#/learn/ppa).

## Intuition

Placing standard cells resembles organizing booths in an exhibition hall: first sketch rough neighborhoods across the floor (Global), then align every booth onto numbered aisles with zero overlap (Legalization), and finally swap a few neighboring booths to trim walking distance (Detailed).

## Concepts

A standard placement flow progresses through three stages:

1. **Global Placement:** assigns continuous coordinates inside the core, allowing minor temporary overlap to discover low-wirelength cell clusters.
2. **Legalization:** snaps every cell onto discrete rows (`rowH`) and integer sites (`siteW`), eliminating all overlap (`Overlap = 0`) while preserving relative x-order and minimizing displacement.
3. **Detailed Placement:** performs local cell shifts and swaps within or across adjacent rows to shave off extra HPWL without breaking legality.

Two classic educational algorithms illustrate distinct optimization philosophies:

- **Force-Directed / Quadratic:** models nets as springs pulling connected cells toward their weighted centroid (anchored by fixed I/O pins), interleaved with repulsion passes to spread overlapping cells. It converges quickly and deterministically, though local crowding can trap cells in suboptimal configurations.
- **Simulated Annealing (SA):** proposes random single-cell moves and two-cell swaps while lowering temperature `T` (`T ← α·T`). At higher temperatures, SA occasionally accepts worse moves with probability `exp(-ΔCost / T)` to escape local minima before settling as it cools.

Regardless of algorithm, final wire lengths and cluster shapes directly influence capacitive load in [Setup, hold and critical paths](#/learn/setup-hold) and power/area in [PPA](#/learn/ppa).

## Interactive Lab

Placement Lab below opens directly in **Compare Force vs SA** mode on the same `24-cell` netlist and `seed = 7`. Compare both layouts and their HPWL metrics side by side, experiment with changing the **Seed**, toggle **Legalize** to inspect average displacement, or switch to a single algorithm to scrub through iteration snapshots.

[[lab:placement:p7]]

## Common mistakes

- Skipping legalization before routing, leaving cells off-row or overlapping physically.
- Cooling Simulated Annealing too aggressively (low `α` or too few rounds), freezing the layout in a poor local minimum.
- Assuming one algorithm dominates universally: relative results vary with net connectivity, I/O anchoring, and parameter tuning.

## Self-check

1. What is the canonical order of the three placement stages?

   > **Answer:** Global Placement → Legalization → Detailed Placement.

2. What invariants must Legalization enforce?

   > **Answer:** Every cell sits on a valid row and integer site inside the core with `0` overlap while keeping displacement from global placement minimal.

3. Why does Simulated Annealing sometimes accept moves that increase `Cost`?

   > **Answer:** Accepting occasional uphill moves at high temperature lets the search escape local minima before converging as temperature cools.

4. Why are perimeter I/O pins essential during Force-Directed placement?

   > **Answer:** They act as fixed boundary anchors that pull cells outward toward chip interfaces rather than letting all gates collapse inward.

## How real flows differ

At million-gate scale, Simulated Annealing becomes too slow for full-chip global placement; production flows rely on analytical solvers (quadratic or electrostatic density gradients), Abacus-style legalizers, and multi-pass detailed placement engines rather than the small-scale force and SA loops demonstrated here.

## Further reading

- [OpenROAD — Global & Detailed Placement Docs](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 — Placement Architecture](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK](https://skywater-pdk.readthedocs.io/)
