# P4: Macro Placement, Keepout Halos and Congestion

## Goal

Understand what **hard macros** are in floorplanning, why **keepout halos** protect their boundaries, which geometric checks must pass, and how macro locations drive wirelength and routing **congestion**.

## Intuition

Imagine storing huge shipping containers (`macros`) inside a warehouse packed with small shelves (`standard cells`). If you park two containers inches apart in the middle of the hall, forklifts cannot pass through the gap and every route detours around them. On silicon, narrow dead corridors and central blockages create metal-routing bottlenecks.

## Concepts

A **hard macro** is a pre-laid-out block—such as an SRAM bank, ROM, or dedicated arithmetic IP—spanning many standard-cell rows and typically occupying lower metal layers inside its footprint.

Around each macro, floorplanners define a keepout border called a **halo**:

- Standard cells cannot be placed inside the macro body or its halo, preserving track room for pins to escape cleanly without violating boundary spacing rules.
- Geometrically, every macro (including its halo) must stay strictly inside the `core` boundary, and no two macros plus their halos may overlap.

Macro placement strongly governs downstream stages:

- **Wirelength (HPWL):** Placing a large macro across the middle of the core splits communicating standard cells apart, forcing long detours around the blockage and raising signal delay.
- **Congestion:** Leaving a cramped channel between two macros concentrates dozens of escaping nets onto a tiny number of metal tracks, causing `GCell overflow` during routing. Keeping macros anchored near core edges with their pins facing inward preserves a single contiguous core region for standard cells.

## Interactive Lab

In the embedded Floorplan Lab below, click **Add macro**, adjust its size and `halo`, and move it by dragging or via keyboard (`Tab` to focus a macro, Arrow keys to step, `Shift+Arrows` for larger steps, `R` to rotate). Intentionally trigger an orange overlap or out-of-core warning, then tuck macros cleanly along the core perimeter to pass the challenge.

[[lab:floorplan]]

## Common mistakes

- Dropping macros in the center of the core, fragmenting standard-cell placement into isolated islands.
- Packing macros right against each other without halo clearance, blocking pin access and creating DRC hotspots.
- Rotating a macro so its pin-dense edge faces the die boundary instead of the logic cluster that talks to it.

## Self-check

1. What is the purpose of a keepout `halo` around a hard macro?

   > **Answer:** It reserves an empty margin around the macro so standard cells do not crowd macro pins, leaving room for pin-escape routing and boundary spacing rules.

2. Why are macros usually placed along the perimeter of the core rather than across its center?

   > **Answer:** Perimeter placement leaves a single contiguous region for standard cells and avoids forcing signal wires to detour around central obstacles.

3. Which two geometric checks must hold for a valid macro floorplan?

   > **Answer:** Every macro (plus halo) must lie completely inside the `core`, and no two macro+halo boxes may overlap.

4. What happens during routing if two macros leave only a tiny channel between them?

   > **Answer:** Nets escaping from macro pins compete for too few metal tracks in the narrow gap, causing severe local congestion and `GCell overflow`.

## Further reading

- [OpenROAD Docs — Macro Placement](https://openroad.readthedocs.io/)
- [OpenLane 2 Docs — Working with Macros](https://openlane2.readthedocs.io/)
- [Yosys Docs — Memory Inference & Mapping](https://yosyshq.readthedocs.io/projects/yosys/en/latest/)
