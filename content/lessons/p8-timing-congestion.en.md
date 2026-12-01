# P8: Timing-Driven and Congestion-Aware Placement

## Goal

Understand why minimizing total **HPWL alone is not enough**, and learn the core ideas behind **timing-driven** placement ([Setup, hold and critical paths](#/learn/setup-hold)) and **congestion-aware** spreading ([Cell libraries and PPA tradeoffs](#/learn/ppa)).

## Intuition

If every popular shop crowds onto one tiny intersection to shorten straight-line distances, traffic gridlocks immediately even though total road distance looks tiny. On a chip, packing tightly interconnected gates into one corner can exhaust local metal routing tracks or stretch a single critical path so far that data misses the sampling clock edge.

## Concepts

A pure wirelength placer treats all nets equally and checks only cell footprints, creating two major blind spots:

1. **Timing-driven placement:** As covered in [Setup, hold and critical paths](#/learn/setup-hold), maximum clock frequency is capped by the slowest critical path rather than average wirelength. Longer wires add resistive and capacitive delay. Timing-driven placers therefore assign **higher weights** to nets with tight or negative timing slack, pulling critical cells closer even if non-critical nets stretch slightly.
2. **Congestion-aware placement:** Even when cell overlap is `0`, clustering high-fanout cells into a narrow zone floods local metal tracks with pin access and crossing nets. Unchecked congestion causes routing overflow or long detours, hurting both delay and dynamic power in [PPA](#/learn/ppa).

Conceptually, placers divide the core into a **bin grid** to monitor local cell/pin density and inflate spacing or redistribute cells out of hot bins before handing off to routing.

## Interactive Lab

Placement Lab below loads the P8 preset: **78% utilization**, **bin density/congestion heatmap** enabled, and **longest-net highlights** turned on as an educational wirelength proxy (*not* real STA delay). Slide **Target utilization** down from `80%` toward `60%` to watch hot bins (`>=85%`) and longest-net HPWL respond, then click **Export to Routing Lab** to test downstream routability.

[[lab:placement:p8]]

## Common mistakes

- Pushing utilization too high just to shrink die area without watching congestion, leading to unroutable hotspots later.
- Celebrating low total HPWL while ignoring one stretched net lying on a timing-critical path.
- Equating raw HPWL with actual timing delay: real delay depends on driver strength, load capacitance, wire parasitics, and PVT corners.

## Self-check

1. How can two placements share the exact same total HPWL while one fails setup timing?

   > **Answer:** Total HPWL averages across the chip and can hide a single overly long critical path whose arrival time exceeds the clock period.

2. Does zero cell overlap (`Overlap = 0`) guarantee that detailed routing will finish cleanly?

   > **Answer:** No; dense pin clusters or too many net bounding boxes crossing one region can still saturate local routing tracks.

3. How does a timing-driven placer treat critical nets compared with high-slack nets?

   > **Answer:** It increases net weights on critical paths to pull those cells closer, trading slight lengthening on non-critical nets with spare slack.

4. Why does spreading cells out of congested bins help the router?

   > **Answer:** It lowers local pin density and track demand per GCell, reducing overflow and avoiding long detours.

## How real flows differ

Production placers invoke Liberty-backed (`.lib`) Static Timing Analysis with wire RC delay models to compute exact path slack and couple fast trial global-routing congestion maps directly into analytical spreading and buffer sizing loops, rather than using the simple bin occupancy and longest-HPWL proxy shown here.

## Further reading

- [OpenROAD — Timing-Driven & Routability-Driven Placement](https://openroad.readthedocs.io/en/latest/main/README.html)
- [OpenLane 2 — Congestion & STA Flow](https://openlane2.readthedocs.io/)
- [SKY130 Open PDK](https://skywater-pdk.readthedocs.io/)
