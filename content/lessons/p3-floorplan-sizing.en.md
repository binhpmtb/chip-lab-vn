# P3: Die vs Core Sizing, Utilization and Aspect Ratio

## Goal

Distinguish the **die** boundary from the **core** area, understand how **utilization** and **aspect ratio** set target dimensions, and see how core geometry snaps to integer placement rows and sites.

## Intuition

Picture the **core** as an office floor filled with desks (standard cells), while the **die** is the whole building footprint including perimeter hallways (`margin`). You never pack desks across 100% of the floor because teams still need walkways for wiring tracks, timing buffers, and power straps. The fraction of core area occupied by cells is `utilization`.

## Concepts

After RTL synthesis, every standard cell contributes to `totalCellArea`. Given a target `utilization` in `(0, 1)`, the minimum core area required is:

```text
targetCoreArea = totalCellArea / utilization
```

In normalized grid units, a netlist with `totalCellArea = 1200` and `utilization = 0.6` needs at least `1200 / 0.6 = 2000` units of core area.

From that target area, the **aspect ratio** (`AR = coreHeight / coreWidth`) determines the rectangle's proportions:

```text
idealWidth  = sqrt(targetCoreArea / AR)
idealHeight = AR * idealWidth
```

- `AR = 1.0` keeps the core nearly square.
- `AR < 1.0` stretches the core horizontally; `AR > 1.0` makes it taller.

Because standard cells sit inside fixed-height rows (`rowH`) aligned to column sites (`siteW`), tools snap dimensions upward to integer multiples: `coreWidth = ceil(idealWidth / siteW) * siteW` and `coreHeight = ceil(idealHeight / rowH) * rowH`. Rounding up means `achievedUtilization = totalCellArea / (coreWidth * coreHeight)` can differ slightly from the slider target. Finally, adding perimeter space yields die size: `dieWidth = coreWidth + 2 * margin` and `dieHeight = coreHeight + 2 * margin`.

## Interactive Lab

Use the embedded Floorplan Lab below to sweep `utilization` from `0.85` down to `0.60`, vary `aspectRatio` between `0.5` and `2.0`, toggle standard-cell rows, or load your own RTL from the Playground (`localStorage`). Try passing the challenge by hitting **60%–70% achieved utilization**.

[[lab:floorplan]]

## Common mistakes

- Setting `utilization` too high (`> 0.85`) to save area: dense cores starve the router of tracks, forcing costly floorplan re-runs later.
- Confusing **die** area with **core** area: utilization measures cell density inside the core only, excluding the outer `margin`.
- Ignoring row quantization on tiny blocks: snapping up by one extra row can drop `achievedUtilization` noticeably below the requested target.

## Self-check

1. If standard cells total `1500` units and target `utilization = 0.6`, what is `targetCoreArea`?

   > **Answer:** `targetCoreArea = 1500 / 0.6 = 2500` area units.

2. Keeping area constant, what happens to the core shape when `aspectRatio` changes from `1.0` to `2.0`?

   > **Answer:** Core height becomes twice its width, producing a taller, narrower rectangle.

3. Why do practical ASIC flows avoid targeting `utilization = 1.0`?

   > **Answer:** Free core area is needed for clock/timing buffer insertion, filler cells, and metal routing space; `1.0` causes severe congestion and unroutable nets.

4. What normally lives inside the perimeter `margin` between the core boundary and die edge?

   > **Answer:** The I/O pin/pad ring and outer power distribution rings (`VDD`/`VSS`) surrounding the core.

## Further reading

- [OpenROAD Docs — Floorplan Initialization](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 Docs — ASIC Flow Stages](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK Documentation](https://skywater-pdk.readthedocs.io/)
