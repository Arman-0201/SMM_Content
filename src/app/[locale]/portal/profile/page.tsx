import { ProfileForm } from "@/components/site/auth-forms";
import { getUser } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";

export default async function Profile({ params }: P) {
  const locale = await localeOf(params);
  const user = await getUser();
  return user && <div className="stack"><h1>{t(locale, "profile")}</h1><ProfileForm locale={locale} user={{ name: user.name, email: user.email, phone: user.phone }} /></div>;
}
