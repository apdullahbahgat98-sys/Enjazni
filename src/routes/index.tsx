import { createFileRoute } from "@tanstack/react-router";
import { RadarApp } from "@/components/radar/RadarApp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "إنجزني - Enjazni | جيرانك ينجزوك في 300 متر" },
      {
        name: "description",
        content: "إنجزني: جيرانك ينجزوك في 300 متر — Your neighbours get it done within 300m.",
      },
      { property: "og:title", content: "إنجزني - Enjazni" },
      {
        property: "og:description",
        content: "جيرانك ينجزوك في 300 متر — Your neighbours get it done within 300m",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RadarApp,
});
