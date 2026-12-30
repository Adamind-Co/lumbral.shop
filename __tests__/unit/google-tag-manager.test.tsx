import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import React from "react";
import { gtmZone } from "@/lib/analytics/gtm-paths";
import { getEnv } from "@/lib/config/env";

const path = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

const gtmScripts = () => [...document.querySelectorAll<HTMLScriptElement>('script[src*="googletagmanager.com"]')];
const loadedIds = () => gtmScripts().map((script) => new URL(script.src).searchParams.get("id"));
const HOME_IDS = ["GTM-MAIN", "GTM-GA"];
const STORE_IDS = ["GTM-MAIN"];
const dataLayer = () => (window as unknown as { dataLayer?: Record<string, unknown>[] }).dataLayer;

/** A fresh import stands for a full page load. */
async function openPage(pathname: string, referrer = "") {
  vi.resetModules();
  Object.defineProperty(document, "referrer", { configurable: true, value: referrer });
  const { GoogleTagManager } = await import("@/components/analytics/google-tag-manager");
  const visit = (next: string) => {
    path.current = next;
    render(<GoogleTagManager homeIds={HOME_IDS} storeIds={STORE_IDS} />);
  };
  visit(pathname);
  return visit;
}

function click(href: string): MouseEvent {
  const link = document.createElement("a");
  link.href = href;
  document.body.appendChild(link);
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
  link.dispatchEvent(event);
  return event;
}

describe("Google Tag Manager", () => {
  const added: [string, EventListenerOrEventListenerObject][] = [];

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {}); // jsdom: "navigation not implemented"
    const add = window.addEventListener.bind(window);
    vi.spyOn(window, "addEventListener").mockImplementation((type: string, fn: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
      if (options === true) added.push([type, fn]);
      add(type, fn, options);
    });
  });

  afterEach(() => {
    added.splice(0).forEach(([type, fn]) => window.removeEventListener(type, fn, true));
    gtmScripts().forEach((script) => script.remove());
    delete (window as unknown as { dataLayer?: unknown }).dataLayer;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it.each(["/puerto", "/puerto/", "/puerto/a/torta", "/puerto/articulo/torta", "/puerto/agendar"])("treats %s as a store page", (p) => {
    expect(gtmZone(p)).toBe("store");
  });

  it.each([
    "/dashboard", "/dashboard/agenda", "/catalogo", "/overview", "/configuraciones/plan", "/a/g/s", "/login", "/onboarding",
    "/reset-password", "/mail/confirmed", "/preview/puerto", "/privacy", "/puerto/cita/abc123", "/puerto/datos-personales", "/puerto/nueva",
  ])("leaves out %s", (p) => {
    expect(gtmZone(p)).toBeNull();
  });

  it("starts once on a store, with only the start event and without the Analytics container", async () => {
    const visit = await openPage("/puerto");
    visit("/puerto/agendar");
    expect(loadedIds()).toEqual(STORE_IDS);
    expect(dataLayer()).toEqual([{ "gtm.start": expect.any(Number), event: "gtm.js" }]);
  });

  it("loads both containers on the home page with a single start event", async () => {
    await openPage("/");
    expect(loadedIds()).toEqual(HOME_IDS);
    expect(dataLayer()).toHaveLength(1);
  });

  it("does not start on an appointment link, nor after navigating away from it", async () => {
    const visit = await openPage("/puerto/cita/abc123");
    visit("/puerto/agendar");
    expect(gtmScripts()).toHaveLength(0);
    expect(dataLayer()).toBeUndefined();
  });

  it("does not start when the referrer holds an appointment link", async () => {
    await openPage("/puerto/agendar", `${window.location.origin}/puerto/cita/abc123`);
    expect(gtmScripts()).toHaveLength(0);
  });

  it("does a full load for links that leave the zone only", async () => {
    await openPage("/puerto");
    expect(click("/puerto/cita/abc123").defaultPrevented).toBe(true);
    expect(click("/").defaultPrevented).toBe(true);
    expect(click("/puerto/agendar").defaultPrevented).toBe(false);
  });

  it("hides private history entries from GTM", async () => {
    await openPage("/puerto/agendar");
    const gtmListener = vi.fn();
    window.addEventListener("popstate", gtmListener);
    window.history.replaceState(null, "", "/puerto/cita/abc123");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(gtmListener).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "/puerto");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(gtmListener).toHaveBeenCalledTimes(1);
    window.removeEventListener("popstate", gtmListener);
  });

  it("measures stores by default and can be turned off for them", () => {
    vi.stubEnv("NEXT_PUBLIC_GTM_ANALYTICS_ON_STORES", "");
    expect(getEnv().analytics.gtmHomeIds).toContain("GTM-5S4CNSDL");
    expect(getEnv().analytics.gtmStoreIds).toContain("GTM-5S4CNSDL");
    vi.stubEnv("NEXT_PUBLIC_GTM_ANALYTICS_ON_STORES", "false");
    expect(getEnv().analytics.gtmStoreIds).toEqual(["GTM-TQCGTCN7"]);
  });

  it("is on by default only in production", () => {
    vi.stubEnv("NEXT_PUBLIC_GTM_ENABLED", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(getEnv().analytics.gtmEnabled).toBe(false);
    vi.stubEnv("NODE_ENV", "production");
    expect(getEnv().analytics.gtmEnabled).toBe(true);
  });
});
