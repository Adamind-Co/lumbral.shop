import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { PHONE_COUNTRIES, flagUrl, fullPhone, isCompletePhone, readPhoneInput, splitPhone } from "@/lib/phone/countries";

describe("phone countries", () => {
  it("has a flag file for every country", () => {
    for (const c of PHONE_COUNTRIES) expect(existsSync(`public${flagUrl(c.code)}`), c.code).toBe(true);
  });

  it("builds WhatsApp digits from country and local number", () => {
    expect(fullPhone("CO", "300 123 4567")).toBe("573001234567");
    expect(fullPhone("BR", "11 91234 5678")).toBe("5511912345678");
    expect(fullPhone("MX", "55 1234 5678")).toBe("525512345678");
    expect(fullPhone("US", "3055550123")).toBe("13055550123");
  });

  it("switches country when an international number is pasted or autofilled", () => {
    expect(readPhoneInput("+52 55 1234 5678", "CO")).toEqual({ country: "MX", national: "5512345678" });
    expect(readPhoneInput("0055 11 91234 5678", "CO")).toEqual({ country: "BR", national: "11912345678" });
    expect(readPhoneInput("573001234567", "CO")).toEqual({ country: "CO", national: "3001234567" });
  });

  it("never strips digits from a valid local number", () => {
    // Brazilian area code 55 looks like the country code
    expect(readPhoneInput("55912345678", "BR")).toEqual({ country: "BR", national: "55912345678" });
    expect(readPhoneInput("5712345678", "CO").national).toBe("5712345678");
  });

  it("validates length by country and splits stored numbers", () => {
    expect(isCompletePhone("CO", "300123456")).toBe(false);
    expect(isCompletePhone("BR", "1132345678")).toBe(true);
    expect(splitPhone("573001234567")).toEqual({ country: "CO", national: "3001234567" });
    expect(splitPhone("51912345678")).toEqual({ country: "PE", national: "912345678" });
    expect(splitPhone("4915112345678")).toBeNull();
  });
});
