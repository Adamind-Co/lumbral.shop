import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";

const greet = vi.fn();
vi.mock("@/app/actions/public-booking", () => ({ greetPublicCustomerAction: (...args: unknown[]) => greet(...args) }));

import { BookingIdentityStep } from "@/components/scheduling/public/BookingIdentityStep";

const onContinue = vi.fn();

async function enterPhone(data: unknown, subjectLabel: string | null = "Mascota") {
  greet.mockResolvedValue({ success: true, data });
  render(<BookingIdentityStep slug="puerto" storeName="Puerto Peludos" subjectLabel={subjectLabel} onContinue={onContinue} />);
  fireEvent.change(screen.getByLabelText("Número de WhatsApp"), { target: { value: "3001234567" } });
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Cambiar número" })).toBeTruthy());
}
const next = () => fireEvent.submit(screen.getByRole("button", { name: "Continuar" }).closest("form")!);

describe("booking identity step", () => {
  beforeEach(() => {
    greet.mockReset();
    onContinue.mockReset();
  });

  it("sends the number with the chosen country code", async () => {
    greet.mockResolvedValue({ success: true, data: { status: "NEW" } });
    render(<BookingIdentityStep slug="puerto" storeName="Puerto Peludos" subjectLabel={null} onContinue={onContinue} />);
    fireEvent.change(screen.getByLabelText("País"), { target: { value: "BR" } });
    fireEvent.change(screen.getByLabelText("Número de WhatsApp"), { target: { value: "11912345678" } });
    next();
    await waitFor(() => expect(greet).toHaveBeenCalledWith("puerto", "5511912345678"));
  });

  it("rejects an incomplete number without asking the server", () => {
    render(<BookingIdentityStep slug="puerto" storeName="Puerto Peludos" subjectLabel={null} onContinue={onContinue} />);
    fireEvent.change(screen.getByLabelText("Número de WhatsApp"), { target: { value: "300123" } });
    next();
    expect(screen.getByRole("alert").textContent).toContain("10 dígitos");
    expect(greet).not.toHaveBeenCalled();
  });

  it("greets a returning customer and lets them pick a pet or add another", async () => {
    await enterPhone({ status: "KNOWN", firstName: "Ana", subjects: ["Luna", "Max"], followUp: true, whatsapp: true });
    expect(screen.getByText("¡Hola de nuevo, Ana!")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Max" }));
    next();
    expect(onContinue).toHaveBeenLastCalledWith(expect.objectContaining({ phone: "573001234567", name: null, subjectName: "Max" }));
    fireEvent.click(screen.getByRole("button", { name: "Otra mascota" }));
    fireEvent.change(screen.getByLabelText("Nombre de tu mascota"), { target: { value: "Rocky" } });
    next();
    expect(onContinue).toHaveBeenLastCalledWith(expect.objectContaining({ subjectName: "Rocky" }));
  });

  it("asks a new customer for both authorizations separately, unchecked", async () => {
    await enterPhone({ status: "NEW" });
    const [data, followUp] = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect([data.checked, followUp.checked]).toEqual([false, false]);
    expect([data.required, followUp.required]).toEqual([true, false]);
    expect(data.closest("label")!.textContent).toContain("Autorizo el tratamiento de mis datos");
    expect(screen.getByRole("link", { name: "ver política" }).getAttribute("href")).toBe("/puerto/datos-personales");
    expect(followUp.closest("label")!.textContent).toContain("sobre mi cita y la próxima");
  });
});
