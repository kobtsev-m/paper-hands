"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { nav } from "./nav-items";

/** Halls also covers the token, wallet and share pages you reach from a hall row. */
function isActive(href: string, path: string): boolean {
  if (href === "/") return path === "/" || /^\/(token|wallet|s)\//.test(path);
  return path === href || path.startsWith(`${href}/`);
}

export function NavLinks() {
  const path = usePathname() ?? "/";
  const bar = useRef<HTMLElement>(null);
  // On a phone the tabs scroll sideways: bring the current one into view.
  useEffect(() => {
    const el = bar.current;
    const href = nav.find((n) => isActive(n.href, path))?.href;
    const cur = href ? el?.querySelector<HTMLElement>(`a[href="${href}"]`) : null;
    if (!el || !cur || el.scrollWidth <= el.clientWidth) return;
    const box = el.getBoundingClientRect();
    const tab = cur.getBoundingClientRect();
    if (tab.right > box.right - 16) el.scrollLeft += tab.right - box.right + 16;
    else if (tab.left < box.left + 16) el.scrollLeft -= box.left + 16 - tab.left;
  }, [path]);
  return (
    <nav
      ref={bar}
      className="nav-scroll -mx-4 order-last flex w-[calc(100%+2rem)] items-center overflow-x-auto px-4 sm:order-none sm:mx-0 sm:w-auto sm:flex-1 sm:overflow-visible sm:px-0"
    >
      {nav.map((n) => {
        const active = isActive(n.href, path);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`relative shrink-0 whitespace-nowrap px-3 py-2 transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors ${
              active
                ? "text-zinc-50 after:bg-gecko"
                : "text-zinc-400 after:bg-transparent hover:text-zinc-100"
            }`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
