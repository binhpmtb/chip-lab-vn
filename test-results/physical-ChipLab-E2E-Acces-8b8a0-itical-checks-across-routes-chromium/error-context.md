# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: physical.spec.ts >> ChipLab E2E, Accessibility, and Performance >> passes axe serious/critical checks across routes
- Location: e2e/physical.spec.ts:24:3

# Error details

```
Error: Axe critical/serious violations on #/physical: [
  {
    "id": "label-content-name-mismatch",
    "impact": "serious",
    "tags": [
      "cat.semantics",
      "wcag21a",
      "wcag253",
      "EN-301-549",
      "EN-9.2.5.3",
      "RGAAv4",
      "RGAA-6.1.5"
    ],
    "description": "Ensure that elements labelled through their content must have their visible text as part of their accessible name",
    "help": "Elements must have their visible text as part of their accessible name",
    "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/label-content-name-mismatch?application=playwright",
    "nodes": [
      {
        "any": [
          {
            "id": "label-content-name-mismatch",
            "data": null,
            "relatedNodes": [],
            "impact": "serious",
            "message": "Text inside the element is not included in the accessible name"
          }
        ],
        "all": [],
        "none": [],
        "impact": "serious",
        "html": "<a href=\"#/physical/floorplan\" aria-label=\"Floorplan — Mở bài thực hành\">",
        "target": [
          "a[aria-label=\"Floorplan — Mở bài thực hành\"]"
        ],
        "failureSummary": "Fix any of the following:\n  Text inside the element is not included in the accessible name"
      },
      {
        "any": [
          {
            "id": "label-content-name-mismatch",
            "data": null,
            "relatedNodes": [],
            "impact": "serious",
            "message": "Text inside the element is not included in the accessible name"
          }
        ],
        "all": [],
        "none": [],
        "impact": "serious",
        "html": "<a href=\"#/physical/placement\" aria-label=\"Placement — Mở bài thực hành\">",
        "target": [
          "a[aria-label=\"Placement — Mở bài thực hành\"]"
        ],
        "failureSummary": "Fix any of the following:\n  Text inside the element is not included in the accessible name"
      },
      {
        "any": [
          {
            "id": "label-content-name-mismatch",
            "data": null,
            "relatedNodes": [],
            "impact": "serious",
            "message": "Text inside the element is not included in the accessible name"
          }
        ],
        "all": [],
        "none": [],
        "impact": "serious",
        "html": "<a href=\"#/physical/routing\" aria-label=\"Routing — Mở bài thực hành\">",
        "target": [
          "a[aria-label=\"Routing — Mở bài thực hành\"]"
        ],
        "failureSummary": "Fix any of the following:\n  Text inside the element is not included in the accessible name"
      }
    ]
  }
]

expect(received).toEqual(expected) // deep equality

- Expected  -  1
+ Received  + 80

- Array []
+ Array [
+   Object {
+     "description": "Ensure that elements labelled through their content must have their visible text as part of their accessible name",
+     "help": "Elements must have their visible text as part of their accessible name",
+     "helpUrl": "https://dequeuniversity.com/rules/axe/4.14/label-content-name-mismatch?application=playwright",
+     "id": "label-content-name-mismatch",
+     "impact": "serious",
+     "nodes": Array [
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": null,
+             "id": "label-content-name-mismatch",
+             "impact": "serious",
+             "message": "Text inside the element is not included in the accessible name",
+             "relatedNodes": Array [],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Text inside the element is not included in the accessible name",
+         "html": "<a href=\"#/physical/floorplan\" aria-label=\"Floorplan — Mở bài thực hành\">",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           "a[aria-label=\"Floorplan — Mở bài thực hành\"]",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": null,
+             "id": "label-content-name-mismatch",
+             "impact": "serious",
+             "message": "Text inside the element is not included in the accessible name",
+             "relatedNodes": Array [],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Text inside the element is not included in the accessible name",
+         "html": "<a href=\"#/physical/placement\" aria-label=\"Placement — Mở bài thực hành\">",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           "a[aria-label=\"Placement — Mở bài thực hành\"]",
+         ],
+       },
+       Object {
+         "all": Array [],
+         "any": Array [
+           Object {
+             "data": null,
+             "id": "label-content-name-mismatch",
+             "impact": "serious",
+             "message": "Text inside the element is not included in the accessible name",
+             "relatedNodes": Array [],
+           },
+         ],
+         "failureSummary": "Fix any of the following:
+   Text inside the element is not included in the accessible name",
+         "html": "<a href=\"#/physical/routing\" aria-label=\"Routing — Mở bài thực hành\">",
+         "impact": "serious",
+         "none": Array [],
+         "target": Array [
+           "a[aria-label=\"Routing — Mở bài thực hành\"]",
+         ],
+       },
+     ],
+     "tags": Array [
+       "cat.semantics",
+       "wcag21a",
+       "wcag253",
+       "EN-301-549",
+       "EN-9.2.5.3",
+       "RGAAv4",
+       "RGAA-6.1.5",
+     ],
+   },
+ ]
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - generic [ref=e2]:
    - banner [ref=e3]:
      - generic [ref=e4]:
        - link "B CH\\P · FET · SGU — Trang chủ" [ref=e5] [cursor=pointer]:
          - /url: "#/learn"
          - img "FET, Khoa Kỹ thuật và Công nghệ, Đại học Sài Gòn" [ref=e6]
          - img "B CH\\P" [ref=e7]
          - generic [ref=e8]: FET · SGU
        - navigation "Điều hướng chính" [ref=e9]:
          - link "Lộ trình học" [ref=e10] [cursor=pointer]:
            - /url: "#/learn"
          - link "Playground" [ref=e11] [cursor=pointer]:
            - /url: "#/lab"
          - link "Bài tập" [ref=e12] [cursor=pointer]:
            - /url: "#/exercises"
          - link "Mạch mẫu" [ref=e13] [cursor=pointer]:
            - /url: "#/examples"
          - link "Physical Design" [ref=e14] [cursor=pointer]:
            - /url: "#/physical"
          - link "Tài nguyên" [ref=e15] [cursor=pointer]:
            - /url: "#/resources"
        - generic [ref=e16]:
          - generic "Tiến độ bài thực hành lưu trên thiết bị" [ref=e17]:
            - generic [ref=e18]:
              - generic [ref=e19]: Bài tập
              - strong [ref=e20]: 0/20
            - progressbar "Tiến độ bài tập" [ref=e21]
          - button "VI · Switch language" [ref=e22] [cursor=pointer]:
            - generic [ref=e26]: VI
      - generic [ref=e27]:
        - generic [ref=e28]:
          - generic [ref=e29]: B CH\P
          - generic [ref=e32]: Physical Design
        - generic [ref=e33]: Chạy WASM trên trình duyệt
    - main [ref=e35]:
      - generic [ref=e36]:
        - navigation "Điều hướng Physical Design" [ref=e37]:
          - link "Tổng quan Flow" [ref=e38] [cursor=pointer]:
            - /url: "#/physical"
          - link "PD-01 Floorplan" [ref=e39] [cursor=pointer]:
            - /url: "#/physical/floorplan"
            - generic [ref=e40]: PD-01
            - text: Floorplan
          - link "PD-02 Placement" [ref=e41] [cursor=pointer]:
            - /url: "#/physical/placement"
            - generic [ref=e42]: PD-02
            - text: Placement
          - link "PD-03 Routing" [ref=e43] [cursor=pointer]:
            - /url: "#/physical/routing"
            - generic [ref=e44]: PD-03
            - text: Routing
        - generic [ref=e46]:
          - generic [ref=e47]:
            - generic [ref=e48]:
              - generic [ref=e49]: §1 · PHYSICAL DESIGN
              - 'heading "Từ Netlist đến Silicon: Quy trình Physical Design" [level=1] [ref=e50]'
              - paragraph [ref=e51]: Sau bước tổng hợp RTL thành netlist, thiết kế vi mạch bước vào chuỗi chuyển đổi hình học và vật lý gồm Floorplan, Placement, CTS, Routing và Signoff.
            - note [ref=e52]:
              - generic [ref=e55]: Mô phỏng giáo dục, không phải kết quả signoff
          - region "Sơ đồ quy trình Physical Design" [ref=e56]:
            - 'group "Sơ đồ 6 bước: Netlist đến Floorplan, Placement, CTS, Routing, Signoff" [ref=e58]':
              - generic [ref=e60]:
                - generic [ref=e62]: "01"
                - generic [ref=e63]: Netlist
                - generic [ref=e64]: RTL / Yosys
              - link "Floorplan — Mở bài thực hành" [ref=e66] [cursor=pointer]:
                - /url: "#/physical/floorplan"
                - generic [ref=e67]:
                  - generic [ref=e69]: "02"
                  - generic [ref=e70]: Floorplan
                  - generic [ref=e71]: Mở lab →
              - link "Placement — Mở bài thực hành" [ref=e73] [cursor=pointer]:
                - /url: "#/physical/placement"
                - generic [ref=e74]:
                  - generic [ref=e76]: "03"
                  - generic [ref=e77]: Placement
                  - generic [ref=e78]: Mở lab →
              - generic [ref=e80]:
                - generic [ref=e82]: "04"
                - generic [ref=e83]: CTS
                - generic [ref=e84]: giới thiệu
              - link "Routing — Mở bài thực hành" [ref=e86] [cursor=pointer]:
                - /url: "#/physical/routing"
                - generic [ref=e87]:
                  - generic [ref=e89]: "05"
                  - generic [ref=e90]: Routing
                  - generic [ref=e91]: Mở lab →
              - generic [ref=e93]:
                - generic [ref=e95]: "06"
                - generic [ref=e96]: Signoff
                - generic [ref=e97]: giới thiệu
          - region "Chi tiết từng bước" [ref=e98]:
            - article [ref=e99]:
              - generic [ref=e100]:
                - generic [ref=e101]: "01"
                - heading "Netlist" [level=2] [ref=e102]
              - paragraph [ref=e103]: Đầu vào sau tổng hợp RTL thành cổng chuẩn (standard cell) và kết nối dây.
            - article [ref=e104]:
              - generic [ref=e105]:
                - generic [ref=e106]: "02"
                - heading "Floorplan" [level=2] [ref=e107]
              - paragraph [ref=e108]: Xác định kích thước die/core, vòng I/O, vị trí macro và lưới nguồn.
              - link "Vào khung lab" [ref=e109] [cursor=pointer]:
                - /url: "#/physical/floorplan"
            - article [ref=e113]:
              - generic [ref=e114]:
                - generic [ref=e115]: "03"
                - heading "Placement" [level=2] [ref=e116]
              - paragraph [ref=e117]: Sắp xếp các standard cell vào hàng hợp lệ để cân bằng độ dài dây và tắc nghẽn.
              - link "Vào khung lab" [ref=e118] [cursor=pointer]:
                - /url: "#/physical/placement"
            - article [ref=e122]:
              - generic [ref=e123]:
                - generic [ref=e124]: "04"
                - heading "CTS" [level=2] [ref=e125]
                - generic [ref=e126]: giới thiệu
              - paragraph [ref=e127]: Tổng hợp cây xung nhịp (Clock Tree Synthesis) phân phối clock đến mọi flip-flop.
            - article [ref=e128]:
              - generic [ref=e129]:
                - generic [ref=e130]: "05"
                - heading "Routing" [level=2] [ref=e131]
              - paragraph [ref=e132]: Nối dây kim loại đa lớp (global & detailed routing) tuân thủ khoảng cách tối thiểu.
              - link "Vào khung lab" [ref=e133] [cursor=pointer]:
                - /url: "#/physical/routing"
            - article [ref=e137]:
              - generic [ref=e138]:
                - generic [ref=e139]: "06"
                - heading "Signoff" [level=2] [ref=e140]
                - generic [ref=e141]: giới thiệu
              - paragraph [ref=e142]: Kiểm tra STA đa góc PVT, DRC/LVS toàn chip trước khi xuất file GDSII/OASIS.
      - generic [ref=e143]:
        - img "Logo FET, Đại học Sài Gòn" [ref=e144]
        - generic [ref=e145]: B CH\PKhoa Kỹ thuật và Công nghệĐại học Sài Gòn
        - link "Nguồn & giấy phép" [ref=e146] [cursor=pointer]:
          - /url: "#/credits"
        - generic [ref=e147]: "Liên hệ: Khoa Kỹ thuật và Công nghệ, Đại học Sài Gòn"
        - generic [ref=e148]: Code chạy trên thiết bị của bạn
  - button "Open Next.js Dev Tools" [ref=e154] [cursor=pointer]
  - alert [ref=e158]
```

