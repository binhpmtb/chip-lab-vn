import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseHash,
  routeToHash,
  encodeShareCode,
  decodeShareCode,
} from "../lib/navigation";

test("parseHash handles root, learn, lab, exercises, examples, resources, and credits", () => {
  assert.deepEqual(parseHash(""), { view: "learn" });
  assert.deepEqual(parseHash("#/"), { view: "learn" });
  assert.deepEqual(parseHash("#/learn"), { view: "learn" });
  assert.deepEqual(parseHash("#/learn/fsm"), { view: "learn", lessonId: "fsm" });
  assert.deepEqual(parseHash("#/lab"), { view: "lab" });
  assert.deepEqual(parseHash("#/exercises"), { view: "exercises" });
  assert.deepEqual(parseHash("#/exercises/alu"), {
    view: "exercises",
    exerciseId: "alu",
  });
  assert.deepEqual(parseHash("#/examples"), { view: "examples" });
  assert.deepEqual(parseHash("#/resources"), { view: "resources" });
  assert.deepEqual(parseHash("#/credits"), { view: "credits" });
});

test("parseHash resolves #/physical home and sub-routes for floorplan, placement, routing", () => {
  assert.deepEqual(parseHash("#/physical"), { view: "physical" });
  assert.deepEqual(parseHash("#/physical/floorplan"), {
    view: "physical",
    labId: "floorplan",
  });
  assert.deepEqual(parseHash("#/physical/placement"), {
    view: "physical",
    labId: "placement",
  });
  assert.deepEqual(parseHash("#/physical/routing"), {
    view: "physical",
    labId: "routing",
  });
  assert.deepEqual(parseHash("#/physical/unknown-lab"), {
    view: "physical",
  });
});

test("parseHash preserves legacy #code= share URLs and round-trips encoded Verilog", () => {
  const sample = "module top(input a, output y); assign y = ~a; endmodule";
  const encoded = encodeShareCode(sample);
  const parsed = parseHash(`#code=${encodeURIComponent(encoded)}`);
  assert.equal(parsed.view, "lab");
  assert.ok("sharedCode" in parsed && parsed.sharedCode);
  assert.equal(decodeShareCode(parsed.sharedCode!), sample);
});

test("routeToHash formats clean shareable URLs", () => {
  assert.equal(routeToHash({ view: "learn" }), "#/learn");
  assert.equal(routeToHash({ view: "physical" }), "#/physical");
  assert.equal(
    routeToHash({ view: "physical", labId: "placement" }),
    "#/physical/placement",
  );
  assert.equal(
    routeToHash({ view: "exercises", exerciseId: "counter" }),
    "#/exercises/counter",
  );
});
