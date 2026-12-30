import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AdminProvider } from "@/components/admin/ui";
import { integrations } from "@/lib/env";
import { fontVars } from "@/lib/fonts";
import "./admin.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin | Gohar Abroyan", robots: { index: false, follow: false } };

export default async function AdminRoot({ children }: { children: ReactNode }) {
  const lang = (await cookies()).get("admin_lang")?.value === "en" ? "en" : "hy";
  return (
    <html lang={lang} className={fontVars} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `(function(){try{document.documentElement.dataset.theme=localStorage.getItem("theme")||(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light")}catch(e){}})()` }} /></head>
      <body><AdminProvider lang={lang} blob={integrations().storage === "blob"}>{children}</AdminProvider></body>
    </html>
  );
}
