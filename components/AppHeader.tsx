"use client";
import { ChevronRight, Globe } from "lucide-react";
import { NAV_ITEMS, type Lang, type ViewId } from "@/lib/navigation";

export default function AppHeader({
  view,
  lang,
  onToggleLang,
  completedCount,
  totalExercises,
  breadcrumbLabel,
}: {
  view: ViewId;
  lang: Lang;
  onToggleLang: () => void;
  completedCount: number;
  totalExercises: number;
  breadcrumbLabel: string;
}) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  return (
    <header className="site-header">
      <div className="header-main">
        <a
          className="brand"
          href="#/learn"
          aria-label={t("B CH\\P · FET · SGU — Trang chủ", "B CH\\P · FET · SGU — Home")}
        >
          <img
            src="/fet-logo.png"
            alt="FET, Khoa Kỹ thuật và Công nghệ, Đại học Sài Gòn"
            width="36"
            height="36"
          />
          <img
            className="brand-wordmark"
            src="/bchip-brand.svg"
            alt="B CH\P"
            width="36"
            height="44"
          />
          <span className="sidebar-caption">FET · SGU</span>
        </a>

        <nav
          className="primary-nav"
          aria-label={t("Điều hướng chính", "Main navigation")}
        >
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                className={active ? "nav-item active" : "nav-item"}
                aria-current={active ? "page" : undefined}
              >
                {item.label[lang]}
              </a>
            );
          })}
        </nav>

        <div className="header-tools">
          <div
            className="header-progress"
            title={t(
              "Tiến độ bài thực hành lưu trên thiết bị",
              "Exercise progress stored on this device",
            )}
          >
            <div className="progress-heading">
              <span>{t("Bài tập", "Exercises")}</span>
              <strong>
                {completedCount}/{totalExercises}
              </strong>
            </div>
            <progress
              aria-label={t("Tiến độ bài tập", "Exercise progress")}
              value={completedCount}
              max={totalExercises}
            />
          </div>

          <button
            type="button"
            className="icon-button"
            onClick={onToggleLang}
            aria-label={`${lang.toUpperCase()} · Switch language`}
          >
            <Globe size={15} aria-hidden="true" />
            <span>{lang.toUpperCase()}</span>
          </button>
        </div>
      </div>

      <div className="topbar">
        <div className="breadcrumb">
          <span>B CH\P</span>
          <ChevronRight size={13} aria-hidden="true" />
          <span>{breadcrumbLabel}</span>
        </div>
        <span className="local-badge">
          {t("Chạy WASM trên trình duyệt", "Runs in your browser")}
        </span>
      </div>
    </header>
  );
}
