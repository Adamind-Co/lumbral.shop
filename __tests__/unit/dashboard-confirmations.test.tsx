import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { Modal } from "@/components/ui/Modal";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { ManageCategoriesModal } from "@/components/dashboard/menu/ManageCategoriesModal";

describe("Modal", () => {
  it("closes only the top modal with Escape", () => {
    const closeOuter = vi.fn();
    const closeInner = vi.fn();
    render(
      <>
        <Modal isOpen onClose={closeOuter} title="Categorías">contenido</Modal>
        <ConfirmationModal isOpen onClose={closeInner} onConfirm={vi.fn()} title="¿Eliminar?" message="..." />
      </>
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(closeInner).toHaveBeenCalledTimes(1);
    expect(closeOuter).not.toHaveBeenCalled();
  });

  it("has an accessible name and keeps focus while the parent re-renders", () => {
    const ui = (n: number) => (
      <Modal isOpen onClose={() => {}} title="Categorías">
        <input aria-label="Nombre" defaultValue={n} />
      </Modal>
    );
    const { rerender } = render(ui(1));
    expect(screen.getByRole("dialog", { name: "Categorías" })).toHaveFocus();
    screen.getByLabelText("Nombre").focus();
    rerender(ui(2));
    expect(screen.getByLabelText("Nombre")).toHaveFocus();
  });
});

describe("ManageCategoriesModal", () => {
  it("asks before deleting a category", async () => {
    const onDelete = vi.fn(async () => ({ success: true }));
    const props = { isOpen: true, onClose: vi.fn(), onAddCategory: vi.fn(), onUpdateCategory: vi.fn(), onDeleteCategory: onDelete };
    render(<ManageCategoriesModal {...props} categories={[{ id: "k1", name: "Higiene", parentId: null }]} />);

    fireEvent.click(screen.getByRole("button", { name: "Eliminar Higiene" }));
    const dialog = screen.getByRole("dialog", { name: "¿Eliminar esta categoría?" });
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Eliminar Higiene" }));
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    expect(onDelete).toHaveBeenCalledWith("k1");
  });
});
