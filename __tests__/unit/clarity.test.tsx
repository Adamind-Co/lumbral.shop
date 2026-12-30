import { expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import React from "react";

const init = vi.hoisted(() => vi.fn());
const path = vi.hoisted(() => ({ current: "/" }));
vi.mock("@microsoft/clarity", () => ({ default: { init } }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

it("never starts where the address holds a secret, and starts once elsewhere", async () => {
  const { ClarityAnalytics } = await import("@/components/analytics/clarity");
  for (const secret of ["/reset-password", "/a/g/s", "/puerto/cita/abc123"]) {
    path.current = secret;
    render(<ClarityAnalytics projectId="p" />);
  }
  expect(init).not.toHaveBeenCalled();
  for (const open of ["/puerto", "/puerto/agendar", "/"]) {
    path.current = open;
    render(<ClarityAnalytics projectId="p" />);
  }
  expect(init).toHaveBeenCalledTimes(1);
  expect(init).toHaveBeenCalledWith("p");
});
