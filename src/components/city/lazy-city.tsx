"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { City } from "@/lib/data/city";

/** three.js loads only when the city is about to scroll into view. */
export const TraderCity = dynamic(() => import("./trader-city"), {
  ssr: false,
  loading: () => <CityPlaceholder />,
});

export function preloadCity(): void {
  void import("./trader-city");
}

export function CityPlaceholder({ height = 440 }: { height?: number }) {
  return (
    <div
      className="animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/40"
      style={{ height }}
    />
  );
}

export function LazyCity({
  city,
  focusId,
  height = 480,
}: {
  city: City;
  focusId?: string;
  height?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref}>
      {near ? (
        <TraderCity city={city} focusId={focusId} height={height} />
      ) : (
        <CityPlaceholder height={height} />
      )}
    </div>
  );
}
