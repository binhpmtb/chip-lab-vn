"use client";
import { ArrowUpRight } from "lucide-react";
import type { Lang } from "@/lib/navigation";

const RESOURCES = [
  [
    "HDLBits",
    "Luyện Verilog từ cổng logic đến FSM.",
    "Verilog practice from gates to FSMs.",
    "https://hdlbits.01xz.net/wiki/Main_Page",
  ],
  [
    "Nand2Tetris",
    "Xây máy tính từ các thành phần cơ bản.",
    "Build a computer from fundamental components.",
    "https://www.nand2tetris.org/",
  ],
  [
    "OpenROAD",
    "Tìm hiểu place-and-route và timing.",
    "Explore place-and-route and timing.",
    "https://openroad.readthedocs.io/",
  ],
  [
    "Tiny Tapeout",
    "Tìm hiểu quy trình đưa thiết kế lên silicon.",
    "Explore the journey to manufactured silicon.",
    "https://tinytapeout.com/",
  ],
  [
    "Yosys",
    "Tài liệu tổng hợp RTL và các pass.",
    "RTL synthesis and pass documentation.",
    "https://yosyshq.readthedocs.io/projects/yosys/en/latest/",
  ],
  [
    "CircuitVerse",
    "Thực hành trực quan mạch logic số.",
    "Interactive digital logic circuits.",
    "https://circuitverse.org/",
  ],
  [
    "OpenLane",
    "Flow ASIC mã nguồn mở với PDK tương thích.",
    "Open ASIC flow with compatible PDKs.",
    "https://openlane2.readthedocs.io/",
  ],
  [
    "SKY130",
    "Tài liệu process design kit mở.",
    "Open process design kit documentation.",
    "https://skywater-pdk.readthedocs.io/",
  ],
] as const;

export default function ResourcesView({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  return (
    <>
      <div className="page-title">
        <span className="eyebrow">KEEP EXPLORING</span>
        <h1>{t("Tiếp tục hành trình.", "Keep building your knowledge.")}</h1>
        <p>
          {t(
            "Tài liệu gốc, công cụ mở và cộng đồng thiết kế vi mạch.",
            "Primary documentation, open tools and digital design communities.",
          )}
        </p>
      </div>
      <div className="resource-grid">
        {RESOURCES.map(([name, vi, en, url]) => (
          <a
            className="resource-card"
            key={name}
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            <ArrowUpRight aria-hidden="true" />
            <h2>{name}</h2>
            <p>{lang === "vi" ? vi : en}</p>
          </a>
        ))}
      </div>
    </>
  );
}
