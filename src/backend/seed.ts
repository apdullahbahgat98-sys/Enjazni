// Demo seed data. Everything here is flagged `demo: true`, stored in the same
// stores but always separable from real user data, and hidden entirely when the
// user turns on "hide demo data" in settings. Real accounts, requests and
// points never mix with these rows.
import type { ChatMessage, RequestItem, User } from "./types";
import { CITY_COORDS, DOKKI, offsetBy } from "./geo";

export const SEED_ANGLE: Record<string, number> = {
  h1: 40,
  h2: 160,
  h3: 250,
  h4: 320,
  h5: 80,
  h6: 200,
  h7: 290,
  h8: 120,
};

export const SEED_HELPERS: (User & { angle: number })[] = [
  { id: "h1", phone: "", name: "أحمد", city: "القاهرة", lat: CITY_COORDS["القاهرة"].lat, lng: CITY_COORDS["القاهرة"].lng, available: true, verified: true, createdAt: 0, demo: true, angle: 40 },
  { id: "h2", phone: "", name: "سارة", city: "الجيزة", lat: CITY_COORDS["الجيزة"].lat, lng: CITY_COORDS["الجيزة"].lng, available: true, verified: true, createdAt: 0, demo: true, angle: 160 },
  { id: "h3", phone: "", name: "محمد", city: "الإسكندرية", lat: CITY_COORDS["الإسكندرية"].lat, lng: CITY_COORDS["الإسكندرية"].lng, available: true, verified: true, createdAt: 0, demo: true, angle: 250 },
  { id: "h4", phone: "", name: "منى", city: "المنصورة", lat: CITY_COORDS["المنصورة"].lat, lng: CITY_COORDS["المنصورة"].lng, available: true, verified: true, createdAt: 0, demo: true, angle: 320 },
  { id: "h5", phone: "", name: "كريم", city: "طنطا", lat: CITY_COORDS["طنطا"].lat, lng: CITY_COORDS["طنطا"].lng, available: true, verified: true, createdAt: 0, demo: true, angle: 80 },
  { id: "h6", phone: "", name: "هبة", city: "أسيوط", lat: CITY_COORDS["أسيوط"].lat, lng: CITY_COORDS["أسيوط"].lng, available: true, verified: true, createdAt: 0, demo: true, angle: 200 },
  { id: "h7", phone: "", name: "عمر", city: "الأقصر", lat: CITY_COORDS["الأقصر"].lat, lng: CITY_COORDS["الأقصر"].lng, available: true, verified: true, createdAt: 0, demo: true, angle: 290 },
  { id: "h8", phone: "", name: "نور", city: "أسوان", lat: CITY_COORDS["أسوان"].lat, lng: CITY_COORDS["أسوان"].lng, available: true, verified: true, createdAt: 0, demo: true, angle: 120 },
];

export const SEED_RATINGS: Record<string, number> = {
  h1: 4.9,
  h2: 5.0,
  h3: 4.8,
  h4: 4.9,
  h5: 4.7,
  h6: 4.9,
  h7: 4.8,
  h8: 5.0,
};

function seedRequest(
  id: string,
  category: RequestItem["category"],
  title: string,
  desc: string,
  city: RequestItem["city"],
  lat: number,
  lng: number,
  minutesAgo: number,
  points: number,
  reward: "points" | "cash",
  urgent: boolean,
  personId: string,
  street: string,
  chatText: string,
): RequestItem {
  const now = Date.now();
  return {
    id,
    requesterId: personId,
    category,
    title,
    desc,
    city,
    lat,
    lng,
    points,
    reward,
    urgent,
    status: "open",
    createdAt: now - minutesAgo * 60 * 1000,
    expiresAt: now - minutesAgo * 60 * 1000 + 30 * 60 * 1000,
    extended: false,
    demo: true,
  };
}

