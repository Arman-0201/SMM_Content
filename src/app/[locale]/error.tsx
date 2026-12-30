"use client";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { t } from "@/lib/i18n";
import { isLocale } from "@/lib/types";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { locale: l } = useParams<{ locale: string }>();
  const locale = isLocale(l) ? l : "hy";
  useEffect(() => { console.error(error.digest ?? error.message); }, [error]);
  return <div className="wrap center stack"><h1>{t(locale, "errorTitle")}</h1><button className="btn" type="button" onClick={reset}>{t(locale, "retry")}</button></div>;
}
