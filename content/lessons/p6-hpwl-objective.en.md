# P6: HPWL and Objective Functions in Placement

## Goal

Understand how **HPWL** estimates interconnect length, why placement objectives balance wirelength against overlap penalties, and how wire cost connects to [Cell libraries and PPA tradeoffs](#/learn/ppa).

## Intuition

Picture each electrical net as an elastic band pulling connected standard cells together. Stacking every cell on a single coordinate shrinks wirelength to zero, yet physical silicon cannot hold two gates in the same space. Placement therefore balances two opposing tendencies: attracting connected cells while spreading them apart onto legal sites.

## Concepts

Before detailed routing runs, a placer does not know exact metal paths. Instead, it evaluates **Half-Perimeter Wirelength (HPWL)** for each net:

```text
HPWL(net) = (max_x - min_x) + (max_y - min_y)
```

Here `(min_x, min_y)` and `(max_x, max_y)` form the smallest axis-aligned bounding box covering every pin on that net. For two- or three-pin nets, HPWL matches an ideal rectilinear Steiner tree; for four or more pins, it acts as a fast lower-bound estimate because interior branches are omitted.

To prevent the netlist from collapsing to a single point, the placement objective pairs wirelength with an overlap or density penalty plus fixed perimeter I/O anchors:

```text
Cost = HPWL + λ × OverlapArea
```

Weight `λ` governs the tradeoff: small penalties allow temporary overlap while cells explore better neighborhoods, and subsequent legalization forces `OverlapArea` to `0`. Shorter HPWL generally lowers parasitic wire capacitance, helping both delay margins in [Setup, hold and critical paths](#/learn/setup-hold) and dynamic power in [PPA](#/learn/ppa).

## Interactive Lab

Placement Lab below starts in the P6 preset: **HPWL bounding boxes** are shown and **Legalize** is initially unchecked so you can inspect overlap before snapping to rows. Switch from *Random* to *Force-Directed*, click a net to inspect its bounding box, and toggle **Apply Legalize** to watch overlap drop to `0`.

[[lab:placement:p6]]

## Common mistakes

- Minimizing HPWL without I/O anchors or overlap penalties, which collapses all cells into one spot.
- Treating HPWL as exact post-route metal length: congested regions force detours and vias beyond the bounding box.
- Judging global placement quality without legalizing first, since heavy overlap hides artificially low HPWL.

## Self-check

1. A net connects pins at `(1, 2)`, `(5, 2)`, and `(3, 7)`. What is its HPWL?

   > **Answer:** `max_x - min_x = 5 - 1 = 4` and `max_y - min_y = 7 - 2 = 5`, so `HPWL = 4 + 5 = 9`.

2. Why must placement objectives include overlap/density penalties alongside HPWL?

   > **Answer:** Without a spreading penalty or anchors, placing every cell at the same coordinate trivially minimizes HPWL while creating an unmanufacturable layout.

3. After running Legalize on a global placement, what typically happens to overlap and HPWL?

   > **Answer:** Overlap drops to `0`, while HPWL usually increases slightly as overlapping cells shift onto discrete rows and sites.

4. For a 5-pin net, is HPWL an exact length or a lower bound for a rectilinear Steiner tree?

   > **Answer:** It is a lower bound because the half-perimeter omits internal Steiner branch segments needed to reach interior pins.

## How real flows differ

Industrial analytical placers scale to millions of cells using smooth electrostatic or density-gradient formulations, fast multi-pin Steiner estimators, and Liberty-driven timing weights rather than the small pairwise overlap check used in this educational lab.

## Further reading

- [OpenROAD — Global & Detailed Placement (GPL / DPL)](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 — Placement Stage](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK Documentation](https://skywater-pdk.readthedocs.io/)
