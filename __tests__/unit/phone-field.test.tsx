import { beforeAll, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React, { useState } from "react";
import { Drawer } from "@/components/scheduling/Drawer";
import { PhoneField } from "@/components/scheduling/PhoneField";

beforeAll(() => {
  // Not implemented by jsdom, used by the list
  Element.prototype.scrollIntoView ??= () => {};
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

function Form({ onClose }: { onClose: () => void }) {
  const [phone, setPhone] = useState({ country: "CO", national: "" });
  return (
    <Drawer title="Nuevo cliente" onClose={onClose}>
      <PhoneField label="Celular" value={phone} onChange={setPhone} />
    </Drawer>
  );
}

it("closes only the country list with the first Escape, then the drawer", async () => {
  const onClose = vi.fn();
  render(<Form onClose={onClose} />);
  fireEvent.keyDown(screen.getByRole("combobox", { name: "País: Colombia" }), { key: "Enter" });
  const option = await screen.findByRole("option", { name: "Brasil" });
  fireEvent.keyDown(option, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("option", { name: "Brasil" })).toBeNull());
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
});
