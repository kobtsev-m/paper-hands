"use client";

import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { Attribution, buttonCls, Card, ghostCls, inputCls, SourceBadge } from "@/components/ui";
import { WalletButton } from "@/components/WalletButton";
import { CURRENCIES, type Currency } from "@/lib/currencies";
import { BASE58_ADDRESS, MINTS } from "@/lib/solana/constants";
import { newReference, transferRequestUrl } from "@/lib/solana/pay";

type PayToken = "USDC" | "SOL";

interface Fx {
  source: "live" | "sample";
  solana: number | null;
  usdc: number | null;
  at: string;
}

interface Share {
  name: string;
  reference: string;
  url: string;
  qr: string;
  amount: string;
  status: "waiting" | "paid";
  signature?: string;
}

export function Split() {
  const [total, setTotal] = useState("2400");
  const [currency, setCurrency] = useState<Currency>("thb");
  const [people, setPeople] = useState("4");
  const [tip, setTip] = useState("10");
  const [token, setToken] = useState<PayToken>("USDC");
  const [recipient, setRecipient] = useState("");
  const [fx, setFx] = useState<Fx | null>(null);
  const [shares, setShares] = useState<Share[]>([]);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    fetch(`/api/fx?vs=${currency}`)
      .then((r) => r.json())
      .then(setFx)
      .catch(() => setFx(null));
  }, [currency]);

  const perPersonLocal = useMemo(() => {
    const t = Number(total) * (1 + Number(tip || 0) / 100);
    const n = Math.max(1, Math.floor(Number(people)));
    return t / n;
  }, [total, tip, people]);

  const rate = token === "SOL" ? fx?.solana : fx?.usdc;
  const perPersonToken = rate ? perPersonLocal / rate : null;
  const decimals = token === "SOL" ? 4 : 2;

  async function makeShares() {
    if (!perPersonToken || !BASE58_ADDRESS.test(recipient)) return;
    const n = Math.max(1, Math.floor(Number(people)));
    // Round up so the payer never ends up short.
    const amount = (Math.ceil(perPersonToken * 10 ** decimals) / 10 ** decimals).toFixed(decimals);
    const next: Share[] = [];
    for (let i = 1; i < n; i++) {
      const reference = newReference();
      const url = transferRequestUrl({
        recipient,
        amount,
        splToken: token === "USDC" ? MINTS.USDC : undefined,
        reference,
        label: "Split It",
        message: `Share ${i} of ${n}: ${perPersonLocal.toFixed(0)} ${currency.toUpperCase()}`,
      });
      next.push({
        name: `Friend ${i}`,
        reference,
        url,
        amount,
        qr: await QRCode.toDataURL(url, { margin: 1, width: 220 }),
        status: "waiting",
      });
    }
    setShares(next);
  }

  async function checkPayments() {
    setChecking(true);
    try {
      const res = await fetch(`/api/split-status?refs=${shares.map((s) => s.reference).join(",")}`);
      const { results } = (await res.json()) as {
        results: Array<{ ref: string; signature: string | null }>;
      };
      setShares((prev) =>
        prev.map((s) => {
          const r = results.find((x) => x.ref === s.reference);
          return r?.signature ? { ...s, status: "paid", signature: r.signature } : s;
        }),
      );
    } finally {
      setChecking(false);
    }
  }

  const label = "space-y-1 text-sm text-zinc-400";
  const paid = shares.filter((s) => s.status === "paid").length;

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className={`${label} col-span-2`}>
            Bill total
            <div className="flex gap-2">
              <input
                className={inputCls}
                inputMode="decimal"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
              />
              <select
                className={`${inputCls} w-24`}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </label>
          <label className={label}>
            People
            <input
              className={inputCls}
              inputMode="numeric"
              value={people}
              onChange={(e) => setPeople(e.target.value)}
            />
          </label>
          <label className={label}>
            Tip %
            <input
              className={inputCls}
              inputMode="numeric"
              value={tip}
              onChange={(e) => setTip(e.target.value)}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-400">Friends pay in</span>
          {(["USDC", "SOL"] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={`${ghostCls} ${token === t ? "border-gecko text-gecko" : ""}`}
              onClick={() => setToken(t)}
            >
              {t}
            </button>
          ))}
        </div>

        <label className={label}>
          Paid to (your Solana address)
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="Your wallet address"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value.trim())}
            />
            <WalletButton onAddress={setRecipient} />
          </div>
        </label>

        <div className="flex items-end justify-between gap-4 border-t border-zinc-800 pt-4">
          <div>
            <p className="text-sm text-zinc-400">Each person pays</p>
            <p className="text-2xl font-semibold">
              {perPersonLocal.toLocaleString("en-US", { maximumFractionDigits: 0 })}{" "}
              {currency.toUpperCase()}
              <span className="text-zinc-400">
                {" "}
                ≈ {perPersonToken ? perPersonToken.toFixed(decimals) : "…"} {token}
              </span>
            </p>
            <p className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
              1 {token} = {rate?.toLocaleString("en-US") ?? "…"} {currency.toUpperCase()}
              <SourceBadge source={fx?.source} />
            </p>
          </div>
          <button
            type="button"
            className={buttonCls}
            disabled={!perPersonToken || !BASE58_ADDRESS.test(recipient)}
            onClick={makeShares}
          >
            Make QR codes
          </button>
        </div>
      </Card>

      {shares.length > 0 && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-zinc-400">
              {paid} of {shares.length} friends paid. You cover your own share.
            </p>
            <button type="button" className={ghostCls} onClick={checkPayments} disabled={checking}>
              {checking ? "Checking Solana…" : "Check payments"}
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {shares.map((s) => (
              <Card key={s.reference} className="space-y-2 text-center">
                <p className="font-medium">{s.name}</p>
                {/* biome-ignore lint/performance/noImgElement: data URL QR, no optimisation needed */}
                <img
                  src={s.qr}
                  alt={`Solana Pay QR for ${s.name}`}
                  className="mx-auto rounded-lg bg-white p-1"
                />
                <p className="text-sm">
                  {s.amount} {token}
                </p>
                {s.status === "paid" ? (
                  <a
                    className="text-xs text-emerald-300 underline"
                    href={`https://solscan.io/tx/${s.signature}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Paid ✓ view on Solscan
                  </a>
                ) : (
                  <a className="text-xs text-zinc-400 underline" href={s.url}>
                    Open in wallet
                  </a>
                )}
              </Card>
            ))}
          </div>
          <p className="text-xs text-zinc-500">
            QR codes are Solana Pay transfer requests. Payments are matched onchain by a unique
            reference key per friend. Amounts are locked at the rate above.
          </p>
        </>
      )}
      <Attribution />
    </div>
  );
}
