// Smoke tests for the real backend service layer (memory adapter + fake clock).
import { describe, expect, it, beforeEach } from "vitest";
import { createTestService } from "./index";
import type { EnjazniService } from "./service";
import { DOKKI, offsetBy } from "./geo";
import { WELCOME_BONUS } from "./service";

const PHONE_A = "01000000001";
const PHONE_B = "01000000002";
const PHONE_C = "01000000003";

async function signup(svc: EnjazniService, phone: string, name: string) {
  const { demoCode } = await svc.requestOtp(phone);
  expect(demoCode).toMatch(/^\d{6}$/);
  const res = await svc.verifyOtp(phone, demoCode!);
  expect(res.needsProfile).toBe(true);
  return svc.completeSignup(phone, name, "الجيزة", DOKKI);
}

async function signinAs(svc: EnjazniService, phone: string) {
  const { demoCode } = await svc.requestOtp(phone);
  const res = await svc.verifyOtp(phone, demoCode!);
  expect(res.user).toBeDefined();
  return res.user!;
}

describe("Enjazni backend", () => {
  let now = Date.now();
  let svc: EnjazniService;

  beforeEach(async () => {
    now = Date.now();
    svc = createTestService(() => now);
    await svc.init();
  });

  it("signs up with phone + OTP and grants a welcome bonus", async () => {
    const user = await signup(svc, PHONE_A, "أحمد");
    expect(user.phone).toBe("+201000000001");
    expect(svc.getCurrentUser()?.id).toBe(user.id);
    expect(svc.getBalance(user.id)).toBe(WELCOME_BONUS);
  });

  it("rejects a wrong OTP code, an expired code, and a too-early resend", async () => {
    await svc.requestOtp(PHONE_A);
    await expect(svc.requestOtp(PHONE_A)).rejects.toThrow("resend-wait");
    await expect(svc.verifyOtp(PHONE_A, "000000")).rejects.toThrow("wrong-code");
    now += 6 * 60 * 1000; // past the 5-minute validity
    const { demoCode } = await svc.requestOtp(PHONE_A);
    now += 6 * 60 * 1000;
    await expect(svc.verifyOtp(PHONE_A, demoCode!)).rejects.toThrow("code-expired");
  });

  it("creates a request that expires after 30 minutes and extends only once", async () => {
    const a = await signup(svc, PHONE_A, "أحمد");
    const req = await svc.createRequest({
      category: "charger",
      title: "شاحن",
      desc: "محتاج شاحن ضروري",
      city: "الجيزة",
      lat: DOKKI.lat,
      lng: DOKKI.lng,
      reward: "points",
      urgent: false,
    });
    expect(req.status).toBe("open");
    expect(req.expiresAt - req.createdAt).toBe(30 * 60 * 1000);
    const extended = await svc.extendRequest(req.id);
    expect(extended.extended).toBe(true);
    await expect(svc.extendRequest(req.id)).rejects.toThrow("already-extended");
    now += 31 * 60 * 1000;
    await signup(svc, PHONE_B, "سارة");
    await expect(svc.acceptRequest(req.id, DOKKI)).rejects.toThrow("expired");
    expect(svc.getRequest(req.id)?.status).toBe("expired");
    expect(a.id).toBeTruthy();
  });

  it("shows a 100m request as nearby and acceptable, an 800m one as far and not acceptable", async () => {
    await signup(svc, PHONE_A, "أحمد");
    const nearLoc = offsetBy(DOKKI, 80, 60); // ~100m
    const farLoc = offsetBy(DOKKI, 600, 530); // ~800m
    const near = await svc.createRequest({
      category: "charger", title: "قريب", desc: "طلب قريب مني", city: "الجيزة",
      lat: nearLoc.lat, lng: nearLoc.lng, reward: "points", urgent: false,
    });
    const far = await svc.createRequest({
      category: "tools", title: "بعيد", desc: "طلب بعيد عني", city: "الجيزة",
      lat: farLoc.lat, lng: farLoc.lng, reward: "points", urgent: false,
    });
    await signup(svc, PHONE_B, "سارة");
    const nearby = svc.getNearbyRequests(DOKKI);
    expect(nearby.map((v) => v.req.id)).toContain(near.id);
    expect(nearby.map((v) => v.req.id)).not.toContain(far.id);
    const farther = svc.getFarRequests(DOKKI);
    expect(farther.map((v) => v.req.id)).toContain(far.id);
    expect(farther.map((v) => v.req.id)).not.toContain(near.id);
    await expect(svc.acceptRequest(far.id, DOKKI)).rejects.toThrow("too-far");
    const accepted = await svc.acceptRequest(near.id, DOKKI);
    expect(accepted.status).toBe("onway");
    expect(accepted.helperId).toBe(svc.getCurrentUser()!.id);
  });

  it("enforces first-accept-wins", async () => {
    await signup(svc, PHONE_A, "أحمد");
    const req = await svc.createRequest({
      category: "quick", title: "ساعدني", desc: "محتاج مساعدة سريعة", city: "الجيزة",
      lat: DOKKI.lat, lng: DOKKI.lng, reward: "points", urgent: false,
    });
    await signup(svc, PHONE_B, "سارة");
    await svc.acceptRequest(req.id, DOKKI);
    await expect(svc.acceptRequest(req.id, DOKKI)).rejects.toThrow("already-accepted");
    await signup(svc, PHONE_C, "محمد");
    await expect(svc.acceptRequest(req.id, DOKKI)).rejects.toThrow("already-accepted");
  });

  it("moves points only on mutual confirm, through an append-only ledger", async () => {
    const a = await signup(svc, PHONE_A, "أحمد");
    const req = await svc.createRequest({
      category: "pharmacy", title: "دوا", desc: "دواء من الصيدلية", city: "الجيزة",
      lat: DOKKI.lat, lng: DOKKI.lng, reward: "points", urgent: true,
    });
    const b = await signup(svc, PHONE_B, "سارة");
    expect(svc.getBalance(a.id)).toBe(WELCOME_BONUS);
    expect(svc.getBalance(b.id)).toBe(WELCOME_BONUS);
    await svc.acceptRequest(req.id, DOKKI);
    await svc.markDelivered(req.id);
    // Helper confirmed, requester has not: nothing moves yet.
    expect(svc.getBalance(a.id)).toBe(WELCOME_BONUS);
    expect(svc.getBalance(b.id)).toBe(WELCOME_BONUS);
    await signinAs(svc, PHONE_A);
    const entry = await svc.confirmReceipt(req.id);
    expect(entry.amount).toBe(req.points);
    expect(svc.getRequest(req.id)?.status).toBe("completed");
    expect(svc.getBalance(a.id)).toBe(WELCOME_BONUS - req.points);
    expect(svc.getBalance(b.id)).toBe(WELCOME_BONUS + req.points);
    // Ledger entries are frozen and balances are derived by summing.
    const ledger = svc.getLedger(b.id);
    expect(ledger.length).toBeGreaterThan(0);
    for (const e of ledger) expect(Object.isFrozen(e)).toBe(true);
    // Confirming twice is impossible.
    await expect(svc.confirmReceipt(req.id)).rejects.toThrow("not-awaiting-confirm");
  });

  it("awards +5 points for a 5-star rating", async () => {
    const a = await signup(svc, PHONE_A, "أحمد");
    const req = await svc.createRequest({
      category: "market", title: "لبن", desc: "كرتونة لبن", city: "الجيزة",
      lat: DOKKI.lat, lng: DOKKI.lng, reward: "points", urgent: false,
    });
    const b = await signup(svc, PHONE_B, "سارة");
    await svc.acceptRequest(req.id, DOKKI);
    await svc.markDelivered(req.id);
    await signinAs(svc, PHONE_A);
    await svc.confirmReceipt(req.id);
    await svc.rateRequest(req.id, 5);
    expect(svc.getBalance(b.id)).toBe(WELCOME_BONUS + req.points + 5);
    await expect(svc.rateRequest(req.id, 5)).rejects.toThrow("already-rated");
    expect(a.id).toBeTruthy();
  });

  it("keeps demo seed data flagged and separate from real data", async () => {
    const me = await signup(svc, PHONE_A, "أحمد");
    const all = svc.getFarRequests(DOKKI);
    const seed = all.filter((v) => v.req.demo);
    expect(seed.length).toBeGreaterThan(0);
    const mine = await svc.createRequest({
      category: "charger", title: "طلبي", desc: "طلب حقيقي", city: "الجيزة",
      lat: DOKKI.lat, lng: DOKKI.lng, reward: "points", urgent: false,
    });
    expect(mine.demo).toBeFalsy();
    await svc.saveSettings({ hideDemo: true });
    const afterHide = [...svc.getNearbyRequests(DOKKI), ...svc.getFarRequests(DOKKI)];
    expect(afterHide.some((v) => v.req.demo)).toBe(false);
    expect(afterHide.map((v) => v.req.id)).toContain(mine.id);
    expect(me.id).toBeTruthy();
  });

  it("hides blocked users' requests", async () => {
    await signup(svc, PHONE_A, "أحمد");
    const req = await svc.createRequest({
      category: "quick", title: "ساعدني", desc: "محتاج مساعدة", city: "الجيزة",
      lat: DOKKI.lat, lng: DOKKI.lng, reward: "points", urgent: false,
    });
    const b = await signup(svc, PHONE_B, "سارة");
    await svc.blockUser(svc.getUser(req.requesterId)!.id);
    const nearby = svc.getNearbyRequests(DOKKI);
    expect(nearby.map((v) => v.req.id)).not.toContain(req.id);
    expect(b.id).toBeTruthy();
  });

  it("supports in-task chat between requester and helper", async () => {
    await signup(svc, PHONE_A, "أحمد");
    const req = await svc.createRequest({
      category: "ride", title: "توصيلة", desc: "توصيلة للمحطة", city: "الجيزة",
      lat: DOKKI.lat, lng: DOKKI.lng, reward: "points", urgent: false,
    });
    await signup(svc, PHONE_B, "سارة");
    await svc.acceptRequest(req.id, DOKKI);
    await svc.sendMessage(req.id, "أنا في الطريق");
    await signinAs(svc, PHONE_A);
    await svc.sendMessage(req.id, "تمام مستنيك");
    const msgs = svc.getMessages(req.id);
    expect(msgs.map((m) => m.text)).toEqual(["أنا في الطريق", "تمام مستنيك"]);
  });
});
