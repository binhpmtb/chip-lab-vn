# P5: I/O Pin Placement and Power Grid Concepts

## Goal

Understand how **I/O pins** are arranged along the four **die** edges, how pin locations anchor downstream placement, and how a **power distribution network (PDN)** conceptually connects rings, stripes, and standard-cell rails.

## Intuition

If the `core` is a factory floor, **I/O pins** are loading docks built along the perimeter fence (`die edge`), while the **power grid** (`VDD`/`VSS`) acts like heavy electrical mains circling the yard with evenly spaced busbars overhead. Well-placed docks shorten material routes; evenly spaced busbars keep voltage steady without blocking signal paths.

## Concepts

Every external signal enters or leaves the chip through an **I/O pin** snapped onto the left, right, top, or bottom `die` edge. During global placement, I/O pins act as **fixed spatial anchors**: cells wired directly to a pin are pulled toward that side of the chip. Grouping related bus pins together along sensible edges—rather than scattering them on opposite sides—cuts wirelength and reduces cross-chip congestion.

Alongside signals, every logic gate requires steady `VDD` and `VSS` supply connections. Conceptually, a chip **power grid** has three tiers:

- **Power Rings:** Wide `VDD` and `VSS` loops circling the outside of the `core` inside the `margin` area.
- **Power Stripes:** Parallel supply trunks spanning across the `core` on upper metal layers, tapping into the rings at both ends to feed the interior evenly.
- **Cell Rails:** Supply tracks running along the top and bottom edges of every standard-cell row, connecting individual gates up to the stripes.

Because stripes consume metal tracks on their layers, engineers trade off grid density—enough copper to limit voltage drop (`IR-drop`) while preserving open routing capacity for signals.

## Interactive Lab

In the embedded Floorplan Lab below, enable the **Illustrative power grid (rings/stripes)** checkbox to inspect the conceptual `VDD`/`VSS` rings and stripes, and drag the `clk`, `rst`, `in`, and `out` pins along all four die edges (or press `Tab` and Arrow keys) to observe perimeter snapping.

[[lab:floorplan]]

## Common mistakes

- Packing too many I/O pins onto one short edge segment, triggering severe local routing congestion near that side of the core.
- Leaving too little `margin` between the `core` and `die` edges to accommodate outer power rings and I/O structures.
- Treating a conceptual 2D ring/stripe diagram as full PDN signoff: real silicon requires current-density checks and technology-backed `IR-drop` analysis.

## Self-check

1. How do I/O pin locations influence standard-cell placement?

   > **Answer:** Pins act as fixed edge anchors that pull connected cells toward matching sides of the core and prevent analytical placers from collapsing cells to a single point.

2. How do **power rings** differ from **power stripes**?

   > **Answer:** Rings loop around the outer perimeter of the core, while stripes bridge across the core interior to distribute supply current from the rings.

3. Why shouldn't designers pack power stripes as densely as possible on every metal layer?

   > **Answer:** Stripes occupy metal routing tracks; overly dense grids starve signal routing of capacity and worsen congestion.

4. Along which boundary are perimeter I/O pins snapped during basic block floorplanning?

   > **Answer:** Along the four outer edges of the `die` (left, right, top, and bottom) surrounding the `core`.

## Further reading

- [OpenROAD Docs — Pin Placement & PDN Generation](https://openroad.readthedocs.io/)
- [OpenLane 2 Docs — Power Delivery Network](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK Documentation](https://skywater-pdk.readthedocs.io/)
