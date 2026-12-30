import { eq } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Db } from ".";
import * as s from "./schema";
import { DEFAULT_ROLES } from "../lib/permissions";
import { slugify } from "../lib/slug";
import { LOCALES, type FormField, type PageSection, type SectionText, type SectionType } from "../lib/types";

/**
 * Starting content. Facts come only from the owner's brief and the public bios of
 * @gohar.abroyan and @gohars.reels. No prices, clients, results, biography or course details.
 */
type L3 = [hy: string, ru: string, en: string];
const loc = (x: L3) => ({ hy: x[0], ru: x[1], en: x[2] });
const each = (f: (i: number) => Record<string, unknown>) => LOCALES.map((locale, i) => ({ locale, data: f(i) }));

const field = (key: string, type: FormField["type"], label: L3, o: Partial<FormField> = {}): FormField => ({ key, type, label: loc(label), enabled: true, ...o });
const opt = (value: string, ...label: L3) => ({ value, label: loc(label) });
const same = (value: string, name: string) => opt(value, name, name, name);
const refs = field("references", "textarea", ["Օրինակների հղումներ", "Ссылки на примеры", "Reference links"]);
const files = field("files", "file", ["Կցել ֆայլեր", "Прикрепить файлы", "Attach files"]);
const budget = field("budget", "text", ["Բյուջե", "Бюджет", "Budget range"]);
const extra = field("notes", "textarea", ["Լրացուցիչ տեղեկություն", "Дополнительная информация", "Additional information"]);
const platform = field("platforms", "multiselect", ["Հարթակներ", "Платформы", "Platforms"], { options: [same("instagram", "Instagram"), same("facebook", "Facebook"), same("tiktok", "TikTok"), opt("other", "Այլ", "Другое", "Other")] });

const FORMS: { key: string; name: string; fields: FormField[] }[] = [
  { key: "contact", name: "Contact", fields: [field("message", "textarea", ["Հաղորդագրություն", "Сообщение", "Message"], { required: true })] },
  { key: "smm_service", name: "SMM service request", fields: [
    field("project", "text", ["Բիզնեսի կամ նախագծի անունը", "Название бизнеса или проекта", "Business or project name"], { required: true }),
    field("link", "url", ["Էջի հղումը", "Ссылка на страницу", "Link to your page"]), platform,
    field("goal", "textarea", ["Ի՞նչ արդյունք եք ուզում", "Какой результат вам нужен", "What result do you want"], { required: true }), budget, extra, files] },
  { key: "reel", name: "Reel request", fields: [
    field("option", "select", ["Ի՞նչ է պետք", "Что нужно", "What do you need"], { required: true, options: [opt("shooting", "Միայն նկարահանում", "Только съёмка", "Shooting only"), opt("editing", "Միայն մոնտաժ", "Только монтаж", "Editing only"), opt("both", "Նկարահանում և մոնտաժ", "Съёмка и монтаж", "Shooting and editing")] }),
    field("purpose", "select", ["Ինչի՞ համար է", "Для чего", "What is it for"], { required: true, options: [opt("birthday", "Ծննդյան տոն", "День рождения", "Birthday"), opt("wedding", "Հարսանիք", "Свадьба", "Wedding"), opt("event", "Այլ միջոցառում", "Другое мероприятие", "Other event"), opt("business", "Բիզնես", "Бизнес", "Business"), opt("personal", "Անձնական էջ", "Личный блог", "Personal page")] }),
    field("count", "number", ["Քանի՞ Reel", "Сколько Reels", "How many Reels"]),
    field("date", "date", ["Ցանկալի օր", "Желаемая дата", "Preferred date"], { showIf: { field: "option", in: ["shooting", "both"] } }),
    field("location", "text", ["Որտե՞ղ է նկարահանումը", "Где будет съёмка", "Where is the shoot"], { required: true, showIf: { field: "option", in: ["shooting", "both"] } }),
    field("footage", "url", ["Պատրաստի կադրերի հղումը", "Ссылка на готовые кадры", "Link to your footage"], { showIf: { field: "option", in: ["editing"] }, help: loc(["Google Drive, Dropbox և այլն", "Google Drive, Dropbox и т. п.", "Google Drive, Dropbox and so on"]) }),
    field("style", "textarea", ["Մոնտաժի ոճ և ցանկություններ", "Стиль монтажа и пожелания", "Editing style and wishes"], { showIf: { field: "option", in: ["editing", "both"] } }),
    platform, refs, budget, extra, files] },
  { key: "brief", name: "Business brief", fields: [
    field("business_name", "text", ["Բիզնեսի անունը", "Название бизнеса", "Business name"], { required: true }),
    field("industry", "text", ["Ոլորտ", "Сфера", "Industry"], { required: true }),
    field("website", "url", ["Կայք", "Сайт", "Website"]),
    field("social", "textarea", ["Սոցցանցերի հղումներ", "Ссылки на соцсети", "Social media links"]),
    field("description", "textarea", ["Պատմեք ձեր բիզնեսի մասին", "Расскажите о бизнесе", "Tell us about your business"], { required: true }),
    field("format", "select", ["Համագործակցության ձև", "Формат сотрудничества", "Type of partnership"], { required: true, options: [opt("monthly", "Ամսական SMM", "Ежемесячный SMM", "Monthly SMM"), opt("custom", "Անհատական փաթեթ", "Индивидуальный пакет", "Custom package"), opt("reels", "Միայն Reels", "Только Reels", "Reels only")] }),
    field("reels_count", "number", ["Ամսական քանի՞ Reel", "Сколько Reels в месяц", "Reels per month"], { showIf: { field: "format", in: ["reels", "monthly"] } }),
    platform,
    field("goals", "textarea", ["Հիմնական նպատակներ", "Основные цели", "Main objectives"], { required: true }),
    field("audience", "textarea", ["Թիրախային լսարան", "Целевая аудитория", "Target audience"]),
    field("market", "text", ["Քաղաք կամ երկիր", "Город или страна", "City or country"]),
    field("current", "textarea", ["Ներկա վիճակը սոցցանցերում", "Текущая ситуация в соцсетях", "Current social media situation"]),
    field("competitors", "textarea", ["Մրցակիցներ", "Конкуренты", "Competitors"]),
    budget, field("period", "text", ["Համագործակցության ժամկետ", "Срок сотрудничества", "Expected period"]), extra, files] },
  { key: "consultation", name: "Consultation", fields: [
    field("topic", "textarea", ["Ի՞նչ եք ուզում քննարկել", "Что вы хотите обсудить", "What would you like to discuss"], { required: true }),
    field("format", "select", ["Ձևաչափ", "Формат", "Format"], { options: [opt("online", "Օնլայն", "Онлайн", "Online"), opt("offline", "Հանդիպում", "Встреча", "In person")] }),
    field("link", "url", ["Էջի հղումը", "Ссылка на страницу", "Link to your page"])] },
  { key: "enrollment", name: "Enrollment", fields: [
    field("level", "select", ["Ձեր փորձը SMM-ում", "Ваш опыт в SMM", "Your SMM experience"], { options: [opt("none", "Սկսնակ եմ", "Я новичок", "I am a beginner"), opt("some", "Մի քիչ փորձ ունեմ", "Есть немного опыта", "I have some experience"), opt("pro", "Աշխատում եմ ոլորտում", "Работаю в сфере", "I work in the field")] }),
    field("delivery", "select", ["Նախընտրելի ձևաչափ", "Предпочтительный формат", "Preferred format"], { options: [opt("online", "Օնլայն", "Онлайн", "Online"), opt("offline", "Տեղում", "Очно", "In person")] }),
    field("goal", "textarea", ["Ի՞նչ եք ուզում սովորել", "Чему хотите научиться", "What would you like to learn"])] },
];

