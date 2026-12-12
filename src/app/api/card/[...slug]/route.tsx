import { ImageResponse } from "next/og";
import { shareCard } from "@/lib/data/share";

/** 1200x630 preview image for a share card. Used for link previews and the Download button. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const parts = slug.map((s) => s.replace(/\.png$/, ""));
  const card = await shareCard(parts).catch(() => null);
  const download = new URL(req.url).searchParams.has("download");

  const good = card?.tone === "good";
  const accent = good ? "#6ee7b7" : "#fda4af";
  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 64,
        background: good
          ? "linear-gradient(135deg, #04130d 0%, #09090b 55%, #0b1f17 100%)"
          : "linear-gradient(135deg, #1a0609 0%, #09090b 55%, #1f0b10 100%)",
        color: "#f4f4f5",
        fontFamily: "Geist, sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 30 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 12,
            background: "#8dc63f",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#09090b",
            fontSize: 28,
            fontWeight: 700,
          }}
        >
          P
        </div>
        <div style={{ display: "flex", fontWeight: 600 }}>Paper Hands</div>
        <div style={{ display: "flex", marginLeft: "auto", color: "#8dc63f", fontSize: 26 }}>
          paper-hands.mkobtsev.workers.dev
        </div>
      </div>

      {card ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 36 }}>
            {card.image ? (
              // biome-ignore lint/performance/noImgElement: rendered to an image by Satori
              <img src={card.image} width={56} height={56} style={{ borderRadius: 28 }} alt="" />
            ) : null}
            <div
              style={{
                display: "flex",
                color: "#d4d4d8",
                whiteSpace: card.badge ? "nowrap" : "normal",
              }}
            >
              {card.kicker}
            </div>
            {card.badge ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 12,
                  marginLeft: "auto",
                  padding: "8px 22px",
                  borderRadius: 999,
                  border: "1px solid rgba(141,198,63,0.4)",
                  background: "rgba(141,198,63,0.12)",
                  fontSize: 28,
                  color: "#e4e4e7",
                }}
              >
                <span style={{ color: "#8dc63f", fontWeight: 700, fontSize: 34 }}>
                  {card.badge.value}
                </span>
                <span>{card.badge.label}</span>
              </div>
            ) : null}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 120,
              fontWeight: 700,
              color: accent,
              lineHeight: 1.05,
            }}
          >
            {card.value}
          </div>
          <div style={{ display: "flex", fontSize: 28, color: "#a1a1aa", maxWidth: 1070 }}>
            {card.caption}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 700 }}>Who sold too early?</div>
          <div style={{ display: "flex", fontSize: 34, color: "#a1a1aa" }}>
            Halls of regret, token checks and wallet stats on real Solana trades.
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: 24 }}>
        {(card?.facts ?? []).map((f) => (
          <div
            key={f.label}
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "16px 24px",
              borderRadius: 20,
              border: "1px solid #27272a",
              background: "rgba(24,24,27,0.7)",
            }}
          >
            <div style={{ display: "flex", fontSize: 22, color: "#a1a1aa" }}>{f.label}</div>
            <div style={{ display: "flex", fontSize: 36, fontWeight: 600 }}>{f.value}</div>
          </div>
        ))}
        <div
          style={{
            display: "flex",
            marginLeft: "auto",
            alignSelf: "flex-end",
            fontSize: 24,
            color: "#a1a1aa",
          }}
        >
          Onchain data by CoinGecko
        </div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=600, s-maxage=600",
        ...(download
          ? {
              "Content-Disposition": `attachment; filename="paper-hands-${parts.join("-").slice(0, 60)}.png"`,
            }
          : {}),
      },
    },
  );
  return image;
}
