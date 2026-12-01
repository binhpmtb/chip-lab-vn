# P12: Running Real Flows with OpenLane / OpenROAD and Reading Logs

## Goal

Understand the minimal configuration needed to run a real RTL block through **OpenLane 2 / OpenROAD** (using an open PDK such as SKY130), learn how to audit stage logs systematically, and distinguish browser *educational simulations* from verified *real PDK runs*.

## Intuition

Learning inside browser labs is like practicing inside a flight simulator: you build deep intuition for why high utilization breeds congestion or why longer wires drive setup slack negative. Flying a real aircraft requires real checklists, calibrated tooling (`OpenLane 2` in Docker + `SKY130` PDK), and reading every gauge (stage reports) carefully rather than trusting a single green exit code.

## Concepts

A reproducible OpenLane 2 flow relies on three documented artifacts as outlined in [DRC, LVS and reproducible portfolios](#/learn/verification-signoff):

1. **Verified RTL (`src/top.v`):** Functionally simulated with clean reset, no unexpected `X` states, and no unintended latches.
2. **Flow Configuration (`config.json`) & Constraints (`SDC`):** Specifies `DESIGN_NAME`, Verilog inputs, `CLOCK_PORT`, target `CLOCK_PERIOD`, and sizing targets (`FP_SIZING`, `FP_CORE_UTIL`).
3. **Calibrated PDK (e.g., `sky130A`):** Supplies physical abstract rules (`LEF`), Liberty cell timing/power tables (`.lib`), and foundry `DRC`/`LVS` decks.

Executing `openlane --dockerized config.json` orchestrates **Yosys** (synthesis), **OpenROAD** (Floorplan, Placement, CTS, Routing, and OpenSTA timing), **Magic/KLayout** (`DRC` & GDSII output), and **Netgen** (`LVS`). Crucially, never invent or copy unverified numbers: every reported metric (`WNS`, `TNS`, core dimensions, `DRC` count) must originate from real generated reports alongside the exact command and configuration used.

## Interactive Lab

The panel below displays the repository's live verified-report status (`Chưa có báo cáo thật` / `No real run report yet` when unpopulated) plus an interactive OpenLane log-reading checklist. Follow `docs/PD-REAL-RUN.md` to run a local build and attach genuine results:

[[lab:real-report]]

## Common mistakes

- Borrowing area or timing figures from another chip or blog post instead of inspecting actual generated reports.
- Seeing a GDSII file produced while missing negative `WNS` inside Signoff `STA` reports or leftover Detailed Routing `DRC` errors.
- Changing `CLOCK_PERIOD` or PDK versions without saving the matching `config.json`, making results impossible to reproduce.

## Self-check

1. What minimum fields must an OpenLane `config.json` provide for a synchronous RTL design?

   > **Answer:** Top module name (`DESIGN_NAME`), Verilog source paths (`VERILOG_FILES`), `CLOCK_PORT`, `CLOCK_PERIOD`, and floorplan utilization settings (`FP_CORE_UTIL`).

2. Inside OpenLane, which tools handle physical implementation vs. final layout-vs-schematic checks?

   > **Answer:** **OpenROAD** (with OpenSTA) executes floorplan, placement, CTS, routing, and timing analysis; **Netgen** checks `LVS` while **Magic/KLayout** check foundry `DRC`.

3. Why must educational simulator numbers never be cited as fabrication signoff proof?

   > **Answer:** Educational browser labs run simplified normalized grids and linear formulas without real foundry PDK rules or extracted RC corners.

4. When an OpenLane run finishes with negative `WNS`, what should you inspect first?

   > **Answer:** Open the post-route `STA` worst-path report to determine whether slack loss stems from deep combinational logic, excessive wire detour, or an overly aggressive `CLOCK_PERIOD`.

## Further reading

- [OpenLane 2 Documentation — Getting Started](https://openlane2.readthedocs.io/en/latest/getting_started/newcomers/index.html)
- [OpenROAD Docs](https://openroad.readthedocs.io/en/latest/main/README.html)
- [DRC, LVS and reproducible portfolios](#/learn/verification-signoff) · Follow `docs/PD-REAL-RUN.md` in this repository to execute a real run.
