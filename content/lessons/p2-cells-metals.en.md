# P2: Standard Cells, Rows, Sites, Metal Layers and Vias

## Goal

Understand the standardized geometry of **standard cells** (uniform height, integer `site` widths, shared power rails), how `rows` tile the core area, and how alternating preferred metal directions (`M1..Mn`) plus `vias` enable dense multi-layer wiring.

## Intuition

If every logic gate came in an arbitrary height and shape, packing millions of gates on silicon would look like fitting irregular cobblestones. Instead, cell libraries standardize every gate as a brick of identical floor height (`rowH`) and integer column multiples (`siteW`), snapping neatly along horizontal aisles that share top and bottom power rails. Above those aisles sit stacked highway overpasses (`metal layers`) dedicated alternately to East-West and North-South traffic so traces cross without colliding.

## Concepts

Modern digital physical layouts stand on two interlocking grids:

- **Standard Cells, Rows, and Sites:** The `core` region is sliced into uniform horizontal bands (`rows` of height `rowH`), each subdivided into minimum placement columns (`sites` of width `siteW`). Standard cells (`INV`, `NAND2`, `DFF`) match `rowH` in height and span integer multiples of `siteW` in width so power/ground rails (`VDD`/`VSS`) abut seamlessly from cell to cell. Cell terminal `pins` typically expose metal geometry on lower layers such as `M1`.
- **Metal Stack and Vias:** To wire dense netlists, routing climbs across multiple vertically insulated conductor layers (`M1`, `M2`, `M3`, `M4`, ...). To minimize crossovers and track blockage, layers enforce **alternating preferred directions**: odd layers (`M1`, `M3`, ...) favor **horizontal** segments, while even layers (`M2`, `M4`, ...) favor **vertical** segments. Switching direction cleanly requires dropping a vertical metal pillar—called a **`via`**—between adjacent layers.

Orthogonal layering allows unrelated signals to cross safely overhead; errors arise only when two distinct nets occupy the same grid track on the same layer (**short**) or pass closer than process design rules permit (**DRC spacing**). See how cell rows emerge in [P3: Die, Core and Utilization](#/learn/p3-floorplan-sizing) and explore multi-layer tracks in [Routing Lab](#/physical/routing).

## Interactive Lab

Inspect how **Floorplan** creates rows and sites, **Placement** snaps standard cells onto legal sites, and **Routing** wires multi-layer metal tracks with vias using the interactive diagram below—or jump straight to [Floorplan Lab](#/physical/floorplan) and [Routing Lab](#/physical/routing):

[[lab:flow-diagram]]

## Common mistakes

- Rotating standard cells by 90° (unlike large macros), breaking row height alignment and shorting horizontal `VDD`/`VSS` rails.
- Treating a `via` as free: excessive vias consume vertical/adjacent track capacity, add resistance, and degrade yield.
- Running long wrong-way jogs on lower metal layers (`M1`), cutting off vertical escape access to neighboring cell pins.

## Self-check

1. Why must standard cells share a fixed height `rowH` and integer multiples of `siteW`?

   > **Answer:** Fixed height and discrete site widths allow seamless row alignment, compact legalization, and continuous shared `VDD`/`VSS` power rails across adjacent cells.

2. Under ChipLab's layer convention, which directions are preferred on odd vs. even metal layers?

   > **Answer:** Odd layers (`M1`, `M3`) prefer horizontal tracks; even layers (`M2`, `M4`) prefer vertical tracks.

3. What role does a `via` play during multi-layer routing, and how does `viaCost` shape routes?

   > **Answer:** A via connects adjacent metal layers vertically. High via cost discourages layer hops and encourages wrong-way detours, whereas balanced via cost lets signals hop layers to follow preferred tracks and clear obstacles.

4. When do two wires on `M2` trigger a `short` violation?

   > **Answer:** Whenever two different nets occupy the same `(x, y)` coordinate on the same layer `M2`.

## Further reading

- [OpenROAD — Rows & Routing Layer Directions](https://openroad.readthedocs.io/en/latest/main/README.html)
- [SKY130 Standard Cell Reference](https://skywater-pdk.readthedocs.io/)
- [Cell libraries and PPA tradeoffs](#/learn/ppa)
