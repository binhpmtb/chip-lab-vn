"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { Lang } from "@/lib/navigation";

export default function LessonAnswer({
  lang,
  children,
}: {
  lang: Lang;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="lesson-answer-box">
      <button
        type="button"
        className="lesson-answer-toggle"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        {open ? (
          <ChevronDown size={16} aria-hidden="true" />
        ) : (
          <ChevronRight size={16} aria-hidden="true" />
        )}
        <span>
          {open
            ? lang === "vi"
              ? "Ẩn đáp án"
              : "Hide answer"
            : lang === "vi"
              ? "Hiện đáp án"
              : "Show answer"}
        </span>
      </button>
      {open && <div className="lesson-answer-body">{children}</div>}
    </div>
  );
}
