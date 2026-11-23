"use client";
import type { Lang } from "@/lib/navigation";

export default function AppFooter({ lang }: { lang: Lang }) {
  const t = (vi: string, en: string) => (lang === "vi" ? vi : en);

  return (
    <footer>
      <img
        className="footer-logo"
        src="/fet-logo.png"
        width="72"
        height="72"
        alt="Logo FET, Đại học Sài Gòn"
      />
      <div className="footer-institution">
        B CH\P
        <br />
        Khoa Kỹ thuật và Công nghệ
        <br />
        Đại học Sài Gòn
      </div>
      <a className="text-button" href="#/credits">
        {t("Nguồn & giấy phép", "Credits & licenses")}
      </a>
      <span>
        {t(
          "Liên hệ: Khoa Kỹ thuật và Công nghệ, Đại học Sài Gòn",
          "Contact: Faculty of Engineering and Technology, Saigon University",
        )}
      </span>
      <span>
        {t("Code chạy trên thiết bị của bạn", "Your code runs on your device")}
      </span>
    </footer>
  );
}
