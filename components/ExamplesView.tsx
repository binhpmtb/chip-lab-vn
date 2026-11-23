"use client";
import { ArrowUpRight, Cpu } from "lucide-react";
import type { Lang } from "@/lib/navigation";

export type Example = {
  id: string;
  title: { vi: string; en: string };
  description: { vi: string; en: string };
  design: string;
  testbench: string;
  source: string;
  license: string;
};

export default function ExamplesView({
  examples,
  lang,
  onOpenExample,
}: {
  examples: Example[];
  lang: Lang;
  onOpenExample: (example: Example) => void;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  return (
    <>
      <div className="page-title">
        <span className="eyebrow">CIRCUIT LIBRARY</span>
        <h1>{t("Khám phá bằng thực hành.", "Explore through practice.")}</h1>
        <p>
          {t(
            "Mở một mạch, thay đổi code và quan sát kết quả.",
            "Open a circuit, change the code and inspect the result.",
          )}
        </p>
      </div>
      <div className="resource-grid">
        {examples.map((e) => (
          <article className="resource-card" key={e.id}>
            <Cpu aria-hidden="true" />
            <h2>{e.title[lang]}</h2>
            <p>{e.description[lang]}</p>
            <small>{e.license}</small>
            {e.source.startsWith("https://") ? (
              <a href={e.source} target="_blank" rel="noreferrer">
                {t("Nguồn", "Source")} ↗
              </a>
            ) : (
              <small>{t("Ví dụ gốc B CH\\P", "Original B CH\\P example")}</small>
            )}
            <a
              className="primary-button"
              href="#/lab"
              onClick={(ev) => {
                if (
                  ev.button === 0 &&
                  !ev.metaKey &&
                  !ev.ctrlKey &&
                  !ev.shiftKey &&
                  !ev.altKey
                ) {
                  ev.preventDefault();
                  onOpenExample(e);
                }
              }}
            >
              {t("Mở trong Playground", "Open in Playground")}
              <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </article>
        ))}
      </div>
    </>
  );
}