let n = 0;
const section = (type: SectionType, text: Partial<Record<keyof SectionText, L3>>, o: Partial<PageSection> = {}): PageSection => ({
  id: `s${++n}`, type, enabled: true, ...o,
  text: Object.fromEntries(LOCALES.map((l, i) => [l, Object.fromEntries(Object.entries(text).map(([k, v]) => [k, v![i]]))])),
});
const BOOK: L3 = ["Պատվիրել", "Заказать", "Book a service"];
const legal = (hy: string, ru: string, en: string) => section("rich_text", { html: [hy, ru, en] });
const DRAFT: L3 = ["<p><em>Նախնական տարբերակ։ Տեքստը չի անցել իրավաբանական ստուգում։</em></p>", "<p><em>Черновая версия. Текст не проходил юридическую проверку.</em></p>", "<p><em>Draft version. This text has not been reviewed by a lawyer.</em></p>"];

const PAGES: { key: string; title: L3; desc?: L3; sections: PageSection[] }[] = [
  { key: "home", title: ["Գլխավոր", "Главная", "Home"], desc: ["SMM, Reels և ուսուցում։ Գոհար Աբրոյան։", "SMM, Reels и обучение. Гоар Аброян.", "SMM, Reels and education by Gohar Abroyan."], sections: [
    section("hero", { heading: ["SMM և Reels բիզնեսի ու միջոցառումների համար", "SMM и Reels для бизнеса и мероприятий", "SMM and Reels for businesses and events"], body: ["Վարում եմ սոցցանցեր, նկարահանում և մոնտաժում Reels, սովորեցնում SMM։", "Веду соцсети, снимаю и монтирую Reels, обучаю SMM.", "I run social media, shoot and edit Reels, and teach SMM."], ctaLabel: BOOK, cta2Label: ["Տեսնել դասընթացները", "Смотреть курсы", "Explore courses"] }, { ctaHref: "/book", cta2Href: "/education" }),
    section("services", { heading: ["Ծառայություններ", "Услуги", "Services"] }, { limit: 6 }),
    section("cta", { heading: ["Երկարաժամկետ SMM ձեր բիզնեսի համար", "SMM для вашего бизнеса на постоянной основе", "Ongoing SMM for your business"], body: ["Ամսական վարում, անհատական փաթեթ կամ միայն Reels։ Լրացրեք բրիֆը, և կքննարկենք՝ ինչն է ձեզ հարմար։", "Ежемесячное ведение, индивидуальный пакет или только Reels. Заполните бриф, и мы обсудим, что вам подходит.", "Monthly management, a custom package or Reels only. Fill in the brief and we will discuss what fits you."], ctaLabel: ["Լրացնել բրիֆը", "Заполнить бриф", "Fill in the brief"] }, { ctaHref: "/partnership", layout: "inverted" }),
    section("portfolio", { heading: ["Ընտրված աշխատանքներ", "Избранные работы", "Selected work"] }, { limit: 6, featuredOnly: true }),
    section("reels", { heading: ["Reels", "Reels", "Reels"] }, { limit: 8 }),
    section("formats", { heading: ["Սովորեք SMM", "Учитесь SMM", "Learn SMM"], body: ["Օնլայն և տեղում, անհատական կամ խմբով։", "Онлайн и очно, индивидуально или в группе.", "Online and in person, one to one or in a group."], ctaLabel: ["Դեպի ուսուցում", "К обучению", "Go to education"] }, { ctaHref: "/education" }),
    section("courses", { heading: ["Բաց գրանցում", "Открытый набор", "Open for enrollment"] }, { limit: 3 }),
    section("experience", { heading: ["Մասնագիտական փորձ", "Профессиональный опыт", "Professional experience"] }),
    section("achievements", { heading: ["Ձեռքբերումներ", "Достижения", "Achievements"] }),
    section("testimonials", { heading: ["Կարծիքներ", "Отзывы", "Testimonials"] }, { limit: 6 }),
    section("statistics", { heading: ["Թվերով", "В цифрах", "In numbers"] }),
    section("blog", { heading: ["Բլոգ", "Блог", "Blog"] }, { limit: 3 }),
    section("faq", { heading: ["Հաճախ տրվող հարցեր", "Частые вопросы", "Frequently asked questions"] }, { limit: 6 }),
    section("cta", { heading: ["Պատմեք ձեր նախագծի մասին", "Расскажите о вашем проекте", "Tell me about your project"], ctaLabel: BOOK, cta2Label: ["Գրել", "Написать", "Get in touch"] }, { ctaHref: "/book", cta2Href: "/contact" }),
  ] },
  { key: "about", title: ["Իմ մասին", "Обо мне", "About"], sections: [
    section("text_image", { heading: ["Գոհար Աբրոյան", "Гоар Аброян", "Gohar Abroyan"], body: ["SMM մասնագետ, Reel Maker և կոնտենտ ստեղծող։ Նկարահանում եմ ծնունդներ, հարսանիքներ և այլ միջոցառումներ, աշխատում բիզնեսների հետ և սովորեցնում SMM։", "SMM-специалист, Reel Maker и создатель контента. Снимаю дни рождения, свадьбы и другие мероприятия, работаю с бизнесом и обучаю SMM.", "SMM specialist, Reel maker and content creator. I film birthdays, weddings and other events, work with businesses and teach SMM."] }),
    section("experience", { heading: ["Մասնագիտական փորձ", "Профессиональный опыт", "Professional experience"] }),
    section("achievements", { heading: ["Ձեռքբերումներ", "Достижения", "Achievements"] }),
    section("cta", { heading: ["Աշխատե՞նք միասին", "Поработаем вместе?", "Shall we work together?"], ctaLabel: BOOK, cta2Label: ["Ուսուցում", "Обучение", "Education"] }, { ctaHref: "/book", cta2Href: "/education" }),
  ] },
  { key: "services", title: ["Ծառայություններ", "Услуги", "Services"], sections: [
    section("services", { heading: ["Ծառայություններ", "Услуги", "Services"], body: ["Ընտրեք ծառայությունը և ուղարկեք հայտ։ Ամեն հայտ դիտարկվում է անձամբ։", "Выберите услугу и отправьте заявку. Каждая заявка рассматривается лично.", "Choose a service and send a request. Every request is reviewed personally."] }, { layout: "detailed" }),
    section("faq", { heading: ["Հաճախ տրվող հարցեր", "Частые вопросы", "Frequently asked questions"] }),
  ] },
  { key: "partnership", title: ["Համագործակցություն", "Партнёрство", "Partnership"], sections: [
    section("text_image", { heading: ["SMM համագործակցություն բիզնեսի համար", "SMM-партнёрство для бизнеса", "SMM partnership for businesses"], body: ["Փոքր և մեծ բիզնեսների համար։ Սկսում ենք բրիֆից, հետո համաձայնեցնում ենք ծավալը, ժամկետն ու գինը։", "Для малого и крупного бизнеса. Начинаем с брифа, затем согласуем объём, сроки и цену.", "For small and large businesses. We start with a brief, then agree on scope, timing and price."], ctaLabel: ["Լրացնել բրիֆը", "Заполнить бриф", "Fill in the brief"], cta2Label: ["Ամրագրել խորհրդատվություն", "Записаться на консультацию", "Request a consultation"] }, { ctaHref: "#brief", cta2Href: "/book?type=consultation" }),
    section("packages", { heading: ["Համագործակցության ձևեր", "Форматы сотрудничества", "Ways to work together"] }),
    section("brief_form", { heading: ["Բիզնես բրիֆ", "Бизнес-бриф", "Business brief"], body: ["Որքան մանրամասն լրացնեք, այնքան ճշգրիտ կլինի առաջարկը։", "Чем подробнее вы ответите, тем точнее будет предложение.", "The more detail you give, the more accurate the proposal."] }),
  ] },
  { key: "portfolio", title: ["Պորտֆոլիո", "Портфолио", "Portfolio"], sections: [section("portfolio", { heading: ["Պորտֆոլիո", "Портфолио", "Portfolio"] }, { layout: "filter" })] },
  { key: "education", title: ["Ուսուցում", "Обучение", "Education"], sections: [
    section("text_image", { heading: ["Սովորեք SMM պրակտիկայով", "Учитесь SMM на практике", "Learn SMM by doing it"], body: ["Չորս ձևաչափ՝ անհատական դասեր, խմբային դասընթացներ, մենթորություն և վորքշոփներ։ Օնլայն կամ տեղում։", "Четыре формата: индивидуальные уроки, групповые курсы, менторство и воркшопы. Онлайн или очно.", "Four formats: individual lessons, group courses, mentorship and workshops. Online or in person."] }),
    section("formats", { heading: ["Ձևաչափեր", "Форматы", "Formats"] }),
    section("courses", { heading: ["Ծրագրեր", "Программы", "Programs"] }, { layout: "filter" }),
    section("testimonials", { heading: ["Ուսանողների կարծիքներ", "Отзывы студентов", "Student testimonials"] }, { layout: "students" }),
    section("faq", { heading: ["Հաճախ տրվող հարցեր", "Частые вопросы", "Frequently asked questions"] }),
  ] },
  { key: "blog", title: ["Բլոգ", "Блог", "Blog"], sections: [section("blog", { heading: ["Բլոգ", "Блог", "Blog"] }, { layout: "filter" })] },
  { key: "contact", title: ["Կապ", "Контакты", "Contact"], sections: [section("contact_form", { heading: ["Գրեք ինձ", "Напишите мне", "Write to me"], body: ["Բիզնես առաջարկի համար ավելի հարմար է լրացնել բրիֆը։", "Для бизнес-предложения удобнее заполнить бриф.", "For a business proposal, the brief is the better place to start."], ctaLabel: ["Բիզնես բրիֆ", "Бизнес-бриф", "Business brief"], cta2Label: ["Խորհրդատվություն", "Консультация", "Consultation"] }, { ctaHref: "/partnership#brief", cta2Href: "/book?type=consultation" })] },
  { key: "privacy", title: ["Գաղտնիության քաղաքականություն", "Политика конфиденциальности", "Privacy policy"], sections: [legal(
    `${DRAFT[0]}<h2>Ինչ տվյալներ ենք հավաքում</h2><p>Միայն այն, ինչ դուք եք լրացնում ձևերում՝ անուն, էլ. փոստ, հեռախոս, հայտի պատասխաններ և կցված ֆայլեր։ Ուսանողների համար՝ նաև հաշվի, մասնակցության և վճարումների տվյալներ։</p><h2>Ինչի համար</h2><p>Հայտին պատասխանելու, ծառայությունը կամ ուսուցումը կազմակերպելու համար։ Տվյալները չեն վաճառվում։</p><h2>Ովքեր են մշակում</h2><p>Կայքի հոսթինգի, տվյալների բազայի, ֆայլերի պահպանման, նամակների և վճարումների մատակարարները՝ միայն ծառայությունն ապահովելու համար։</p><h2>Ձեր իրավունքները</h2><p>Կարող եք խնդրել տեսնել, ուղղել կամ ջնջել ձեր տվյալները՝ գրելով «Կապ» էջից։</p>`,
    `${DRAFT[1]}<h2>Какие данные мы собираем</h2><p>Только то, что вы указываете в формах: имя, почту, телефон, ответы и вложения. Для студентов также данные аккаунта, участия и оплат.</p><h2>Для чего</h2><p>Чтобы ответить на заявку и организовать услугу или обучение. Данные не продаются.</p><h2>Кто обрабатывает</h2><p>Поставщики хостинга, базы данных, хранения файлов, почты и платежей, только для работы сервиса.</p><h2>Ваши права</h2><p>Вы можете запросить доступ, исправление или удаление данных через страницу «Контакты».</p>`,
    `${DRAFT[2]}<h2>What we collect</h2><p>Only what you enter in forms: name, email, phone, answers and attachments. For students, also account, participation and payment records.</p><h2>Why</h2><p>To answer your request and to deliver the service or course. Data is not sold.</p><h2>Who processes it</h2><p>Providers of hosting, database, file storage, email and payments, only to run the service.</p><h2>Your rights</h2><p>You can ask to see, correct or delete your data through the Contact page.</p>`)] },
  { key: "terms", title: ["Օգտագործման պայմաններ", "Условия использования", "Terms and conditions"], sections: [legal(
    `${DRAFT[0]}<h2>Հայտեր</h2><p>Կայքով ուղարկված հայտը պայմանագիր կամ հաստատված ամրագրում չէ։ Այն ուժի մեջ է մտնում միայն հաստատումից հետո։</p><h2>Վճարում</h2><p>Գինն ու վճարման կարգը համաձայնեցվում են մինչև աշխատանքի սկիզբը։</p><h2>Ուսումնական նյութեր</h2><p>Նյութերը նախատեսված են միայն գրանցված ուսանողի անձնական օգտագործման համար։</p>`,
    `${DRAFT[1]}<h2>Заявки</h2><p>Заявка с сайта не является договором или подтверждённой записью. Она вступает в силу только после подтверждения.</p><h2>Оплата</h2><p>Цена и порядок оплаты согласуются до начала работы.</p><h2>Учебные материалы</h2><p>Материалы предназначены только для личного использования записанным студентом.</p>`,
    `${DRAFT[2]}<h2>Requests</h2><p>A request sent through this site is not a contract or a confirmed booking. It takes effect only once confirmed.</p><h2>Payment</h2><p>Price and payment terms are agreed before work begins.</p><h2>Learning materials</h2><p>Materials are for the personal use of the enrolled student only.</p>`)] },
  { key: "cookies", title: ["Cookie քաղաքականություն", "Политика cookie", "Cookie policy"], sections: [legal(
    `${DRAFT[0]}<p>Անհրաժեշտ cookie-ները պահում են մուտքը հաշիվ։ Թեմայի և համաձայնության ընտրությունը պահվում է ձեր բրաուզերում։ Վիճակագրության cookie-ները միանում են միայն ձեր համաձայնությունից հետո։</p>`,
    `${DRAFT[1]}<p>Необходимые cookie сохраняют вход в аккаунт. Выбор темы и согласие хранятся в вашем браузере. Cookie статистики включаются только после вашего согласия.</p>`,
    `${DRAFT[2]}<p>Essential cookies keep you logged in. Your theme and consent choices are kept in your browser. Analytics cookies start only after you consent.</p>`)] },
  { key: "disclaimer", title: ["Պատասխանատվության սահմանափակում", "Отказ от ответственности", "Disclaimer"], sections: [legal(
    `${DRAFT[0]}<p>Կայքի նյութերը տեղեկատվական են։ Սոցցանցերի արդյունքները կախված են շատ գործոններից և չեն երաշխավորվում։</p>`,
    `${DRAFT[1]}<p>Материалы сайта носят информационный характер. Результаты в соцсетях зависят от многих факторов и не гарантируются.</p>`,
    `${DRAFT[2]}<p>The content of this site is informational. Social media results depend on many factors and are not guaranteed.</p>`)] },
];

