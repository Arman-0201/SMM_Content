import { ForgotForm } from "@/components/site/auth-forms";
import { t } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";

export const generateMetadata = async ({ params }: P) => ({ title: t(await localeOf(params), "resetTitle"), robots: { index: false, follow: false } });

export default async function Page({ params }: P) {
  const locale = await localeOf(params);
  return <ForgotForm locale={locale} />;
}
