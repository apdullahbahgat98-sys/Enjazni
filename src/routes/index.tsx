import { createFileRoute } from "@tanstack/react-router";
import { RadarApp } from "@/components/radar/RadarApp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "إنجزني - Enjazni | جيرانك ينجزوك في كل مصر" },
      { name: "description", content: "إنجزني: جيرانك ينجزوك في كل مصر — Your neighbours get it done across Egypt." },
      { property: "og:title", content: "إنجزني - Enjazni" },
      { property: "og:description", content: "جيرانك ينجزوك في كل مصر — Your neighbours get it done across Egypt" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RadarApp,
});