const SERVICES: { type: string; form?: string; featured?: boolean; title: L3; summary: L3; includes?: L3 }[] = [
  { type: "smm_service", featured: true, title: ["SMM ծառայություններ", "SMM-услуги", "SMM services"], summary: ["Սոցցանցերի վարում և զարգացում։ Ծավալը համաձայնեցնում ենք ըստ ձեր նպատակի։", "Ведение и развитие соцсетей. Объём работ согласуем под вашу цель.", "Running and growing your social media. We agree on the scope around your goal."] },
  { type: "reel", form: "reel", featured: true, title: ["Reels պատրաստում", "Создание Reels", "Reel making"], summary: ["Ծնունդներ, հարսանիքներ, միջոցառումներ և բիզնես։ Կարող եք պատվիրել նկարահանում, մոնտաժ կամ երկուսը միասին։", "Дни рождения, свадьбы, мероприятия и бизнес. Можно заказать съёмку, монтаж или всё вместе.", "Birthdays, weddings, events and business. Order shooting, editing, or both."], includes: ["Միայն նկարահանում\nՄիայն մոնտաժ\nՆկարահանում և մոնտաժ", "Только съёмка\nТолько монтаж\nСъёмка и монтаж", "Shooting only\nEditing only\nShooting and editing"] },
  { type: "smm_service", featured: true, title: ["Կոնտենտի ստեղծում", "Создание контента", "Content creation"], summary: ["Լուսանկարներ, տեսանյութեր և տեքստեր ձեր էջի համար։", "Фото, видео и тексты для вашей страницы.", "Photos, videos and copy for your page."] },
  { type: "partnership_consultation", form: "brief", title: ["SMM համագործակցություն բիզնեսի համար", "SMM-партнёрство для бизнеса", "Business SMM partnership"], summary: ["Շարունակական աշխատանք ձեր բիզնեսի հետ՝ ամսական, անհատական փաթեթով կամ միայն Reels։", "Постоянная работа с вашим бизнесом: ежемесячно, по индивидуальному пакету или только Reels.", "Ongoing work with your business: monthly, as a custom package, or Reels only."] },
  { type: "consultation", form: "consultation", title: ["Խորհրդատվություն", "Консультация", "Consultation"], summary: ["Քննարկում ենք ձեր էջը, հարցերը և հաջորդ քայլերը։", "Обсуждаем вашу страницу, вопросы и следующие шаги.", "We go over your page, your questions and the next steps."] },
];
const PACKAGES: { custom: boolean; title: L3; summary: L3 }[] = [
  { custom: false, title: ["Ամսական SMM", "Ежемесячный SMM", "Monthly SMM"], summary: ["Շարունակական համագործակցություն՝ ամսական պլանով։", "Постоянное сотрудничество по месячному плану.", "Ongoing partnership on a monthly plan."] },
  { custom: true, title: ["Անհատական փաթեթ", "Индивидуальный пакет", "Custom package"], summary: ["Ծառայությունների կազմը որոշում ենք միասին՝ ըստ բրիֆի։", "Состав услуг определяем вместе по брифу.", "We choose the services together, based on your brief."] },
  { custom: false, title: ["Միայն Reels", "Только Reels", "Reels only"], summary: ["Reels ձեր բիզնեսի էջի համար՝ առանց էջի վարման։", "Reels для страницы бизнеса без её ведения.", "Reels for your business page, without page management."] },
];

