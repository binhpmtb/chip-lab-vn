import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

interface CurriculumLesson {
  id: string;
  module: string;
  title: { vi: string; en: string };
  body: { vi: string; en: string };
  exerciseIds: string[];
}

interface CurriculumData {
  modules: Array<{ id: string; title: { vi: string; en: string } }>;
  lessons: CurriculumLesson[];
}

const ROOT = process.cwd();
const curriculum = JSON.parse(
  readFileSync(join(ROOT, "content/curriculum.json"), "utf8"),
) as CurriculumData;
const exercises = JSON.parse(
  readFileSync(join(ROOT, "content/exercises.json"), "utf8"),
) as Array<{ id: string }>;

function stripFirstHeading(md: string): string {
  return md.replace(/^# .*\n\n/, "");
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0).length;
}

test("curriculum retains existing lessons, unique IDs, valid modules and valid exercise links", () => {
  const moduleIds = new Set(curriculum.modules.map((m) => m.id));
  const exerciseIds = new Set(exercises.map((e) => e.id));
  const seenIds = new Set<string>();

  for (const lesson of curriculum.lessons) {
    assert.ok(!seenIds.has(lesson.id), `duplicate lesson id ${lesson.id}`);
    seenIds.add(lesson.id);
    assert.ok(moduleIds.has(lesson.module), `unknown module ${lesson.module}`);
    assert.ok(lesson.title.vi.trim().length > 0);
    assert.ok(lesson.title.en.trim().length > 0);
    assert.ok(lesson.body.vi.trim().length > 0);
    assert.ok(lesson.body.en.trim().length > 0);
    for (const exId of lesson.exerciseIds) {
      assert.ok(exerciseIds.has(exId), `missing exercise ${exId} on ${lesson.id}`);
    }
  }

  // Existing physical lessons come before P1..P12 lessons
  const physicalLessons = curriculum.lessons.filter((l) => l.module === "physical");
  assert.deepEqual(
    physicalLessons.map((l) => l.id),
    [
      "physical-flow",
      "verification-signoff",
      "p1-physical-overview",
      "p2-cells-metals",
      "p3-floorplan-sizing",
      "p4-macro-placement",
      "p5-pins-power",
      "p6-hpwl-objective",
      "p7-placement-algorithms",
      "p8-timing-congestion",
      "p11-cts-signoff",
      "p12-real-openlane",
    ],
  );
});

test("P1-P2, P3-P8, and P11-P12 bilingual markdown files match curriculum.json, include required sections, markers, links, and word budget", () => {
  const expectedLessons = [
    {
      id: "p1-physical-overview",
      markers: ["[[lab:flow-diagram]]", "[[lab:flow-loop]]"],
      requireRealFlow: true,
      requiredLinks: ["#/learn/rtl-netlist", "#/learn/setup-hold"],
    },
    {
      id: "p2-cells-metals",
      markers: ["[[lab:flow-diagram]]"],
      requireRealFlow: false,
      requiredLinks: ["#/learn/p3-floorplan-sizing", "#/physical/routing"],
    },
    {
      id: "p3-floorplan-sizing",
      markers: ["[[lab:floorplan]]"],
      requireRealFlow: false,
      requiredLinks: [],
    },
    {
      id: "p4-macro-placement",
      markers: ["[[lab:floorplan]]"],
      requireRealFlow: false,
      requiredLinks: [],
    },
    {
      id: "p5-pins-power",
      markers: ["[[lab:floorplan]]"],
      requireRealFlow: false,
      requiredLinks: [],
    },
    {
      id: "p6-hpwl-objective",
      markers: ["[[lab:placement:p6]]"],
      requireRealFlow: true,
      requiredLinks: ["#/learn/setup-hold", "#/learn/ppa"],
    },
    {
      id: "p7-placement-algorithms",
      markers: ["[[lab:placement:p7]]"],
      requireRealFlow: true,
      requiredLinks: ["#/learn/setup-hold", "#/learn/ppa"],
    },
    {
      id: "p8-timing-congestion",
      markers: ["[[lab:placement:p8]]"],
      requireRealFlow: true,
      requiredLinks: ["#/learn/setup-hold", "#/learn/ppa"],
    },
    {
      id: "p11-cts-signoff",
      markers: ["[[lab:flow-loop]]"],
      requireRealFlow: true,
      requiredLinks: ["#/learn/setup-hold", "#/learn/verification-signoff", "#/learn/ppa"],
    },
    {
      id: "p12-real-openlane",
      markers: ["[[lab:real-report]]"],
      requireRealFlow: false,
      requiredLinks: ["#/learn/verification-signoff", "docs/PD-REAL-RUN.md"],
    },
  ];

  const viBaseSections = [
    "## Mục tiêu",
    "## Trực giác",
    "## Khái niệm",
    "## Lab tương tác",
    "## Sai lầm thường gặp",
    "## Tự kiểm tra",
    "## Đọc thêm",
  ];
  const enBaseSections = [
    "## Goal",
    "## Intuition",
    "## Concepts",
    "## Interactive Lab",
    "## Common mistakes",
    "## Self-check",
    "## Further reading",
  ];

  for (const spec of expectedLessons) {
    const lesson = curriculum.lessons.find((l) => l.id === spec.id);
    assert.ok(lesson, `missing lesson ${spec.id} in curriculum.json`);

    for (const lang of ["vi", "en"] as const) {
      const md = readFileSync(join(ROOT, "content/lessons", `${spec.id}.${lang}.md`), "utf8");
      assert.equal(
        stripFirstHeading(md),
        lesson.body[lang],
        `${spec.id}.${lang}.md should match curriculum.json body.${lang}`,
      );

      const words = countWords(md);
      assert.ok(
        words >= 380 && words <= 650,
        `${spec.id}.${lang}.md word count (${words}) should stay around 400-600 words`,
      );

      for (const marker of spec.markers) {
        assert.ok(
          md.includes(marker),
          `${spec.id}.${lang}.md must include embedded lab marker ${marker}`,
        );
      }

      const sections = lang === "vi" ? [...viBaseSections] : [...enBaseSections];
      if (spec.requireRealFlow) {
        sections.splice(
          sections.length - 1,
          0,
          lang === "vi" ? "## Khác gì flow thật" : "## How real flows differ",
        );
      }

      let prevIdx = -1;
      for (const heading of sections) {
        const idx = md.indexOf(heading);
        assert.ok(idx > prevIdx, `${spec.id}.${lang}.md missing or out-of-order heading: ${heading}`);
        prevIdx = idx;
      }

      for (const link of spec.requiredLinks) {
        assert.ok(md.includes(link), `${spec.id}.${lang}.md should link ${link}`);
      }

      const answerMatches = md.match(lang === "vi" ? /> \*\*Đáp án:\*\*/g : /> \*\*Answer:\*\*/g) ?? [];
      assert.ok(
        answerMatches.length >= 3 && answerMatches.length <= 5,
        `${spec.id}.${lang}.md should have 3-5 self-check questions with hidden answers, got ${answerMatches.length}`,
      );
    }
  }
});