export function seedRequests(): RequestItem[] {
  const near1 = offsetBy(DOKKI, 90, 80); // ~120m from Dokki centre
  const near2 = offsetBy(DOKKI, -170, -180); // ~250m from Dokki centre
  return [
    seedRequest("r1", "charger", "محتاج شاحن تايب سي ضروري", "موبايلي هيفصل ومستني مكالمة مهمة، هرجعهولك في خلال ساعة.", "الجيزة", near1.lat, near1.lng, 3, 15, "points", true, "h5", "شارع التحرير، الدقي", "السلام عليكم، حد معاه شاحن تايب سي؟"),
    seedRequest("r2", "pharmacy", "دواء ضغط من صيدلية العزبي", "والدتي محتاجة الدوا ومش قادرة أنزل، هحوّلك التمن فوراً.", "الجيزة", near2.lat, near2.lng, 8, 30, "points", true, "h2", "شارع مصدق، الدقي", "ربنا يخليك يا ابني لو تقدر تجيبه"),
    seedRequest("r3", "tools", "عايز شنيور ساعة زمن", "هعلّق رف في المطبخ ومحتاج شنيور وبنطة 8 مللي.", "الإسكندرية", CITY_COORDS["الإسكندرية"].lat, CITY_COORDS["الإسكندرية"].lng, 15, 20, "points", false, "h3", "شارع فوزي معاذ، سموحة", "هرجعه نضيف إن شاء الله 😄"),
    seedRequest("r4", "market", "كرتونة لبن وعيش من السوبر ماركت", "عندي ضيوف ومش هلحق أنزل، السوبر ماركت جنبك على الناصية.", "المنصورة", CITY_COORDS["المنصورة"].lat, CITY_COORDS["المنصورة"].lng, 22, 25, "cash", false, "h4", "حي الجامعة", "هديك 20 جنيه شكر 🙏"),
    seedRequest("r5", "ride", "توصيلة لحد محطة القطر", "متأخر على الشغل، المحطة قريبة بس الشنطة تقيلة.", "طنطا", CITY_COORDS["طنطا"].lat, CITY_COORDS["طنطا"].lng, 35, 20, "points", false, "h5", "شارع البحر", "لو حد معاه عربية ورايح ناحية المحطة"),
    seedRequest("r6", "quick", "عايز حد يساعدني أشيل كنبة", "بنقل عفش ومحتاج إيد تانية عشر دقايق بس.", "الأقصر", CITY_COORDS["الأقصر"].lat, CITY_COORDS["الأقصر"].lng, 45, 25, "points", false, "h7", "شارع التلفزيون", "أي حد قريب يقدر يساعد؟"),
  ];
}

export const SEED_CHAT: Record<string, string> = {
  r1: "السلام عليكم، حد معاه شاحن تايب سي؟",
  r2: "ربنا يخليك يا ابني لو تقدر تجيبه",
  r3: "هرجعه نضيف إن شاء الله 😄",
  r4: "هديك 20 جنيه شكر 🙏",
  r5: "لو حد معاه عربية ورايح ناحية المحطة",
  r6: "أي حد قريب يقدر يساعد؟",
};

export const SEED_STREETS: Record<string, string> = {
  r1: "شارع التحرير، الدقي",
  r2: "شارع مصدق، الدقي",
  r3: "شارع فوزي معاذ، سموحة",
  r4: "حي الجامعة",
  r5: "شارع البحر",
  r6: "شارع التلفزيون",
};

/** Demo leaderboard rows (flagged demo, never mixed into real totals). */
export const SEED_LEADERBOARD: { name: string; points: number }[] = [
  { name: "سارة", points: 340 },
  { name: "أحمد", points: 290 },
  { name: "منى", points: 210 },
  { name: "محمد", points: 175 },
];

export const SEED_HISTORY: { label: string; points: number; when: string }[] = [
  { label: "ساعدت أم علي بشنطة السوبر ماركت", points: 25, when: "امبارح" },
  { label: "سلّفت سلم لجارك في الدور التالت", points: 20, when: "من 3 أيام" },
  { label: "جبت دوا من الصيدلية لعم سيد", points: 30, when: "الأسبوع اللي فات" },
  { label: "طلبت شاحن من منى", points: -10, when: "الأسبوع اللي فات" },
  { label: "مكافأة أول أسبوع في الحي", points: 80, when: "من أسبوعين" },
];

export function seedChatMessages(): ChatMessage[] {
  return Object.entries(SEED_CHAT).map(([requestId, text]) => ({
    id: `seed-chat-${requestId}`,
    requestId,
    senderId: requestId === "r1" ? "h5" : requestId === "r2" ? "h2" : requestId === "r3" ? "h3" : requestId === "r4" ? "h4" : requestId === "r5" ? "h5" : "h7",
    text,
    createdAt: Date.now(),
  }));
}

// NOTE: demo history is display-only. It is never written into the ledger:
// a real account starts at 0 points and only real, mutual-confirmed help
// moves points.