const NAV: [string, L3, string][] = [
  ["/", ["Գլխավոր", "Главная", "Home"], "header"], ["/about", ["Իմ մասին", "Обо мне", "About"], "header"], ["/services", ["Ծառայություններ", "Услуги", "Services"], "header"],
  ["/partnership", ["Համագործակցություն", "Партнёрство", "Partnership"], "header"], ["/portfolio", ["Պորտֆոլիո", "Портфолио", "Portfolio"], "header"], ["/education", ["Ուսուցում", "Обучение", "Education"], "header"],
  ["/blog", ["Բլոգ", "Блог", "Blog"], "header"], ["/contact", ["Կապ", "Контакты", "Contact"], "header"],
  ["/privacy", ["Գաղտնիություն", "Конфиденциальность", "Privacy"], "footer"], ["/terms", ["Պայմաններ", "Условия", "Terms"], "footer"], ["/cookies", ["Cookie", "Cookie", "Cookies"], "footer"], ["/disclaimer", ["Սահմանափակում", "Отказ от ответственности", "Disclaimer"], "footer"],
];

const FAQS: [L3, L3][] = [
  [["Հայտն ուղարկելուց հետո ամրագրումը հաստատվա՞ծ է", "Запись подтверждена сразу после отправки заявки?", "Is my booking confirmed once I send a request?"], ["Ոչ։ Գոհարը նախ դիտում է հայտը, հետո ընդունում, մերժում կամ հավելյալ հարց տալիս։ Կարգավիճակը տեսնում եք հայտի հղումով։", "Нет. Гоар сначала рассматривает заявку, затем принимает её, отклоняет или задаёт уточняющий вопрос. Статус виден по ссылке заявки.", "No. Gohar first reviews the request, then accepts it, declines it or asks for more details. You can follow the status through your request link."]],
  [["Կարո՞ղ եմ պատվիրել միայն մոնտաժ", "Можно заказать только монтаж?", "Can I order editing only?"], ["Այո։ Reels-ի համար կա երեք տարբերակ՝ միայն նկարահանում, միայն մոնտաժ կամ երկուսը միասին։", "Да. Для Reels есть три варианта: только съёмка, только монтаж или всё вместе.", "Yes. For Reels there are three options: shooting only, editing only, or both."]],
  [["Ուսուցումն օնլա՞յն է", "Обучение проходит онлайн?", "Is the education online?"], ["Հնարավոր է և՛ օնլայն, և՛ տեղում։ Ձևաչափը նշված է յուրաքանչյուր ծրագրի էջում։", "Возможны оба варианта, онлайн и очно. Формат указан на странице каждой программы.", "Both online and in person are possible. The format is shown on each program page."]],
];

