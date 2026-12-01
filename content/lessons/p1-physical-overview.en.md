# P1: Physical Design Overview and Feedback Loops

## Goal

Understand the complete transformation from a synthesized gate-level netlist to manufacturing-ready layout (**Floorplan → Placement → CTS → Routing → Signoff**), and why physical design requires iterative feedback loops rather than a single linear pass.

## Intuition

Think of laying out an industrial park from a wiring list of factories and utility pipes. On paper, you only know which building connects to which (the netlist). Once buildings occupy real land, physical distance creates long pipes, pressure drops, and congested corridors. Whenever a zone runs out of room or misses delivery deadlines, engineers adjust building coordinates or widen corridors and re-verify the entire park.

## Concepts

Following [RTL to a netlist](#/learn/rtl-netlist), **Physical Design** progresses through five interconnected stages:

1. **Floorplan:** Defines `die` and `core` boundaries, slices the core into cell rows and placement sites, locates large macros with keepout halos, snaps perimeter I/O pins, and outlines the conceptual power delivery grid.
2. **Placement:** Assigns thousands to millions of standard cells onto legal rows so wirelength estimates (`HPWL`) stay compact and density hotspots stay balanced.
3. **Clock Tree Synthesis (CTS):** Builds a balanced buffer/inverter clock network reaching every flip-flop with minimal `skew`.
4. **Routing:** Realizes physical metal traces across stacked layers (`M1..Mn`) and `vias`, driving GCell `overflow` and geometric `DRC` errors to zero.
5. **Signoff:** Runs extracted RC Static Timing Analysis (`STA`) across PVT corners alongside full-chip `DRC` and `LVS` before GDSII streamout.

The defining characteristic of physical implementation is the **feedback loop**. Prior to placement and routing, interconnect delay is only a rough statistical estimate. Once actual wires materialize, added wire resistance and capacitance alter arrival times. Negative **Setup Slack** or persistent **routing congestion** triggers a loop back to spread crowded cells, expand core area, relocate macros, or perform targeted **ECO (Engineering Change Order)** fixes.

## Interactive Lab

Select each node inside **FlowDiagram** below to inspect inputs, outputs, iteration triggers, and direct links to matching lessons and interactive labs:

[[lab:flow-diagram]]

Next, drag the **Wire length `L`** slider inside **FlowLoopLab** to observe how longer interconnect pushes `T_arrival` past `T_required`, flipping **Setup Slack** negative and triggering an iteration back to Placement or Floorplan:

[[lab:flow-loop]]

## Common mistakes

- Assuming functional RTL simulation alone proves timing closure once wires have physical length and capacitance.
- Pushing Floorplan utilization too high early on to save silicon area, causing unroutable congestion later.
- Trying to patch every signoff failure manually when root causes lie in macro orientation or RTL pipelining.

## Self-check

1. What are the primary inputs entering the Floorplan stage?

   > **Answer:** A synthesized gate-level netlist, technology/cell abstractions, timing constraints (`SDC`), and target utilization, aspect ratio, and macro specifications.

2. Why must Placement and Routing iterate instead of succeeding in a single blind pass?

   > **Answer:** Real cell coordinates and routed wire detours determine true RC delay and local track demand; negative timing slack or nonzero overflow forces repositioning cells or adding room.

3. If a long data path shows strongly negative Setup Slack, what two physical/architectural levers help resolve it?

   > **Answer:** Pull connected cells closer (or fix congested floorplan detours) during placement, or add pipeline registers / relax clock period.

4. Why must Placement precede Clock Tree Synthesis (CTS)?

   > **Answer:** CTS needs settled flip-flop coordinates before it can construct a physically balanced clock buffer tree.

## How real flows differ

Industrial flows using **OpenROAD** or **OpenLane** evaluate full nonlinear cell/interconnect timing models (`Liberty` + extracted `SPEF` RC networks) across multiple PVT corners, whereas the embedded loop simulator uses a simplified linear formula purely to visualize timing sensitivity.

## Further reading

- [OpenROAD Flow Documentation](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 Architecture](https://openlane2.readthedocs.io/)
- [From RTL to a netlist](#/learn/rtl-netlist) · [Setup, hold and critical paths](#/learn/setup-hold)
