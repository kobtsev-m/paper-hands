import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Paper Hands",
  description: "Real Solana wallets, real outcomes: regrets, wins and checks on CoinGecko data",
};

const nav = [
  { href: "/", label: "Halls" },
  { href: "/token-check", label: "Before you buy" },
  { href: "/alerts", label: "Rug alert" },
  { href: "/me", label: "Wallet stats" },
];

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="border-b border-zinc-800">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-4 px-5 py-4 text-sm">
            <Link href="/" className="font-semibold">
              Paper Hands
            </Link>
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="text-zinc-400 hover:text-zinc-100">
                {n.label}
              </Link>
            ))}
          </div>
        </nav>
        <main className="mx-auto max-w-3xl space-y-8 px-5 py-10">{children}</main>
      </body>
    </html>
  );
}
