// End-to-end UI test: the real backend drives the real screens.
// Signs up via phone + demo OTP, creates a request, and sees it in the
// nearby list with a real 50-point welcome balance — no mock data involved.
import { describe, expect, it } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { RadarApp } from "@/components/radar/RadarApp";

describe("Enjazni real app flow", () => {
  it("signs up, creates a request, and sees real points", async () => {
    localStorage.setItem("enjazni-onboarded", "1");
    render(<RadarApp />);

    // Auth gate: phone step
    expect(await screen.findByText("سجّل دخولك", {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("مثال: 01012345678"), {
      target: { value: "01012345678" },
    });
    fireEvent.click(screen.getByText("ابعت الكود"));

    // Demo mode shows the code in-app
    const codeBox = await screen.findByText(/الكود التجريبي/, {}, { timeout: 5000 });
    const demoCode = codeBox.textContent?.match(/\d{6}/)?.[0];
    expect(demoCode).toMatch(/^\d{6}$/);
    fireEvent.change(screen.getByPlaceholderText("6 أرقام"), { target: { value: demoCode! } });
    fireEvent.click(screen.getByText("تأكيد الدخول"));

    // New user: profile step
    expect(await screen.findByText("عرّفنا بنفسك", {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("اسمك"), { target: { value: "عبدالله" } });
    fireEvent.click(screen.getByText("يلا نبدأ"));

    // Radar screen with the real user
    expect(await screen.findByText("اطلب مساعدة", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/مساء الخير يا عبدالله/)).toBeInTheDocument();

    // Create a request
    fireEvent.click(screen.getByText("اطلب مساعدة"));
    fireEvent.click(screen.getByText("شاحن"));
    fireEvent.change(screen.getByPlaceholderText(/محتاج شاحن آيفون/), {
      target: { value: "محتاج شاحن آيفون لمدة نص ساعة" },
    });
    fireEvent.click(screen.getByText("انشر الطلب"));

    // Requests tab: my request is in the nearby (under 300m) section
    fireEvent.click(screen.getByText("الطلبات"));
    await waitFor(() => {
      expect(screen.getByText("قريب منك (أقل من 300 متر)")).toBeInTheDocument();
    });
    expect(screen.getByText("شاحن")).toBeInTheDocument();

    // Points tab: real 50-point welcome bonus, bronze level
    fireEvent.click(screen.getByText("نقاطي"));
    expect(await screen.findByRole("heading", { name: "نقاطي" }, { timeout: 5000 })).toBeInTheDocument();
    expect(
      screen.getByText((_content, el) => el?.tagName === "P" && (el.textContent ?? "").trim().startsWith("50")),
    ).toBeInTheDocument();
    expect(screen.getByText(/برونزي/)).toBeInTheDocument();
  });
});
