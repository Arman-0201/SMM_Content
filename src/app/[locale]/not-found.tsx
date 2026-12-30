"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { t } from "@/lib/i18n";
import { isLocale } from "@/lib/types";

export default function NotFound() {
  const { locale: l } = useParams<{ locale: string }>();
  const locale = isLocale(l) ? l : "hy";
  return <div className="wrap center stack"><p className="mute">404</p><h1>{t(locale, "notFound")}</h1><p className="lead">{t(locale, "notFoundText")}</p><div className="actions"><Link className="btn" href={`/${locale}`}>{t(locale, "home")}</Link></div></div>;
}
