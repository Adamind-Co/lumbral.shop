export type StorefrontOrderType = "TAKEOUT" | "DELIVERY";

export interface StorefrontCartModifierOption {
  id: string;
  name: string;
  priceExtra: number;
  isAvailable: boolean;
}

export interface StorefrontCartModifierGroup {
  id: string;
  name: string;
  isRequired: boolean;
  minSelections: number;
  maxSelections: number;
  options: StorefrontCartModifierOption[];
}

export interface StorefrontCartItem {
  id: string;
  menuItem: {
    id: string;
    name: string;
    description: string | null;
    price: number;
    imageUrl: string | null;
    modifierGroups?: StorefrontCartModifierGroup[];
  };
  quantity: number;
  selections: Record<string, string[]>;
  subtotal: number;
  /** Service items: customer's preferred date/time. A suggestion only; the store confirms in chat. */
  suggestedSlot?: string | null;
}
