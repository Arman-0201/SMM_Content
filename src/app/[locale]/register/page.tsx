import { RegisterForm } from "@/components/site/auth-forms";
import { t } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";

export const generateMetadata = async ({ params }: P) => ({ title: t(await localeOf(params), "register"), robots: { index: false, follow: false } });

export default async function Page({ params }: P) {
  const locale = await localeOf(params);
  return <RegisterForm locale={locale} />;
}