const HI: L3 = ["Բարև, {{name}}։", "Здравствуйте, {{name}}!", "Hello {{name}},"];
const mail = (key: string, subject: L3, body: L3): [string, L3, L3] => [key, subject, body.map((b, i) => `${HI[i]}\n\n${b}`) as L3];
const EMAILS: [string, L3, L3][] = [
  mail("booking_received", ["Հայտը ստացված է՝ {{reference}}", "Заявка получена: {{reference}}", "Request received: {{reference}}"], ["Ստացել ենք ձեր հայտը՝ {{subject}}։ Այն դեռ հաստատված չէ։ Գոհարը կդիտի և կպատասխանի ձեզ։\n\nՀայտի էջը՝ {{link}}", "Мы получили вашу заявку: {{subject}}. Она ещё не подтверждена. Гоар рассмотрит её и ответит вам.\n\nСтраница заявки: {{link}}", "We received your request: {{subject}}. It is not confirmed yet. Gohar will review it and reply to you.\n\nYour request: {{link}}"]),
  mail("lead_received", ["Հաղորդագրությունը ստացված է", "Сообщение получено", "Message received"], ["Շնորհակալություն։ Ստացել ենք ձեր հաղորդագրությունը և կպատասխանենք։", "Спасибо. Мы получили ваше сообщение и ответим вам.", "Thank you. We received your message and will reply to you."]),
  mail("booking_approved", ["Հայտն ընդունված է՝ {{reference}}", "Заявка одобрена: {{reference}}", "Request approved: {{reference}}"], ["{{subject}} հայտն ընդունված է։ {{date}}\n{{message}}\n\nՀաջորդ քայլերը՝ {{link}}", "Заявка «{{subject}}» одобрена. {{date}}\n{{message}}\n\nСледующие шаги: {{link}}", "Your request for {{subject}} is approved. {{date}}\n{{message}}\n\nNext steps: {{link}}"]),
  mail("booking_rejected", ["Հայտի մասին՝ {{reference}}", "О вашей заявке: {{reference}}", "About your request: {{reference}}"], ["Ցավոք, այս անգամ չենք կարող ընդունել {{subject}} հայտը։\n{{message}}", "К сожалению, в этот раз мы не можем принять заявку «{{subject}}».\n{{message}}", "Unfortunately we cannot accept your request for {{subject}} this time.\n{{message}}"]),
  mail("info_request", ["Պետք է լրացուցիչ տեղեկություն՝ {{reference}}", "Нужна дополнительная информация: {{reference}}", "More information needed: {{reference}}"], ["{{message}}\n\nՊատասխանեք այստեղ՝ {{link}}", "{{message}}\n\nОтветьте здесь: {{link}}", "{{message}}\n\nReply here: {{link}}"]),
  mail("payment_instructions", ["Վճարում՝ {{reference}}", "Оплата: {{reference}}", "Payment: {{reference}}"], ["{{subject}}\nՎճարման ենթակա գումարը՝ {{amount}}\n{{message}}\n\nՎճարման եղանակները՝ {{link}}", "{{subject}}\nСумма к оплате: {{amount}}\n{{message}}\n\nСпособы оплаты: {{link}}", "{{subject}}\nAmount due: {{amount}}\n{{message}}\n\nWays to pay: {{link}}"]),
  mail("payment_confirmed", ["Վճարումը ստացված է՝ {{reference}}", "Оплата получена: {{reference}}", "Payment received: {{reference}}"], ["Ստացել ենք {{amount}} վճարումը։\n\n{{link}}", "Мы получили оплату {{amount}}.\n\n{{link}}", "We received your payment of {{amount}}.\n\n{{link}}"]),
  mail("booking_confirmed", ["Հաստատված է՝ {{reference}}", "Подтверждено: {{reference}}", "Confirmed: {{reference}}"], ["{{subject}} ամրագրումը հաստատված է։ {{date}}\n{{message}}\n\n{{link}}", "Запись «{{subject}}» подтверждена. {{date}}\n{{message}}\n\n{{link}}", "Your booking for {{subject}} is confirmed. {{date}}\n{{message}}\n\n{{link}}"]),
  mail("enrollment_confirmed", ["Գրանցումը հաստատված է՝ {{subject}}", "Запись на обучение подтверждена: {{subject}}", "Enrollment confirmed: {{subject}}"], ["Ձեր մասնակցությունը հաստատված է։ Նյութերն ու ժամանակացույցը կգտնեք ձեր էջում։\n{{message}}\n\n{{link}}", "Ваше участие подтверждено. Материалы и расписание есть в вашем кабинете.\n{{message}}\n\n{{link}}", "Your place is confirmed. Materials and the schedule are in your account.\n{{message}}\n\n{{link}}"]),
  mail("booking_reminder", ["Հիշեցում՝ {{subject}}", "Напоминание: {{subject}}", "Reminder: {{subject}}"], ["Հիշեցնում ենք՝ {{subject}}, {{date}}։\n\n{{link}}", "Напоминаем: {{subject}}, {{date}}.\n\n{{link}}", "A reminder: {{subject}}, {{date}}.\n\n{{link}}"]),
  mail("booking_rescheduled", ["Ժամը փոխվել է՝ {{reference}}", "Время изменено: {{reference}}", "Time changed: {{reference}}"], ["{{subject}}՝ նոր ժամը {{date}}։\n{{message}}\n\n{{link}}", "{{subject}}: новое время {{date}}.\n{{message}}\n\n{{link}}", "{{subject}}: the new time is {{date}}.\n{{message}}\n\n{{link}}"]),
  mail("booking_cancelled", ["Չեղարկված է՝ {{reference}}", "Отменено: {{reference}}", "Cancelled: {{reference}}"], ["{{subject}} ամրագրումը չեղարկված է։\n{{message}}", "Запись «{{subject}}» отменена.\n{{message}}", "Your booking for {{subject}} is cancelled.\n{{message}}"]),
  mail("student_invite", ["Ձեր ուսանողական էջը", "Ваш кабинет студента", "Your student account"], ["Բացել ենք ձեր էջը {{subject}} ծրագրի համար։ Սահմանեք գաղտնաբառ՝ {{link}}\n\nՀղումը գործում է 7 օր։", "Мы создали ваш кабинет для программы «{{subject}}». Задайте пароль: {{link}}\n\nСсылка действует 7 дней.", "We created your account for {{subject}}. Set your password: {{link}}\n\nThe link works for 7 days."]),
  mail("verify_email", ["Հաստատեք ձեր էլ. փոստը", "Подтвердите почту", "Verify your email"], ["Հաստատեք հասցեն՝ {{link}}", "Подтвердите адрес: {{link}}", "Confirm your address: {{link}}"]),
  mail("reset_password", ["Գաղտնաբառի վերականգնում", "Восстановление пароля", "Reset your password"], ["Սահմանեք նոր գաղտնաբառ՝ {{link}}\n\nՀղումը գործում է 2 ժամ։ Եթե դուք չեք խնդրել, անտեսեք նամակը։", "Задайте новый пароль: {{link}}\n\nСсылка действует 2 часа. Если вы не запрашивали, проигнорируйте письмо.", "Set a new password: {{link}}\n\nThe link works for 2 hours. If you did not ask for it, ignore this message."]),
  mail("certificate_issued", ["Ձեր հավաստագիրը՝ {{subject}}", "Ваш сертификат: {{subject}}", "Your certificate: {{subject}}"], ["Ձեր հավաստագիրը պատրաստ է՝ {{link}}", "Ваш сертификат готов: {{link}}", "Your certificate is ready: {{link}}"]),
  ["admin_new_request", ["Նոր հայտ՝ {{subject}}", "Новая заявка: {{subject}}", "New request: {{subject}}"], ["{{name}} ({{email}})\n{{subject}} {{date}}\n\n{{link}}", "{{name}} ({{email}})\n{{subject}} {{date}}\n\n{{link}}", "{{name}} ({{email}})\n{{subject}} {{date}}\n\n{{link}}"]],
];

