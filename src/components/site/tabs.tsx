"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Tabs({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  const active = items.filter((i) => path === i.href || path.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return <nav className="tabs">{items.map((i) => <Link key={i.href} href={i.href} aria-current={i === active ? "page" : undefined}>{i.label}</Link>)}</nav>;
}
