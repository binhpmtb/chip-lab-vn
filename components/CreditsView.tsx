"use client";
import type { Lang } from "@/lib/navigation";

export default function CreditsView({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  return (
    <div className="credits panel">
      <h1>{t("Nguồn & giấy phép", "Credits & licenses")}</h1>
      <p>
        {t(
          "B CH\\P được phát hành theo GPL-2.0-or-later. Nội dung bài học và bài tập được biên soạn riêng cho ứng dụng.",
          "B CH\\P is distributed under GPL-2.0-or-later. Lessons and exercises are originally authored for this application.",
        )}
      </p>
      <ul>
        <li>
          Icarus Verilog / VeriSim · GPL-2.0-or-later, Stephen Williams and
          contributors.
        </li>
        <li>YoWASP / Yosys · ISC.</li>
        <li>netlistsvg · MIT. ELK · EPL-2.0.</li>
        <li>Next.js, React, CodeMirror, react-markdown · MIT.</li>
        <li>Lucide · ISC.</li>
      </ul>
      <p>
        <a href="/licenses/icarus-GPL-2.0.txt">Icarus license</a> ·{" "}
        <a href="/source/">
          {t("Nguồn tương ứng", "Corresponding source")}
        </a>
      </p>
      <p>
        <a href="/research.md">
          {t("Nghiên cứu & nguồn tham khảo", "Research & sources")}
        </a>{" "}
        · <a href="/third-party-notices.txt">Third-party notices</a> ·{" "}
        <a href="/source.zip">
          {t("Tải mã nguồn ứng dụng", "Download app source")}
        </a>
      </p>
      <p>
        {t(
          "Các tài liệu HDLBits, Nand2Tetris và EDA Playground được dẫn liên kết để tham khảo.",
          "HDLBits, Nand2Tetris and EDA Playground are linked as learning references.",
        )}
      </p>
    </div>
  );
}
