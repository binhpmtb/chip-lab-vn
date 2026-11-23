export type Lang = "vi" | "en";

export type ViewId =
  | "learn"
  | "lab"
  | "exercises"
  | "examples"
  | "physical"
  | "resources"
  | "credits";

export type AppRoute =
  | { view: "learn"; lessonId?: string }
  | { view: "lab"; sharedCode?: string }
  | { view: "exercises"; exerciseId?: string }
  | { view: "examples" }
  | { view: "physical"; labId: string }
  | { view: "resources" }
  | { view: "credits" };

export const DEFAULT_PHYSICAL_LAB = "floorplan";

export const NAV_ITEMS: ReadonlyArray<{
  id: Exclude<ViewId, "credits">;
  href: string;
  label: { vi: string; en: string };
}> = [
  { id: "learn", href: "#/learn", label: { vi: "Lộ trình học", en: "Learning path" } },
  { id: "lab", href: "#/lab", label: { vi: "Playground", en: "Playground" } },
  { id: "exercises", href: "#/exercises", label: { vi: "Bài tập", en: "Exercises" } },
  { id: "examples", href: "#/examples", label: { vi: "Mạch mẫu", en: "Examples" } },
  {
    id: "physical",
    href: `#/physical/${DEFAULT_PHYSICAL_LAB}`,
    label: { vi: "Physical Design", en: "Physical Design" },
  },
  { id: "resources", href: "#/resources", label: { vi: "Tài nguyên", en: "Resources" } },
];

export function decodeShareCode(encoded: string): string | null {
  try {
    return decodeURIComponent(escape(atob(encoded)));
  } catch {
    return null;
  }
}

export function encodeShareCode(source: string): string {
  return btoa(unescape(encodeURIComponent(source)));
}

export function parseHash(
  rawHash: string,
  validPhysicalIds: readonly string[] = [
    "floorplan",
    "placement",
    "cts",
    "signoff",
  ],
  defaultPhysicalId = DEFAULT_PHYSICAL_LAB,
): AppRoute {
  const trimmed = rawHash.replace(/^#/, "").trim();
  if (!trimmed || trimmed === "/") {
    return { view: "learn" };
  }

  if (!trimmed.startsWith("/")) {
    const params = new URLSearchParams(trimmed);
    const code = params.get("code");
    if (code) {
      return { view: "lab", sharedCode: code };
    }
    return { view: "learn" };
  }

  const [pathPart, queryPart] = trimmed.split("?");
  const segments = pathPart.split("/").filter(Boolean);
  const head = segments[0];

  if (head === "learn") {
    return segments[1]
      ? { view: "learn", lessonId: decodeURIComponent(segments[1]) }
      : { view: "learn" };
  }
  if (head === "lab") {
    const code = queryPart ? new URLSearchParams(queryPart).get("code") : null;
    return code ? { view: "lab", sharedCode: code } : { view: "lab" };
  }
  if (head === "exercises") {
    return segments[1]
      ? { view: "exercises", exerciseId: decodeURIComponent(segments[1]) }
      : { view: "exercises" };
  }
  if (head === "examples") {
    return { view: "examples" };
  }
  if (head === "resources") {
    return { view: "resources" };
  }
  if (head === "credits") {
    return { view: "credits" };
  }
  if (head === "physical") {
    const candidate = segments[1] ? decodeURIComponent(segments[1]) : "";
    const labId = validPhysicalIds.includes(candidate)
      ? candidate
      : defaultPhysicalId;
    return { view: "physical", labId };
  }

  return { view: "learn" };
}

export function routeToHash(route: AppRoute): string {
  switch (route.view) {
    case "learn":
      return route.lessonId
        ? `#/learn/${encodeURIComponent(route.lessonId)}`
        : "#/learn";
    case "lab":
      return "#/lab";
    case "exercises":
      return route.exerciseId
        ? `#/exercises/${encodeURIComponent(route.exerciseId)}`
        : "#/exercises";
    case "examples":
      return "#/examples";
    case "physical":
      return `#/physical/${encodeURIComponent(route.labId || DEFAULT_PHYSICAL_LAB)}`;
    case "resources":
      return "#/resources";
    case "credits":
      return "#/credits";
  }
}
