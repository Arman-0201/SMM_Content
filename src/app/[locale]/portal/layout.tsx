import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { logoutAction } from "@/app/actions";
import { VerifyNotice } from "@/components/site/auth-forms";
import { Tabs } from "@/components/site/tabs";
import { getUser } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { localeOf } from "@/lib/page";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function PortalLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const locale = await localeOf(params);
  const user = await getUser();
  if (!user) redirect(`/${locale}/login`);
  return (
    <div className="wrap" style={{ paddingBlock: "clamp(2rem, 5vw, 4rem)" }}>
      <div className="head" style={{ marginBottom: "1rem" }}><p className="lead">{user.name}</p><form action={logoutAction}><input type="hidden" name="locale" value={locale} /><button className="link">{t(locale, "logout")}</button></form></div>
      <Tabs items={[{ href: `/${locale}/portal`, label: t(locale, "myCourses") }, { href: `/${locale}/portal/certificates`, label: t(locale, "myCertificates") }, { href: `/${locale}/portal/requests`, label: t(locale, "myRequests") }, { href: `/${locale}/portal/profile`, label: t(locale, "profile") }]} />
      {!user.verified && <VerifyNotice locale={locale} />}
      {children}
    </div>
  );
}
