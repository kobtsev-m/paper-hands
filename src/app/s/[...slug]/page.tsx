import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { shareCard } from "@/lib/data/share";
import { ShareView } from "./share-view";

type Props = { params: Promise<{ slug: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const card = await shareCard(slug).catch(() => null);
  if (!card) return { title: "Share card" };
  const image = `/api/card/${slug.join("/")}`;
  const title = `${card.kicker}: ${card.value}`;
  return {
    title,
    description: card.caption,
    openGraph: {
      title,
      description: card.caption,
      images: [{ url: image, width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", title, description: card.caption, images: [image] },
  };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const card = await shareCard(slug).catch(() => null);
  if (!card) notFound();
  return (
    <div className="mx-auto max-w-2xl space-y-6 py-4">
      <ShareView card={card} path={`/s/${slug.join("/")}`} image={`/api/card/${slug.join("/")}`} />
      <p className="text-center text-sm text-zinc-400">
        <Link href={card.source} className="text-gecko hover:underline">
          See the full story
        </Link>{" "}
        or{" "}
        <Link href="/" className="text-gecko hover:underline">
          browse the halls
        </Link>
        .
      </p>
    </div>
  );
}