export async function seed(db: Db) {
  for (const r of DEFAULT_ROLES) await db.insert(s.roles).values({ ...r, system: true }).onConflictDoNothing();
  const [marker] = await db.select().from(s.settings).where(eq(s.settings.key, "seed"));
  if (marker) return;
  await db.transaction(async (tx) => {
    const put = async (table: PgTable, entity: string, values: Record<string, unknown>, sortOrder: number, tr: { locale: string; data: Record<string, unknown> }[], slug = false) => {
      const [row] = (await tx.insert(table).values({ status: "published", sortOrder, ...values } as never).returning()) as { id: string }[];
      if (tr.length) await tx.insert(s.translations).values(tr.map((x) => ({ entity, entityId: row.id, locale: x.locale, status: "published", data: x.data, slug: slug ? slugify(String(x.data.title)) : null })));
      return row.id;
    };
    const formIds: Record<string, string> = {};
    for (const [i, f] of FORMS.entries()) formIds[f.key] = await put(s.forms, "forms", f, i, []);
    for (const [i, p] of PAGES.entries()) await put(s.pages, "pages", { key: p.key, system: true, draft: p.sections, live: p.sections, publishedAt: new Date() }, i, each((k) => ({ title: p.title[k], seoTitle: "", seoDescription: p.desc?.[k] ?? "" })));
    for (const [i, [href, title, location]] of NAV.entries()) await put(s.navItems, "navItems", { href, location }, i, each((k) => ({ title: title[k] })));
    const ids: string[] = [];
    for (const [i, x] of SERVICES.entries()) ids.push(await put(s.services, "services", { bookingType: x.type, formId: x.form ? formIds[x.form] : null, featured: x.featured ?? false }, i, each((k) => ({ title: x.title[k], summary: x.summary[k], includes: x.includes?.[k] ?? "" })), true));
    for (const [i, x] of PACKAGES.entries()) await put(s.packages, "packages", { serviceId: ids[3], custom: x.custom }, i, each((k) => ({ title: x.title[k], summary: x.summary[k] })));
    for (const [i, [q, a]] of FAQS.entries()) await put(s.faqs, "faqs", {}, i, each((k) => ({ title: q[k], answer: a[k] })));
    for (const [i, [key, subject, body]] of EMAILS.entries()) await put(s.emailTemplates, "emailTemplates", { key }, i, each((k) => ({ subject: subject[k], body: body[k] })));
    await put(s.certificateTemplates, "certificateTemplates", { name: "Default" }, 0, each((k) => ({ heading: ["Հավաստագիր", "Сертификат", "Certificate"][k], body: ["հաջողությամբ ավարտել է ծրագիրը", "успешно завершил(а) программу", "has successfully completed the program"][k] })));
    await tx.insert(s.settings).values([
      { key: "social", value: { instagram: "https://www.instagram.com/gohar.abroyan/", instagramReels: "https://www.instagram.com/gohars.reels/" } },
      { key: "seed", value: { at: new Date().toISOString() } },
    ]);
  });
}
