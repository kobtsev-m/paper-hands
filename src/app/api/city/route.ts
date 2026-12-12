import { NextResponse } from "next/server";
import { tokenCity, walletCity } from "@/lib/data/city";
import { BASE58_ADDRESS } from "@/lib/solana/constants";

export const dynamic = "force-dynamic";

/** GET /api/city?token=<mint> or ?wallet=<address>: the towers for the 3D trader city. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  const wallet = url.searchParams.get("wallet");
  const address = token ?? wallet;
  if (!address || !BASE58_ADDRESS.test(address)) {
    return NextResponse.json(
      { error: "Pass ?token= or ?wallet= with a Solana address." },
      { status: 400 },
    );
  }
  const city = token ? await tokenCity(token) : await walletCity(address);
  if (!city) return NextResponse.json({ error: "Not tracked yet." }, { status: 404 });
  return NextResponse.json(city, { headers: { "Cache-Control": "public, max-age=60" } });
}
