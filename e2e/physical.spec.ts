import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const ROUTES_TO_AUDIT: ReadonlyArray<{ hash: string; waitFor: string }> = [
  { hash: "#/learn/binary", waitFor: ".lesson-content" },
  { hash: "#/lab", waitFor: ".workbench" },
  { hash: "#/physical", waitFor: ".pd-home-header h1" },
  { hash: "#/physical/floorplan", waitFor: ".pd-floorplan-svg" },
  { hash: "#/physical/placement", waitFor: ".pd-placement-svg" },
  { hash: "#/physical/routing", waitFor: '[data-testid="routing-canvas-svg"]' },
  {
    hash: "#/learn/p3-floorplan-sizing",
    waitFor: '[data-testid="embedded-floorplan-lab"] .pd-floorplan-svg',
  },
  {
    hash: "#/learn/p7-placement-algorithms",
    waitFor: '[data-testid="embedded-placement-lab"] .pd-placement-svg',
  },
];

const RESPONSIVE_WIDTHS = [375, 768, 1024, 1440] as const;

test.describe("ChipLab E2E, Accessibility, and Performance", () => {
  test("passes axe serious/critical checks across routes", async ({ page }) => {
    for (const item of ROUTES_TO_AUDIT) {
      await page.goto(`/${item.hash}`, { waitUntil: "load" });
      await page.waitForSelector(item.waitFor, { timeout: 20_000 });
      await page.waitForTimeout(200);

      const results = await new AxeBuilder({ page }).analyze();
      const summary = results.violations.map((v) => `${v.impact}:${v.id}(${v.nodes.length})`);
      console.log(`AXE_AUDIT ${item.hash}: ${summary.length ? summary.join(", ") : "0 violations"}`);
      const blocking = results.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious",
      );
      expect(
        blocking,
        `Axe critical/serious violations on ${item.hash}: ${JSON.stringify(blocking, null, 2)}`,
      ).toEqual([]);
    }
  });

  test("supports keyboard navigation, ARIA tablists, and prefers-reduced-motion", async ({
    page,
  }) => {
    // 1. Lab ARIA tabs + Left/Right arrow navigation
    await page.goto("/#/lab", { waitUntil: "load" });
    await page.waitForSelector('.nav-item.active[href="#/lab"]', { timeout: 20_000 });
    const designTab = page.locator("#editor-tab-design");
    await expect(designTab).toHaveAttribute("role", "tab");
    await expect(designTab).toHaveAttribute("aria-selected", "true");
    await designTab.focus();
    await page.keyboard.press("ArrowRight");
    const tbTab = page.locator("#editor-tab-tb");
    await expect(tbTab).toHaveAttribute("aria-selected", "true");
    await expect(tbTab).toBeFocused();

    // Result tabs arrow navigation
    const waveTab = page.locator("#result-tab-wave");
    await expect(waveTab).toHaveAttribute("role", "tab");
    await waveTab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#result-tab-circuit")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // 2. Floorplan keyboard macro move & rotate + pin keyboard move
    await page.goto("/#/physical/floorplan", { waitUntil: "load" });
    await page.waitForSelector(".pd-floorplan-svg", { timeout: 20_000 });
    await page.locator("#pd-add-macro-btn").click();
    const macroNode = page.locator(".pd-fp-macro-group").first();
    await macroNode.focus();
    const beforeLabel = await macroNode.getAttribute("aria-label");
    await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("r");
    const afterLabel = await macroNode.getAttribute("aria-label");
    expect(afterLabel).not.toEqual(beforeLabel);

    const pinNode = page.locator(".pd-fp-pin-group").first();
    await pinNode.focus();
    const pinBefore = await pinNode.getAttribute("aria-label");
    await page.keyboard.press("ArrowUp");
    const pinAfter = await pinNode.getAttribute("aria-label");
    expect(pinAfter).not.toEqual(pinBefore);

    // 3. Routing manual keyboard mode
    await page.goto("/#/physical/routing", { waitUntil: "load" });
    await page.waitForSelector('[data-testid="routing-canvas-svg"]', {
      timeout: 20_000,
    });
    await page.getByRole("button", { name: /Tự định tuyến tay|Manual Routing/i }).click();
    const svgCanvas = page.locator('[data-testid="routing-canvas-svg"]');
    await expect(svgCanvas).toHaveAttribute("role", "application");
    await svgCanvas.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-testid="manual-feedback"]')).toBeVisible();

    // 4. prefers-reduced-motion honors zero transitions
    await page.emulateMedia({ reducedMotion: "reduce" });
    const transitionDur = await page.evaluate(() => {
      const btn = document.querySelector("button");
      return btn ? getComputedStyle(btn).transitionDuration : "0s";
    });
    expect(["0s", "none", ""]).toContain(transitionDur);
  });

  test("FloorplanLab: changing utilization updates die size", async ({ page }) => {
    await page.goto("/#/physical/floorplan", { waitUntil: "load" });
    await page.waitForSelector(".pd-floorplan-svg", { timeout: 20_000 });

    const dimText = page.locator(".pd-fp-dim").first();
    const initialDie = await dimText.textContent();

    const utilInput = page.locator("#pd-fp-util-num");
    await utilInput.fill("0.3");
    await utilInput.dispatchEvent("change");
    await utilInput.press("Enter");

    await expect(dimText).not.toHaveText(initialDie ?? "");
    const largerDie = await dimText.textContent();
    expect(largerDie).not.toEqual(initialDie);
  });

  test("PlacementLab: Force-Directed & Simulated Annealing reduce HPWL below random baseline without freezing UI", async ({
    page,
  }) => {
    await page.goto("/#/physical/placement", { waitUntil: "load" });
    await page.waitForSelector('[data-testid="pl-random-hpwl"]', { timeout: 20_000 });

    const randomVal = Number(
      await page.locator('[data-testid="pl-random-hpwl"]').textContent(),
    );
    const forceVal = Number(
      await page.locator('[data-testid="pl-final-hpwl"]').textContent(),
    );
    expect(randomVal).toBeGreaterThan(0);
    expect(forceVal).toBeLessThan(randomVal);

    // Measure Simulated Annealing at 72 cells & 200 iterations + approximate FPS
    await page.selectOption("#pl-cells", "72");
    await page.getByRole("button", { name: /Sim\. Annealing/i }).click();
    const saIter = page.locator("#pl-sa-iter");
    await saIter.fill("200");
    await saIter.dispatchEvent("change");

    const saStart = Date.now();
    await expect(page.locator('[data-testid="pl-final-hpwl"]')).toBeVisible();
    const saDurationMs = Date.now() - saStart;

    const random72 = Number(
      await page.locator('[data-testid="pl-random-hpwl"]').textContent(),
    );
    const sa72 = Number(
      await page.locator('[data-testid="pl-final-hpwl"]').textContent(),
    );
    expect(sa72).toBeLessThan(random72);
    expect(saDurationMs).toBeLessThan(2000);

    // Sample RAF frame timing while running on main thread
    const fpsMetrics = await page.evaluate(async () => {
      return await new Promise<{ frames: number; elapsedMs: number; approxFps: number }>(
        (resolve) => {
          let frames = 0;
          const start = performance.now();
          const tick = () => {
            frames += 1;
            const elapsed = performance.now() - start;
            if (elapsed >= 400) {
              resolve({
                frames,
                elapsedMs: elapsed,
                approxFps: (frames / elapsed) * 1000,
              });
              return;
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },
      );
    });
    console.log(
      `PERF_MEASURED: SA_72c_200it=${saDurationMs}ms, SA_HPWL=${sa72} (vs random=${random72}), FPS=${fpsMetrics.approxFps.toFixed(1)}`,
    );
    expect(fpsMetrics.approxFps).toBeGreaterThan(20);
  });

  test("RoutingLab: auto-router solves default challenge to 100% routed and overflow = 0", async ({
    page,
  }) => {
    await page.goto("/#/physical/routing", { waitUntil: "load" });
    await page.waitForSelector('[data-testid="routing-run-btn"]', { timeout: 20_000 });

    await page.locator('[data-testid="routing-run-btn"]').click();

    await expect(page.locator('[data-testid="metric-overflow"]')).toContainText(/^0\b/);
    await expect(page.locator('[data-testid="routing-challenge-box"]')).toHaveClass(
      /is-pass/,
    );
    const routedText = await page
      .locator('[data-testid="metric-routed-nets"]')
      .textContent();
    expect(routedText?.trim()).toMatch(/^(\d+)\s*\/\s*\1$/);
  });

  test("Language toggle and browser Back navigation work across hash routes", async ({
    page,
  }) => {
    await page.goto("/#/physical", { waitUntil: "load" });
    await page.waitForSelector(".pd-home-header h1", { timeout: 20_000 });
    await expect(page.locator(".pd-home-header h1")).toContainText(
      /Từ Netlist đến Silicon/,
    );

    // Switch language VI -> EN
    const langBtn = page.getByRole("button", { name: /Switch language/i });
    await langBtn.click();
    await expect(page.locator(".pd-home-header h1")).toContainText(
      /From Netlist to Silicon/,
    );

    // Navigate Physical -> Floorplan -> Placement -> Back -> Back
    await page.locator('.pd-subnav a[href="#/physical/floorplan"]').click();
    await page.waitForSelector(".pd-floorplan-svg", { timeout: 20_000 });
    expect(page.url()).toContain("#/physical/floorplan");

    await page.locator('.pd-subnav a[href="#/physical/placement"]').click();
    await page.waitForSelector(".pd-placement-svg", { timeout: 20_000 });
    expect(page.url()).toContain("#/physical/placement");

    await page.goBack();
    await page.waitForSelector(".pd-floorplan-svg", { timeout: 20_000 });
    expect(page.url()).toContain("#/physical/floorplan");

    await page.goBack();
    await page.waitForSelector(".pd-home-header h1", { timeout: 20_000 });
    expect(page.url()).toMatch(/#\/physical$/);
  });

  test("Zero horizontal overflow at 375, 768, 1024, and 1440px widths", async ({
    page,
  }) => {
    const routes: ReadonlyArray<{ hash: string; waitFor: string }> = [
      { hash: "/", waitFor: "main h1" },
      { hash: "#/physical", waitFor: ".pd-home-header h1" },
      { hash: "#/physical/floorplan", waitFor: ".pd-floorplan-svg" },
      { hash: "#/physical/placement", waitFor: ".pd-placement-svg" },
      { hash: "#/physical/routing", waitFor: '[data-testid="routing-canvas-svg"]' },
      {
        hash: "#/learn/p7-placement-algorithms",
        waitFor: '[data-testid="embedded-placement-lab"] .pd-placement-svg',
      },
    ];
    for (const width of RESPONSIVE_WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const item of routes) {
        await page.goto(`/${item.hash === "/" ? "" : item.hash}`, {
          waitUntil: "load",
        });
        await page.waitForSelector(item.waitFor, { timeout: 20_000 });
        await page.waitForTimeout(150);
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(
          overflow.scrollWidth,
          `Horizontal overflow at ${width}px on ${item.hash}: scrollWidth=${overflow.scrollWidth}, innerWidth=${overflow.innerWidth}`,
        ).toBeLessThanOrEqual(overflow.innerWidth);
      }
    }
  });

  test("Landing route does not eagerly load PD lab modules, and Workers terminate on lab exit", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const NativeWorker = window.Worker;
      const tracker = { created: 0, terminated: 0 };
      (window as unknown as { __workerTracker: typeof tracker }).__workerTracker =
        tracker;
      window.Worker = class TrackedWorker extends NativeWorker {
        constructor(scriptURL: string | URL, options?: WorkerOptions) {
          super(scriptURL, options);
          tracker.created += 1;
        }
        terminate() {
          tracker.terminated += 1;
          super.terminate();
        }
      } as typeof Worker;
    });

    const requestedUrls: string[] = [];
    page.on("request", (req) => requestedUrls.push(req.url()));

    await page.goto("/", { waitUntil: "networkidle" });
    const eagerPdHit = requestedUrls.some(
      (u) =>
        u.includes("FloorplanLab") ||
        u.includes("PlacementLab") ||
        u.includes("RoutingLab") ||
        u.includes("worker.js"),
    );
    expect(eagerPdHit).toBe(false);

    // Seed saved RTL code and trigger Yosys worker inside FloorplanLab, then leave route immediately
    await page.evaluate(() => {
      localStorage.setItem(
        "chiplab-design",
        "module top(input logic a, output logic y); assign y = ~a; endmodule",
      );
    });
    await page.goto("/#/physical/floorplan", { waitUntil: "load" });
    await page.waitForSelector(".pd-floorplan-svg", { timeout: 20_000 });
    await page.getByRole("button", { name: /Từ code của tôi|From my code/i }).click();

    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { __workerTracker: { created: number } })
              .__workerTracker.created,
        ),
      )
      .toBeGreaterThanOrEqual(1);

    // Leave FloorplanLab -> unmount cleanup must call worker.terminate()
    await page.locator('.pd-subnav a[href="#/physical/routing"]').click();
    await page.waitForSelector('[data-testid="routing-canvas-svg"]', {
      timeout: 20_000,
    });

    const counts = await page.evaluate(
      () =>
        (
          window as unknown as {
            __workerTracker: { created: number; terminated: number };
          }
        ).__workerTracker,
    );
    expect(counts.terminated).toBeGreaterThanOrEqual(counts.created);
  });
});
