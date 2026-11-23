import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PHYSICAL_FLOW_STAGES,
  PHYSICAL_LAB_IDS,
  PHYSICAL_LABS,
} from "../lib/physical/labs";

test("PHYSICAL_FLOW_STAGES covers Netlist -> Floorplan -> Placement -> CTS -> Routing -> Signoff in order", () => {
  assert.deepEqual(
    PHYSICAL_FLOW_STAGES.map((s) => s.id),
    ["netlist", "floorplan", "placement", "cts", "routing", "signoff"],
  );
});

test("Floorplan, Placement, and Routing link to sub-routes while CTS and Signoff are marked intro", () => {
  const byId = new Map(PHYSICAL_FLOW_STAGES.map((s) => [s.id, s]));

  assert.equal(byId.get("floorplan")?.href, "#/physical/floorplan");
  assert.equal(byId.get("placement")?.href, "#/physical/placement");
  assert.equal(byId.get("routing")?.href, "#/physical/routing");

  assert.equal(byId.get("cts")?.kind, "intro");
  assert.equal(byId.get("cts")?.badge?.vi, "giới thiệu");
  assert.equal(byId.get("cts")?.href, undefined);

  assert.equal(byId.get("signoff")?.kind, "intro");
  assert.equal(byId.get("signoff")?.badge?.vi, "giới thiệu");
  assert.equal(byId.get("signoff")?.href, undefined);
});

test("PHYSICAL_LABS exposes floorplan, placement, and routing specs with bilingual real-flow notes", () => {
  assert.deepEqual(PHYSICAL_LAB_IDS, ["floorplan", "placement", "routing"]);
  assert.deepEqual(
    PHYSICAL_LABS.map((l) => l.id),
    ["floorplan", "placement", "routing"],
  );
  for (const lab of PHYSICAL_LABS) {
    assert.ok(lab.title.vi.length > 0 && lab.title.en.length > 0);
    assert.ok(lab.realFlowDiff.vi.length > 0 && lab.realFlowDiff.en.length > 0);
  }
});
