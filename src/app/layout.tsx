import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Author } from "@/components/Author";
import { NavLinks } from "@/components/NavLinks";
import { WalletMenu } from "@/components/wallet/WalletMenu";
import { WalletProvider } from "@/lib/wallet/provider";
import "./globals.css";

export const SITE_URL = "https://paper-hands.mkobtsev.workers.dev";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Paper Hands", template: "%s · Paper Hands" },
  description:
    "Real Solana wallets that sold too early, cashed out big or held all the way down. Built on CoinGecko onchain data.",
  openGraph: {
    title: "Paper Hands",
    description: "Who sold too early? Real wallets, real regrets, on CoinGecko onchain data.",
    images: ["/api/card/home"],
    type: "website",
  },
  twitter: { card: "summary_large_image", images: ["/api/card/home"] },
};

function Logo() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
      <rect width="24" height="24" rx="7" className="fill-gecko/15" />
      <path
        d="M4 17 L9 12 L12 14 L20 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-gecko"
      />
      <circle cx="9" cy="12" r="2" className="fill-rose-400" />
    </svg>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col">
        <WalletProvider>
          <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 text-sm sm:flex-nowrap sm:px-5 sm:py-3">
              <Link
                href="/"
                className="flex shrink-0 items-center gap-2 font-semibold tracking-tight"
              >
                <Logo />
                Paper Hands
              </Link>
              <NavLinks />
              <WalletMenu />
            </div>
          </header>
          <main className="mx-auto min-h-[calc(100svh-3rem)] w-full max-w-5xl flex-1 space-y-8 px-4 py-6 sm:px-5 sm:py-10">
            {children}
          </main>
          <Footer />
        </WalletProvider>
      </body>
    </html>
  );
}

function Footer() {
  return (
    <footer className="border-t border-zinc-800/80 bg-zinc-950">
      <div className="mx-auto max-w-5xl space-y-3 px-4 py-6 text-sm sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="flex items-center gap-2 font-semibold">
            <Logo /> Paper Hands
            <span className="hidden font-normal text-zinc-500 sm:inline">
              Real wallets, real outcomes.
            </span>
          </p>
          <Author />
        </div>
        <p className="max-w-3xl text-xs leading-relaxed text-zinc-500">
          Built for the CoinGecko x Superteam hackathon, Consumer track. Data from the CoinGecko
          onchain API (top traders, wallet PnL, trades, OHLCV, prices) and Solana RPC (mint and
          freeze checks). Trade dates are estimated from average prices. Price and onchain data by{" "}
          <a
            className="text-gecko underline-offset-2 hover:underline"
            href="https://www.coingecko.com"
            target="_blank"
            rel="noreferrer"
          >
            CoinGecko
          </a>
          . Not financial advice.
        </p>
      </div>
    </footer>
  );
}
