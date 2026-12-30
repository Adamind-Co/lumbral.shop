import React, { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStoreStatusSummary } from "@/luma_templates/shared/storeStatus";
import { PetHoursDisclosure } from "@/luma_templates/pet-market/components/PetHoursDisclosure";

const TZ = "America/Bogota";
const everyDay = Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, openTime: "09:00", closeTime: "19:00" }));
const at = (time: string) => new Date(`2026-12-22T${time}:00-05:00`); // Tuesday
const label = (hours: typeof everyDay, time: string) => getStoreStatusSummary(hours, true, TZ, at(time)).label;

describe("getStoreStatusSummary", () => {
  it("closes at the closing time", () => {
    expect(label(everyDay, "18:59")).toBe("Abierto · Cierra a las 19:00");
    expect(label(everyDay, "19:00")).toBe("Cerrado · Abre mañana a las 9:00");
  });
  it("handles a day split at lunch", () => {
    const split = [
      { dayOfWeek: 2, openTime: "08:00", closeTime: "12:00" },
      { dayOfWeek: 2, openTime: "14:00", closeTime: "18:00" },
    ];
    expect(label(split, "13:00")).toBe("Cerrado · Abre hoy a las 14:00");
    expect(label(split, "15:00")).toBe("Abierto · Cierra a las 18:00");
  });
  it("keeps a night shift open after midnight", () => {
    const night = [{ dayOfWeek: 1, openTime: "18:00", closeTime: "02:00" }];
    expect(label(night, "01:00")).toBe("Abierto · Cierra a las 2:00");
    expect(label(night, "02:00")).toBe("Cerrado · Abre el lunes a las 18:00");
  });
});

describe("cached page", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("corrects HTML built before closing time when it is opened at 21:00, and follows the clock", async () => {
    vi.setSystemTime(at("18:50"));
    const page = (
      <PetHoursDisclosure
        tenant={{ businessHours: everyDay, isStoreOpen: true, timezone: TZ }}
        initialStatus={getStoreStatusSummary(everyDay, true, TZ)}
        groupedHours={[]}
      />
    );
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(page);
    expect(container.textContent).toBe("Abierto · Cierra a las 19:00");

    vi.setSystemTime(at("21:00"));
    const onRecoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, page, { onRecoverableError });
    });
    expect(container.textContent).toBe("Cerrado · Abre mañana a las 9:00");
    expect(onRecoverableError).not.toHaveBeenCalled();

    vi.setSystemTime(new Date("2026-12-23T09:00:00-05:00"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(16_000);
    });
    expect(container.textContent).toBe("Abierto · Cierra a las 19:00");
    await act(async () => root.unmount());
  });
});