# Test source

```ts
  1   | import AxeBuilder from "@axe-core/playwright";
  2   | import { expect, test } from "@playwright/test";
  3   | 
  4   | const ROUTES_TO_AUDIT: ReadonlyArray<{ hash: string; waitFor: string }> = [
  5   |   { hash: "#/learn/binary", waitFor: ".lesson-content" },
  6   |   { hash: "#/lab", waitFor: ".workbench" },
  7   |   { hash: "#/physical", waitFor: ".pd-home-header h1" },
  8   |   { hash: "#/physical/floorplan", waitFor: ".pd-floorplan-svg" },
  9   |   { hash: "#/physical/placement", waitFor: ".pd-placement-svg" },
  10  |   { hash: "#/physical/routing", waitFor: '[data-testid="routing-canvas-svg"]' },
  11  |   {
  12  |     hash: "#/learn/p3-floorplan-sizing",
  13  |     waitFor: '[data-testid="embedded-floorplan-lab"] .pd-floorplan-svg',
  14  |   },
  15  |   {
  16  |     hash: "#/learn/p7-placement-algorithms",
  17  |     waitFor: '[data-testid="embedded-placement-lab"] .pd-placement-svg',
  18  |   },
  19  | ];
  20  | 
  21  | const RESPONSIVE_WIDTHS = [375, 768, 1024, 1440] as const;
  22  | 
  23  | test.describe("ChipLab E2E, Accessibility, and Performance", () => {
  24  |   test("passes axe serious/critical checks across routes", async ({ page }) => {
  25  |     for (const item of ROUTES_TO_AUDIT) {
  26  |       await page.goto(`/${item.hash}`, { waitUntil: "load" });
  27  |       await page.waitForSelector(item.waitFor, { timeout: 20_000 });
  28  |       await page.waitForTimeout(200);
  29  | 
  30  |       const results = await new AxeBuilder({ page }).analyze();
  31  |       const blocking = results.violations.filter(
  32  |         (v) => v.impact === "critical" || v.impact === "serious",
  33  |       );
  34  |       expect(
  35  |         blocking,
  36  |         `Axe critical/serious violations on ${item.hash}: ${JSON.stringify(blocking, null, 2)}`,
> 37  |       ).toEqual([]);
      |         ^ Error: Axe critical/serious violations on #/physical: [
  38  |     }
  39  |   });
  40  | 
  41  |   test("supports keyboard navigation, ARIA tablists, and prefers-reduced-motion", async ({
  42  |     page,
  43  |   }) => {
  44  |     // 1. Lab ARIA tabs + Left/Right arrow navigation
  45  |     await page.goto("/#/lab", { waitUntil: "load" });
  46  |     await page.waitForSelector('.nav-item.active[href="#/lab"]', { timeout: 20_000 });
  47  |     const designTab = page.locator("#editor-tab-design");
  48  |     await expect(designTab).toHaveAttribute("role", "tab");
  49  |     await expect(designTab).toHaveAttribute("aria-selected", "true");
  50  |     await designTab.focus();
  51  |     await page.keyboard.press("ArrowRight");
  52  |     const tbTab = page.locator("#editor-tab-tb");
  53  |     await expect(tbTab).toHaveAttribute("aria-selected", "true");
  54  |     await expect(tbTab).toBeFocused();
  55  | 
  56  |     // Result tabs arrow navigation
  57  |     const waveTab = page.locator("#result-tab-wave");
  58  |     await expect(waveTab).toHaveAttribute("role", "tab");
  59  |     await waveTab.focus();
  60  |     await page.keyboard.press("ArrowRight");
  61  |     await expect(page.locator("#result-tab-circuit")).toHaveAttribute(
  62  |       "aria-selected",
  63  |       "true",
  64  |     );
  65  | 
  66  |     // 2. Floorplan keyboard macro move & rotate + pin keyboard move
  67  |     await page.goto("/#/physical/floorplan", { waitUntil: "load" });
  68  |     await page.waitForSelector(".pd-floorplan-svg", { timeout: 20_000 });
  69  |     await page.locator("#pd-add-macro-btn").click();
  70  |     const macroNode = page.locator(".pd-fp-macro-group").first();
  71  |     await macroNode.focus();
  72  |     const beforeLabel = await macroNode.getAttribute("aria-label");
  73  |     await page.keyboard.press("Shift+ArrowRight");
  74  |     await page.keyboard.press("r");
  75  |     const afterLabel = await macroNode.getAttribute("aria-label");
  76  |     expect(afterLabel).not.toEqual(beforeLabel);
  77  | 
  78  |     const pinNode = page.locator(".pd-fp-pin-group").first();
  79  |     await pinNode.focus();
  80  |     const pinBefore = await pinNode.getAttribute("aria-label");
  81  |     await page.keyboard.press("ArrowUp");
  82  |     const pinAfter = await pinNode.getAttribute("aria-label");
  83  |     expect(pinAfter).not.toEqual(pinBefore);
  84  | 
  85  |     // 3. Routing manual keyboard mode
  86  |     await page.goto("/#/physical/routing", { waitUntil: "load" });
  87  |     await page.waitForSelector('[data-testid="routing-canvas-svg"]', {
  88  |       timeout: 20_000,
  89  |     });
  90  |     await page.getByRole("button", { name: /Tự định tuyến tay|Manual Routing/i }).click();
  91  |     const svgCanvas = page.locator('[data-testid="routing-canvas-svg"]');
  92  |     await expect(svgCanvas).toHaveAttribute("role", "application");
  93  |     await svgCanvas.focus();
  94  |     await page.keyboard.press("ArrowRight");
  95  |     await page.keyboard.press("Enter");
  96  |     await expect(page.locator('[data-testid="manual-feedback"]')).toBeVisible();
  97  | 
  98  |     // 4. prefers-reduced-motion honors zero transitions
  99  |     await page.emulateMedia({ reducedMotion: "reduce" });
  100 |     const transitionDur = await page.evaluate(() => {
  101 |       const btn = document.querySelector("button");
  102 |       return btn ? getComputedStyle(btn).transitionDuration : "0s";
  103 |     });
  104 |     expect(["0s", "none", ""]).toContain(transitionDur);
  105 |   });
  106 | 
  107 |   test("FloorplanLab: changing utilization updates die size", async ({ page }) => {
  108 |     await page.goto("/#/physical/floorplan", { waitUntil: "load" });
  109 |     await page.waitForSelector(".pd-floorplan-svg", { timeout: 20_000 });
  110 | 
  111 |     const dimText = page.locator(".pd-fp-dim").first();
  112 |     const initialDie = await dimText.textContent();
  113 | 
  114 |     const utilInput = page.locator("#pd-fp-util-num");
  115 |     await utilInput.fill("0.3");
  116 |     await utilInput.dispatchEvent("change");
  117 |     await utilInput.press("Enter");
  118 | 
  119 |     await expect(dimText).not.toHaveText(initialDie ?? "");
  120 |     const largerDie = await dimText.textContent();
  121 |     expect(largerDie).not.toEqual(initialDie);
  122 |   });
  123 | 
  124 |   test("PlacementLab: Force-Directed & Simulated Annealing reduce HPWL below random baseline without freezing UI", async ({
  125 |     page,
  126 |   }) => {
  127 |     await page.goto("/#/physical/placement", { waitUntil: "load" });
  128 |     await page.waitForSelector('[data-testid="pl-random-hpwl"]', { timeout: 20_000 });
  129 | 
  130 |     const randomVal = Number(
  131 |       await page.locator('[data-testid="pl-random-hpwl"]').textContent(),
  132 |     );
  133 |     const forceVal = Number(
  134 |       await page.locator('[data-testid="pl-final-hpwl"]').textContent(),
  135 |     );
  136 |     expect(randomVal).toBeGreaterThan(0);
  137 |     expect(forceVal).toBeLessThan(randomVal);
```