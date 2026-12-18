import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import packageJson from "@/package.json";
import { Sidebar } from "@/components/layout/Sidebar";
import { DashboardCreditsFooter } from "@/components/layout/DashboardCreditsFooter";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/inicio",
  useRouter: () => ({
    prefetch: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/app/actions/settings", () => ({
  logoutAction: vi.fn(),
}));

describe("Dashboard shell updates", () => {
  describe("Sidebar", () => {
    it("renders only the business identity without the Lumbral brand name", () => {
      render(
        <Sidebar
          restaurantName="Café Central"
          restaurantSlug="cafe-central"
          logoUrl={null}
        />
      );

      expect(screen.getByText("Café Central")).toBeInTheDocument();
      expect(screen.getByText("/cafe-central")).toBeInTheDocument();
      expect(screen.getByText("CC")).toBeInTheDocument();
      expect(screen.queryByText(/lumbral/i)).not.toBeInTheDocument();
    });

    it("renders the business logo image when logoUrl is provided", () => {
      render(
        <Sidebar
          restaurantName="Panadería Sol"
          restaurantSlug="panaderia-sol"
          logoUrl="https://cdn.example.com/logo.png"
        />
      );

      const logo = screen.getByRole("img", { name: "Panadería Sol" });
      expect(logo).toHaveAttribute("src", "https://cdn.example.com/logo.png");
      expect(screen.queryByText(/lumbral/i)).not.toBeInTheDocument();
    });

    it("keeps the business identity link when collapsed and never renders Lumbral", () => {
      render(
        <Sidebar
          restaurantName="Mora Studio"
          restaurantSlug="mora-studio"
          logoUrl={null}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: "Contraer menú lateral" }));

      const storeLink = screen.getByRole("link", { name: "Mora Studio" });
      expect(storeLink).toHaveAttribute("href", "/dashboard/tienda/configuraciones/general");
      expect(screen.getByText("MS")).toBeInTheDocument();
      expect(screen.queryByText(/lumbral/i)).not.toBeInTheDocument();
    });
  });

  describe("DashboardCreditsFooter", () => {
    it("renders the Lumbra version from package.json and the Adamind Labs credit link", () => {
      render(<DashboardCreditsFooter />);

      expect(screen.getByText(`Lumbra v${packageJson.version}`)).toBeInTheDocument();
      expect(screen.getByText(/Made by/i)).toBeInTheDocument();

      const link = screen.getByRole("link", { name: "Adamind Labs" });
      expect(link).toHaveAttribute("href", "https://adamind.cloud");
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });
  });
});
