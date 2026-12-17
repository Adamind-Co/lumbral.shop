import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { SubscriptionGraceBanner } from "@/components/dashboard/SubscriptionGraceBanner";
import { calculateSubscriptionTime } from "@/lib/subscription-utils";

describe("Grace Period & Store Alert Banner", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-22T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders danger banner when DEMO plan has expired", () => {
    render(
      <SubscriptionGraceBanner
        subscription={{
          status: "TRIAL",
          currentPeriodStart: new Date("2026-10-10T12:00:00Z"),
          currentPeriodEnd: new Date("2026-10-20T12:00:00Z"),
          plan: { key: "DEMO", label: "Demo" },
        }}
      />
    );

    expect(screen.getByText("Tu período Demo ha finalizado")).toBeInTheDocument();
  });

  it("renders amber warning banner when Plan Emprendedor is in 7-day grace period", () => {
    const end = new Date("2026-10-20T12:00:00Z"); // 2 days past due

    render(
      <SubscriptionGraceBanner
        subscription={{
          status: "ACTIVE",
          currentPeriodStart: new Date("2026-09-20T12:00:00Z"),
          currentPeriodEnd: end,
          plan: { key: "EMPRENDEDOR", label: "Plan Emprendedor" },
        }}
      />
    );

    expect(
      screen.getByText(/Periodo de gracia activo: Tu suscripción ha vencido/)
    ).toBeInTheDocument();
    expect(screen.getByText(/periodo de tolerancia de 7 días/)).toBeInTheDocument();
    expect(screen.getByText("Renovar suscripción")).toBeInTheDocument();
  });

  it("renders red danger banner when Plan Emprendedor is expired past the 7-day grace period", () => {
    const end = new Date("2026-10-07T12:00:00Z"); // 15 days past due

    render(
      <SubscriptionGraceBanner
        subscription={{
          status: "ACTIVE",
          currentPeriodStart: new Date("2026-09-07T12:00:00Z"),
          currentPeriodEnd: end,
          plan: { key: "EMPRENDEDOR", label: "Plan Emprendedor" },
        }}
      />
    );

    expect(
      screen.getByText(/Suscripción suspendida: Periodo de gracia finalizado/)
    ).toBeInTheDocument();
    expect(screen.getByText("Activar plan")).toBeInTheDocument();
  });

  it("calculates correct grace days countdown for 1 to 7 days overdue on EMPRENDEDOR", () => {
    const now = new Date("2026-10-22T12:00:00Z");

    // 1 day overdue -> 6 days remaining in grace
    const sub1 = calculateSubscriptionTime({
      planKey: "EMPRENDEDOR",
      currentPeriodEnd: new Date("2026-10-21T12:00:00Z"),
      referenceDate: now,
    });
    expect(sub1.urgencyStatus).toBe("GRACE_PERIOD");
    expect(sub1.daysRemainingInGrace).toBe(6);
    expect(sub1.isInGracePeriod).toBe(true);
    expect(sub1.isLockedOut).toBe(false);

    // 7 days overdue -> 0 days remaining in grace (last day of grace)
    const sub7 = calculateSubscriptionTime({
      planKey: "EMPRENDEDOR",
      currentPeriodEnd: new Date("2026-10-15T12:00:00Z"),
      referenceDate: now,
    });
    expect(sub7.urgencyStatus).toBe("GRACE_PERIOD");
    expect(sub7.daysRemainingInGrace).toBe(0);
    expect(sub7.isInGracePeriod).toBe(true);
    expect(sub7.isLockedOut).toBe(false);

    // 8 days overdue -> EXPIRED, locked out
    const sub8 = calculateSubscriptionTime({
      planKey: "EMPRENDEDOR",
      currentPeriodEnd: new Date("2026-10-14T12:00:00Z"),
      referenceDate: now,
    });
    expect(sub8.urgencyStatus).toBe("EXPIRED");
    expect(sub8.daysRemainingInGrace).toBe(0);
    expect(sub8.isInGracePeriod).toBe(false);
    expect(sub8.isLockedOut).toBe(true);
  });
});
