import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/physical/rng";
import { CELL_LIBRARY, resolveCellDef } from "../lib/physical/cells";
import { netlistToDesign, type YosysNetlist } from "../lib/physical/netlistToDesign";
import { generateGridDesign } from "../lib/physical/generators";

test("mulberry32 returns deterministic floats in [0, 1)", () => {
  const r1 = mulberry32(12345);
  const r2 = mulberry32(12345);
  const r3 = mulberry32(99999);

  const seq1 = Array.from({ length: 20 }, () => r1());
  const seq2 = Array.from({ length: 20 }, () => r2());
  const seq3 = Array.from({ length: 20 }, () => r3());

  assert.deepEqual(seq1, seq2);
  assert.notDeepEqual(seq1, seq3);
  for (const v of seq1) {
    assert.ok(v >= 0 && v < 1, `Expected [0, 1), got ${v}`);
  }

  // Edge seeds (0 and negative 32-bit integer) stay within [0, 1)
  const rZero = mulberry32(0);
  const rNeg = mulberry32(-1);
  for (let i = 0; i < 10; i++) {
    const a = rZero();
    const b = rNeg();
    assert.ok(a >= 0 && a < 1);
    assert.ok(b >= 0 && b < 1);
  }
});

test("illustrative cell library provides 1-row cells in sites and maps Yosys primitives", () => {
  const required = ["INV", "NAND2", "NOR2", "AND2", "OR2", "XOR2", "MUX2", "DFF"];
  for (const name of required) {
    const def = CELL_LIBRARY[name];
    assert.ok(def, `Missing ${name} in CELL_LIBRARY`);
    assert.equal(def.height, 1);
    assert.ok(def.width >= 2);
    assert.ok(def.pins.length >= 2);
  }

  assert.equal(resolveCellDef("$_NOT_")?.type, "INV");
  assert.equal(resolveCellDef("$_AND_")?.type, "AND2");
  assert.equal(resolveCellDef("$_MUX_")?.type, "MUX2");
  assert.equal(resolveCellDef("$_DFF_P_")?.type, "DFF");
  assert.equal(resolveCellDef("$_CUSTOM_UNKNOWN_"), null);
});

test("netlistToDesign maps exact cell/net counts on a fixed Yosys netlist fixture", () => {
  const fixture: YosysNetlist = {
    creator: "Yosys 0.66",
    modules: {
      dut: {
        attributes: { top: "00000000000000000000000000000001" },
        ports: {
          clk: { direction: "input", bits: [2] },
          a: { direction: "input", bits: [3] },
          b: { direction: "input", bits: [4] },
          y: { direction: "output", bits: [6] },
        },
        cells: {
          u_inv: {
            type: "$_NOT_",
            port_directions: { A: "input", Y: "output" },
            connections: { A: [3], Y: [5] },
          },
          u_and: {
            type: "$_AND_",
            port_directions: { A: "input", B: "input", Y: "output" },
            connections: { A: [5], B: [4], Y: [7] },
          },
          u_dff: {
            type: "$_DFF_P_",
            port_directions: { C: "input", D: "input", Q: "output" },
            connections: { C: [2], D: [7], Q: [6] },
          },
        },
        netnames: {
          clk: { bits: [2] },
          a: { bits: [3] },
          b: { bits: [4] },
          a_n: { bits: [5] },
          y: { bits: [6] },
          and_out: { bits: [7] },
        },
      },
    },
  };

  const design = netlistToDesign(fixture);
  assert.equal(design.name, "dut");
  assert.equal(design.warnings.length, 0);
  assert.equal(design.cells.length, 3);
  assert.equal(design.nets.length, 6);

  assert.deepEqual(
    design.cells.map((c) => c.type),
    ["INV", "AND2", "DFF"],
  );

  // Net bit 5 connects u_inv.Y -> u_and.A
  const net5 = design.nets.find((n) => n.name === "a_n");
  assert.ok(net5);
  assert.equal(net5.pinIds.length, 2);
  assert.equal(net5.driverPinId, "c0.Y");

  // Primary output net bit 6 has u_dff.Q and module output port y
  const net6 = design.nets.find((n) => n.name === "y");
  assert.ok(net6);
  assert.equal(net6.driverPinId, "c2.Q");
  assert.deepEqual(net6.ioPorts, [{ name: "y", direction: "output" }]);
});

test("netlistToDesign maps unsupported cell types to generic boxes with warnings and skips constant bits", () => {
  const fixture: YosysNetlist = {
    modules: {
      top: {
        ports: {
          in0: { direction: "input", bits: [2] },
          out0: { direction: "output", bits: [3] },
        },
        cells: {
          u_custom: {
            type: "$_AOI3_",
            port_directions: { A: "input", B: "input", C: "input", Y: "output" },
            connections: { A: [2], B: ["1"], C: ["0"], Y: [3] },
          },
        },
      },
    },
  };

  const design = netlistToDesign(fixture);
  assert.equal(design.cells.length, 1);
  assert.equal(design.nets.length, 2); // Only numeric bits 2 and 3; constants "1"/"0" excluded
  assert.equal(design.warnings.length, 1);
  assert.match(design.warnings[0], /\$_AOI3_/);

  const cell = design.cells[0];
  assert.equal(cell.type, "$_AOI3_");
  assert.equal(cell.isGeneric, true);
  assert.equal(cell.height, 1);
  assert.equal(cell.pins.length, 4);
  assert.equal(cell.pins.find((p) => p.name === "B")?.netId, undefined);
});

test("generateGridDesign is deterministic for identical seeds and varies across seeds", () => {
  const a = generateGridDesign({ rows: 3, cols: 4, seed: 4242, locality: 0.8 });
  const b = generateGridDesign({ rows: 3, cols: 4, seed: 4242, locality: 0.8 });
  const c = generateGridDesign({ rows: 3, cols: 4, seed: 9001, locality: 0.8 });

  assert.equal(a.cells.length, 12);
  assert.ok(a.nets.length > 0);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);

  // Verify every net references existing cell pins consistently
  const pinMap = new Map(a.cells.flatMap((cell) => cell.pins.map((p) => [p.id, p])));
  for (const net of a.nets) {
    assert.ok(net.pinIds.length >= 2);
    for (const pinId of net.pinIds) {
      const pin = pinMap.get(pinId);
      assert.ok(pin, `Missing pin ${pinId}`);
      assert.equal(pin.netId, net.id);
    }
  }
});
