import { ResetForm } from "@/components/site/auth-forms";
import { t } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";

export const generateMetadata = async ({ params }: P) => ({ title: t(await localeOf(params), "setPassword"), robots: { index: false, follow: false }, referrer: "no-referrer" as const });

export default async function Page({ params, searchParams }: P) {
  const locale = await localeOf(params);
  const { token } = await searchParams;
  return <ResetForm locale={locale} token={typeof token === "string" ? token : ""} />;
}
