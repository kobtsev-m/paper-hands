"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { nav } from "@/lib/nav";

/** Halls also covers the token, wallet and share pages you reach from a hall row. */
function isActive(href: string, path: string): boolean {
  if (href === "/") return path === "/" || /^\/(token|wallet|s)\//.test(path);
  return path === href || path.startsWith(`${href}/`);
}

export function NavLinks() {
  const path = usePathname() ?? "/";
  return (
    <nav className="flex flex-1 flex-wrap items-center gap-1">
      {nav.map((n) => {
        const active = isActive(n.href, path);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 transition-colors ${
              active
                ? "bg-zinc-800/80 text-zinc-50 shadow-[inset_0_-2px_0_0_var(--color-gecko)]"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
            }`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
