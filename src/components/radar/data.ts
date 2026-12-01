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

export type Helper = { id: string; name: string; city: City; distanceKm: number; rating: number; angle: number };
export const HELPERS: Helper[] = [
  { id: "h1", name: "أحمد", city: "القاهرة", distanceKm: 3, rating: 4.9, angle: 40 },
  { id: "h2", name: "سارة", city: "الجيزة", distanceKm: 12, rating: 5.0, angle: 160 },
  { id: "h3", name: "محمد", city: "الإسكندرية", distanceKm: 220, rating: 4.8, angle: 250 },
  { id: "h4", name: "منى", city: "المنصورة", distanceKm: 130, rating: 4.9, angle: 320 },
  { id: "h5", name: "كريم", city: "طنطا", distanceKm: 95, rating: 4.7, angle: 80 },
  { id: "h6", name: "هبة", city: "أسيوط", distanceKm: 380, rating: 4.9, angle: 200 },
  { id: "h7", name: "عمر", city: "الأقصر", distanceKm: 650, rating: 4.8, angle: 290 },
  { id: "h8", name: "نور", city: "أسوان", distanceKm: 880, rating: 5.0, angle: 120 },
];

export type Status = "open" | "onway" | "delivered";
export type ChatMsg = { from: "me" | "them"; text: string };
export type Req = {
  id: string;
  category: CategoryId;
  title: string;
  desc: string;
  city: City;
  distanceKm: number;
  minutesAgo: number;
  points: number;
  reward: "points" | "cash";
  urgent: boolean;
  person: string;
  rating: number;
  street: string;
  status: Status;
  mine?: boolean;
  chat: ChatMsg[];
};

export const INITIAL_REQUESTS: Req[] = [
  { id: "r1", category: "charger", title: "محتاج شاحن تايب سي ضروري", desc: "موبايلي هيفصل ومستني مكالمة مهمة، هرجعهولك في خلال ساعة.", city: "القاهرة", distanceKm: 4, minutesAgo: 3, points: 15, reward: "points", urgent: true, person: "كريم", rating: 4.7, street: "شارع عباس العقاد، مدينة نصر", status: "open", chat: [{ from: "them", text: "السلام عليكم، حد معاه شاحن تايب سي؟" }] },
  { id: "r2", category: "pharmacy", title: "دواء ضغط من صيدلية العزبي", desc: "والدتي محتاجة الدوا ومش قادرة أنزل، هحوّلك التمن فوراً.", city: "الجيزة", distanceKm: 12, minutesAgo: 8, points: 30, reward: "points", urgent: true, person: "الحاجة فاطمة", rating: 5.0, street: "شارع التحرير، الدقي", status: "open", chat: [{ from: "them", text: "ربنا يخليك يا ابني لو تقدر تجيبه" }] },
  { id: "r3", category: "tools", title: "عايز شنيور ساعة زمن", desc: "هعلّق رف في المطبخ ومحتاج شنيور وبنطة 8 مللي.", city: "الإسكندرية", distanceKm: 220, minutesAgo: 15, points: 20, reward: "points", urgent: false, person: "يوسف", rating: 4.8, street: "شارع فوزي معاذ، سموحة", status: "open", chat: [{ from: "them", text: "هرجعه نضيف إن شاء الله 😄" }] },
  { id: "r4", category: "market", title: "كرتونة لبن وعيش من السوبر ماركت", desc: "عندي ضيوف ومش هلحق أنزل، السوبر ماركت جنبك على الناصية.", city: "المنصورة", distanceKm: 130, minutesAgo: 22, points: 25, reward: "cash", urgent: false, person: "نهى", rating: 4.9, street: "حي الجامعة", status: "open", chat: [{ from: "them", text: "هديك 20 جنيه شكر 🙏" }] },
  { id: "r5", category: "ride", title: "توصيلة لحد محطة القطر", desc: "متأخر على الشغل، المحطة قريبة بس الشنطة تقيلة.", city: "طنطا", distanceKm: 95, minutesAgo: 35, points: 20, reward: "points", urgent: false, person: "مصطفى", rating: 4.6, street: "شارع البحر", status: "open", chat: [{ from: "them", text: "لو حد معاه عربية ورايح ناحية المحطة" }] },
  { id: "r6", category: "quick", title: "عايز حد يساعدني أشيل كنبة", desc: "بنقل عفش ومحتاج إيد تانية عشر دقايق بس.", city: "الأقصر", distanceKm: 650, minutesAgo: 45, points: 25, reward: "points", urgent: false, person: "أحمد", rating: 4.8, street: "شارع التلفزيون", status: "open", chat: [{ from: "them", text: "أي حد قريب يقدر يساعد؟" }] },
];

export type HistoryItem = { id: string; label: string; points: number; when: string };
export const INITIAL_HISTORY: HistoryItem[] = [
  { id: "x1", label: "ساعدت أم علي بشنطة السوبر ماركت", points: 25, when: "امبارح" },
  { id: "x2", label: "سلّفت سلم لجارك في الدور التالت", points: 20, when: "من 3 أيام" },
  { id: "x3", label: "جبت دوا من الصيدلية لعم سيد", points: 30, when: "الأسبوع اللي فات" },
  { id: "x4", label: "طلبت شاحن من منى", points: -10, when: "الأسبوع اللي فات" },
  { id: "x5", label: "مكافأة أول أسبوع في الحي", points: 80, when: "من أسبوعين" },
];

export const LEADERBOARD = [
  { name: "سارة", points: 340 },
  { name: "أحمد", points: 290 },
  { name: "منى", points: 210 },
  { name: "محمد", points: 175 },
];
