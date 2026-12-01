# P11: Introduction to CTS and Signoff

## Goal

Understand the purpose of **Clock Tree Synthesis (CTS)** in distributing balanced clock edges to sequential elements, grasp full-chip **Signoff** verification (multi-corner STA, DRC, and LVS), and connect them directly to [Setup, hold and critical paths](#/learn/setup-hold) and [DRC, LVS and reproducible portfolios](#/learn/verification-signoff).

## Intuition

Imagine an orchestra of thousands of musicians spread across a stadium waiting for one conductor's beat. Without strategically placed repeater speakers, front-row players hear the beat noticeably earlier than those in the far bleachers. **CTS** builds a balanced clock repeater tree so every flip-flop samples in tight lockstep, while **Signoff** serves as the final dress rehearsal auditing both timing margins and manufacturing safety rules before tape-out.

## Concepts

During **Placement**, tools typically treat the clock network as ideal (zero propagation delay everywhere). **CTS** replaces that ideal wire with a physical network of clock buffers and inverters fanning out to every sequential clock pin:

- **Clock Skew and Insertion Delay:** The travel time from clock root to a flip-flop is *latency (insertion delay)*, while the difference in arrival times across registers is **`clock skew`**. Unwanted skew cuts directly into both checks from [Setup and Hold](#/learn/setup-hold): an early receiving clock shrinks the **setup** window, whereas a late receiving clock invites **hold** violations.
- **Area, Power, and Track Cost:** Adding clock tree buffers consumes placement sites, drives switching power every cycle (tying directly into [PPA](#/learn/ppa)), and reserves clean high-layer routing tracks.

Following CTS and Detailed Routing, the design enters **Signoff**:

1. **RC Extraction and Multi-Corner STA:** Parasitic resistance and capacitance (`SPEF`) are extracted from actual geometry to verify Setup and Hold across PVT (*Process–Voltage–Temperature*) corners.
2. **Physical Signoff (`DRC` & `LVS`):** Foundry Design Rule Checks verify every copper polygon and via spacing, while Layout Versus Schematic confirms extracted netlists match the reference, capturing evidence per [DRC, LVS and reproducible portfolios](#/learn/verification-signoff).

## Interactive Lab

Adjust wire length inside the illustrative timing model below to see how post-route interconnect delay pushes **Setup Slack** into violation, triggering an ECO loop before Signoff can clear:

[[lab:flow-loop]]

## Common mistakes

- Treating hold violations as minor compared to setup failures and skipping fast-corner post-CTS hold checks.
- Chasing absolute zero skew with oversized buffer trees that explode dynamic switching power and worsen routing congestion.
- Checking timing only under nominal (*typical*) conditions instead of worst-case slow and fast PVT corners.

## Self-check

1. What is the primary job of Clock Tree Synthesis (CTS)?

   > **Answer:** To synthesize a balanced buffer/inverter tree distributing clock edges cleanly to every flip-flop with tightly bounded `clock skew` and sharp transition slews.

2. How can unfavorable clock skew impact Setup and Hold paths?

   > **Answer:** An early capture clock edge tightens the **setup** margin, whereas a delayed capture edge makes **hold** violations more likely.

3. Why do timing numbers shift immediately after CTS compared to pre-CTS placement?

   > **Answer:** Clock propagation stops being ideal (`skew = 0`), and newly inserted clock buffers alter local cell positions and wire detours.

4. Name the three core verification pillars required for physical Signoff before GDSII release.

   > **Answer:** Parasitic-extracted multi-corner `STA`, foundry `DRC`, and circuit-equivalence `LVS`.

## How real flows differ

Production tools such as OpenROAD's `TritonCTS` balance clock topologies using calibrated cell drive libraries (`.lib`) and multi-corner parasitic extraction, whereas browser lessons demonstrate the timing concepts at an analytical overview level.

## Further reading

- [Setup, hold and critical paths](#/learn/setup-hold)
- [DRC, LVS and reproducible portfolios](#/learn/verification-signoff)
- [Cell libraries and PPA tradeoffs](#/learn/ppa) · [OpenROAD TritonCTS Docs](https://openroad.readthedocs.io/en/latest/main/README.html)
