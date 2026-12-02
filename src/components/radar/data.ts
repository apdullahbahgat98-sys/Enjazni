import { BatteryCharging, Pill, Car, Wrench, Zap, ShoppingCart, type LucideIcon } from "lucide-react";

export type CategoryId = "charger" | "pharmacy" | "ride" | "tools" | "quick" | "market";
export const CATEGORIES: { id: CategoryId; label: string; icon: LucideIcon }[] = [
  { id: "charger", label: "شاحن", icon: BatteryCharging },
  { id: "pharmacy", label: "دواء من الصيدلية", icon: Pill },
  { id: "ride", label: "توصيلة صغيرة", icon: Car },
  { id: "tools", label: "أدوات", icon: Wrench },
  { id: "quick", label: "مساعدة سريعة", icon: Zap },
  { id: "market", label: "حاجة من السوبر ماركت", icon: ShoppingCart },
];
export const categoryOf = (id: CategoryId) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[4]!;

// Radar scope is all of Egypt: distances are in kilometres from the user.
export const CITIES = ["القاهرة", "الجيزة", "الإسكندرية", "المنصورة", "طنطا", "أسيوط", "الأقصر", "أسوان"] as const;
export type City = (typeof CITIES)[number];

// NOTE: the old mock helpers/requests/leaderboard lived here. They moved to
// src/backend/seed.ts as clearly-flagged demo data served by the real service
// layer; real accounts, requests and points never mix with them.
