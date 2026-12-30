"use client";

import React, { useEffect, useState, useMemo, useTransition } from "react";
import Link from "next/link";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Crop,
  FolderOpen,
  Loader2,
  Plus,
  Star,
  Trash2,
  Upload,
  Tag,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Sparkles,
  BookOpen,
} from "lucide-react";
import { toast } from "sonner";
import {
  addItemAction,
  toggleAvailabilityAction,
  updateItemAction,
} from "@/app/actions/menu";
import { uploadImageAction } from "@/app/actions/storage";
import { compressImageForUpload } from "@/lib/client-image";
import { applyDiscountDraft } from "@/lib/pricing/discount-engine";
import { buildProductSlug } from "@/lib/slug";
import {
  MAX_PRODUCT_IMAGES,
  type ProductDetailsConfig,
  type ProductDiscountConfig,
  type ProductDiscountMode,
  type ProductRecommendationBlock,
  type ProductRecommendationType,
} from "@/lib/types/product";
import type { SerializedModifierGroup } from "@/lib/catalog/catalog-data";
import { ProductImageCropperModal } from "./ProductImageCropperModal";
import type { ProductImageFrame } from "@/lib/catalog/crop-geometry";
import { MediaPickerModal } from "../media/MediaPickerModal";
import styles from "./ProductEditorPage.module.css";

type DraftGalleryImage =
  | { kind: "remote"; url: string }
  | { kind: "local"; previewUrl: string; file: File };

interface CategoryOption {
  id: string;
  name: string;
  parentId: string | null;
}

export interface InitialProductEditorData {
  id: string;
  categoryId: string;
  slug?: string | null;
  name: string;
  description: string;
  price: number;
  compareAtPrice?: number | null;
  imageUrl: string;
  images: string[];
  discount?: ProductDiscountConfig | null;
  details?: ProductDetailsConfig | null;
  isAvailable: boolean;
  modifierGroups: SerializedModifierGroup[];
}

interface ProductEditorPageProps {
  categories: CategoryOption[];
  reusableGroups: SerializedModifierGroup[];
  initialItem?: InitialProductEditorData;
  /** Card ratio of the tenant's storefront template; product photos are cropped to it */
  imageFrame?: ProductImageFrame;
}

const VARIANT_PRESETS: Array<{
  id: string;
  label: string;
  groupName: string;
  isRequired: boolean;
  singleChoice: boolean;
  options: string[];
}> = [
  {
    id: "sizes-shoes",
    label: "+ Tallas (36–42)",
    groupName: "Talla",
    isRequired: true,
    singleChoice: true,
    options: ["36", "37", "38", "39", "40", "41", "42"],
  },
  {
    id: "sizes-clothing",
    label: "+ Tallas (S–XL)",
    groupName: "Talla",
    isRequired: true,
    singleChoice: true,
    options: ["S", "M", "L", "XL"],
  },
  {
    id: "colors",
    label: "+ Colores",
    groupName: "Color",
    isRequired: true,
    singleChoice: true,
    options: ["Negro", "Blanco", "Beige"],
  },
  {
    id: "volume-ml",
    label: "+ Tamaño / ml",
    groupName: "Presentación",
    isRequired: true,
    singleChoice: true,
    options: ["50 ml", "100 ml"],
  },
];

const RECOMMENDATION_TYPES: Array<{ value: ProductRecommendationType; label: string }> = [
  { value: "size_guide", label: "Guía de tallas" },
  { value: "care", label: "Cuidados del producto" },
  { value: "materials", label: "Materiales / Ingredientes" },
  { value: "usage", label: "Modo de uso" },
  { value: "shipping", label: "Envío y tiempos" },
  { value: "custom", label: "Nota adicional" },
];

function formatCOP(amount: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount)));
}

function parseDigits(raw: string): number {
  const digits = raw.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

export function ProductEditorPage({
  categories,
  reusableGroups,
  initialItem,
  imageFrame,
}: ProductEditorPageProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEditing = Boolean(initialItem?.id);

  // Resolve initial root & subcategory
  const rootCategories = useMemo(
    () => categories.filter((c) => !c.parentId),
    [categories]
  );

  const initialCatObj = categories.find((c) => c.id === initialItem?.categoryId);
  const initialRootId = initialCatObj?.parentId
    ? initialCatObj.parentId
    : initialCatObj?.id ?? rootCategories[0]?.id ?? "";
  const initialSubId = initialCatObj?.parentId ? initialCatObj.id : "";

  // ── Core Fields ──────────────────────────────────────────────
  const [name, setName] = useState(initialItem?.name ?? "");
  const [description, setDescription] = useState(initialItem?.description ?? "");
  const [rootCategoryId, setRootCategoryId] = useState(initialRootId);
  const [subcategoryId, setSubcategoryId] = useState(initialSubId);
  const [isAvailable, setIsAvailable] = useState(initialItem?.isAvailable ?? true);

  const subcategoriesForRoot = useMemo(
    () => categories.filter((c) => c.parentId === rootCategoryId),
    [categories, rootCategoryId]
  );

  const effectiveCategoryId =
    subcategoryId && subcategoriesForRoot.some((s) => s.id === subcategoryId)
      ? subcategoryId
      : rootCategoryId;

  // ── Gallery & Cropper (Deferred Upload + Cloud Gallery) ───────
  const [galleryItems, setGalleryItems] = useState<DraftGalleryImage[]>(() => {
    const raw =
      initialItem?.images && initialItem.images.length > 0
        ? initialItem.images
        : initialItem?.imageUrl
        ? [initialItem.imageUrl]
        : [];
    const seen = new Set<string>();
    const unique: DraftGalleryImage[] = [];
    for (const url of raw) {
      const normalized = url.trim();
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      unique.push({ kind: "remote", url: normalized });
    }
    return unique;
  });
  const [isMediaPickerOpen, setIsMediaPickerOpen] = useState(false);
  const [cropTarget, setCropTarget] = useState<{
    index: number | null; // null = new upload, number = replacing existing gallery index
    srcUrl: string;
    fileName: string;
    revokeOnClose?: boolean;
  } | null>(null);

  const remoteGalleryUrls = useMemo(
    () =>
      galleryItems
        .filter((item): item is Extract<DraftGalleryImage, { kind: "remote" }> => item.kind === "remote")
        .map((item) => item.url),
    [galleryItems]
  );

  // Revoke any remaining local object URLs on unmount
  const galleryItemsRef = React.useRef(galleryItems);
  useEffect(() => {
    galleryItemsRef.current = galleryItems;
  }, [galleryItems]);
  useEffect(() => {
    return () => {
      for (const item of galleryItemsRef.current) {
        if (item.kind === "local") {
          URL.revokeObjectURL(item.previewUrl);
        }
      }
    };
  }, []);

  // ── Pricing & Discount ───────────────────────────────────────
  const initialRegularPrice = useMemo(() => {
    if (!initialItem) return 0;
    if (
      initialItem.compareAtPrice &&
      initialItem.compareAtPrice > initialItem.price
    ) {
      return initialItem.compareAtPrice;
    }
    return initialItem.price;
  }, [initialItem]);

  const [regularPrice, setRegularPrice] = useState<number>(initialRegularPrice);
  const [discountActive, setDiscountActive] = useState<boolean>(
    Boolean(initialItem?.discount?.isActive) ||
      Boolean(
        initialItem?.compareAtPrice &&
          initialItem.compareAtPrice > (initialItem?.price ?? 0)
      )
  );
  const [discountMode, setDiscountMode] = useState<ProductDiscountMode>(
    initialItem?.discount?.mode ?? "percentage"
  );
  const [discountValue, setDiscountValue] = useState<number>(() => {
    if (initialItem?.discount?.value) return initialItem.discount.value;
    if (
      initialItem?.compareAtPrice &&
      initialItem.compareAtPrice > initialItem.price
    ) {
      return Math.round(
        ((initialItem.compareAtPrice - initialItem.price) /
          initialItem.compareAtPrice) *
          100
      );
    }
    return 15;
  });
  const [discountLabel, setDiscountLabel] = useState<string>(
    initialItem?.discount?.label ?? ""
  );
  const [discountEndsAt, setDiscountEndsAt] = useState<string>(
    initialItem?.discount?.endsAt
      ? initialItem.discount.endsAt.slice(0, 16)
      : ""
  );

  const discountDraft: ProductDiscountConfig = useMemo(
    () => ({
      isActive: discountActive,
      mode: discountMode,
      value: discountValue,
      label: discountLabel.trim() || null,
      endsAt: discountEndsAt ? new Date(discountEndsAt).toISOString() : null,
    }),
    [discountActive, discountMode, discountValue, discountLabel, discountEndsAt]
  );

  const pricingPreview = useMemo(
    () => applyDiscountDraft(regularPrice, discountDraft),
    [regularPrice, discountDraft]
  );

  // ── Variants / Modifier Groups ───────────────────────────────
  const [modifierGroups, setModifierGroups] = useState<SerializedModifierGroup[]>(
    initialItem?.modifierGroups ?? []
  );
  const [newOptionInputs, setNewOptionInputs] = useState<
    Record<string, { name: string; priceExtra: string }>
  >({});

  // ── Guides / Recommendations ─────────────────────────────────
  const [recommendations, setRecommendations] = useState<ProductRecommendationBlock[]>(
    initialItem?.details?.recommendations ?? []
  );
  const [isService, setIsService] = useState<boolean>(initialItem?.details?.isService === true);
  const [showGuides, setShowGuides] = useState<boolean>(
    (initialItem?.details?.recommendations?.length ?? 0) > 0
  );

  // ── Unsaved changes: warn before leaving ─────────────────────
  const draftKey = JSON.stringify([
    name, description, rootCategoryId, subcategoryId, isAvailable, regularPrice, discountDraft,
    modifierGroups, recommendations, isService,
    galleryItems.map((item) => (item.kind === "remote" ? item.url : item.previewUrl)),
  ]);
  const [initialDraftKey] = useState(draftKey);
  const isDirty = draftKey !== initialDraftKey;
  const [confirmLeave, setConfirmLeave] = useState(false);
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);
  const guardLeave = (event: { preventDefault: () => void }) => {
    if (!isDirty) return;
    event.preventDefault();
    setConfirmLeave(true);
  };

  // ── Gallery Handlers (Deferred Upload + Cloud Deduplication) ─
  async function uploadFileToCatalog(file: File): Promise<string | null> {
    const compressed = await compressImageForUpload(file, {
      maxWidth: 2200,
      quality: 0.92,
    });
    const fd = new FormData();
    fd.append("file", compressed);
    const res = await uploadImageAction(fd, "catalogo");
    if (res.error || !res.publicUrl) {
      toast.error(res.error || "No se pudo subir la imagen");
      return null;
    }
    return res.publicUrl;
  }

  function handleLocalFilesSelected(files: File[]) {
    const remaining = MAX_PRODUCT_IMAGES - galleryItems.length;
    if (remaining <= 0) {
      toast.error(`Máximo ${MAX_PRODUCT_IMAGES} fotos por producto`);
      return;
    }

    // If selecting 1 image, open the comfortable cropper right away (kept local until Save)
    if (files.length === 1) {
      const file = files[0];
      if (!file.type.startsWith("image/")) {
        toast.error("Selecciona un archivo de imagen válido");
        return;
      }
      const objectUrl = URL.createObjectURL(file);
      setCropTarget({
        index: null,
        srcUrl: objectUrl,
        fileName: file.name,
        revokeOnClose: true,
      });
      return;
    }

    // Multiple files: stage locally for preview (uploaded only when saving)
    const batch = files.slice(0, remaining).filter((f) => f.type.startsWith("image/"));
    if (batch.length === 0) return;

    const staged: DraftGalleryImage[] = batch.map((file) => ({
      kind: "local",
      previewUrl: URL.createObjectURL(file),
      file,
    }));

    setGalleryItems((prev) => [...prev, ...staged].slice(0, MAX_PRODUCT_IMAGES));
    toast.success(
      staged.length === 1
        ? "Foto lista para guardar"
        : `${staged.length} fotos listas para guardar`
    );
  }

  function handleCloudUrlsSelected(urls: string[]) {
    setGalleryItems((prev) => {
      const existingSet = new Set(
        prev
          .filter((item): item is Extract<DraftGalleryImage, { kind: "remote" }> => item.kind === "remote")
          .map((item) => item.url.trim())
      );

      const nextItems: DraftGalleryImage[] = [];
      for (const rawUrl of urls) {
        const normalized = rawUrl.trim();
        if (!normalized || existingSet.has(normalized)) continue;
        existingSet.add(normalized);
        nextItems.push({ kind: "remote", url: normalized });
      }

      if (nextItems.length === 0) return prev;
      const combined = [...prev, ...nextItems].slice(0, MAX_PRODUCT_IMAGES);
      toast.success(
        nextItems.length === 1
          ? "Imagen agregada desde tu galería"
          : `${nextItems.length} imágenes agregadas desde tu galería`
      );
      return combined;
    });
  }

  async function handleConfirmCrop(croppedFile: File) {
    const previewUrl = URL.createObjectURL(croppedFile);
    const nextItem: DraftGalleryImage = {
      kind: "local",
      previewUrl,
      file: croppedFile,
    };

    if (cropTarget?.index !== null && cropTarget?.index !== undefined) {
      const idx = cropTarget.index;
      setGalleryItems((prev) =>
        prev.map((item, i) => {
          if (i !== idx) return item;
          if (item.kind === "local") URL.revokeObjectURL(item.previewUrl);
          return nextItem;
        })
      );
      toast.success("Encuadre actualizado (se subirá al guardar)");
    } else {
      setGalleryItems((prev) => [...prev, nextItem].slice(0, MAX_PRODUCT_IMAGES));
      toast.success("Foto lista (se subirá al guardar)");
    }
  }

  function handleSetPrimary(index: number) {
    if (index === 0) return;
    setGalleryItems((prev) => {
      const target = prev[index];
      if (!target) return prev;
      return [target, ...prev.filter((_, i) => i !== index)];
    });
    toast.success("Foto principal actualizada");
  }

  function handleRemovePhoto(index: number) {
    setGalleryItems((prev) => {
      const target = prev[index];
      if (target?.kind === "local") {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  }

  // ── Variant Group Handlers ───────────────────────────────────
  function addPresetGroup(preset: (typeof VARIANT_PRESETS)[number]) {
    const newGroup: SerializedModifierGroup = {
      id: `grp-${crypto.randomUUID()}`,
      name: preset.groupName,
      isRequired: preset.isRequired,
      minSelections: preset.isRequired ? 1 : 0,
      maxSelections: preset.singleChoice ? 1 : 10,
      options: preset.options.map((opt) => ({
        id: `opt-${crypto.randomUUID()}`,
        name: opt,
        priceExtra: 0,
        isAvailable: true,
      })),
    };
    setModifierGroups((prev) => [...prev, newGroup]);
  }

  function addBlankGroup() {
    const newGroup: SerializedModifierGroup = {
      id: `grp-${crypto.randomUUID()}`,
      name: "",
      isRequired: true,
      minSelections: 1,
      maxSelections: 1,
      options: [],
    };
    setModifierGroups((prev) => [...prev, newGroup]);
  }

  function addReusableGroup(group: SerializedModifierGroup) {
    const clone: SerializedModifierGroup = {
      id: `grp-${crypto.randomUUID()}`,
      name: group.name,
      isRequired: group.isRequired,
      minSelections: group.minSelections,
      maxSelections: group.maxSelections,
      options: group.options.map((o) => ({
        id: `opt-${crypto.randomUUID()}`,
        name: o.name,
        priceExtra: o.priceExtra,
        isAvailable: o.isAvailable,
      })),
    };
    setModifierGroups((prev) => [...prev, clone]);
    toast.success(`Grupo "${group.name}" agregado`);
  }

  function updateGroup(groupId: string, patch: Partial<SerializedModifierGroup>) {
    setModifierGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, ...patch } : g))
    );
  }

  function removeGroup(groupId: string) {
    setModifierGroups((prev) => prev.filter((g) => g.id !== groupId));
  }

  function addOptionToGroup(groupId: string) {
    const draft = newOptionInputs[groupId];
    const optName = draft?.name?.trim();
    if (!optName) {
      toast.error("Escribe el nombre de la opción (ej. 39, Negro, 100 ml)");
      return;
    }
    const extra = parseDigits(draft?.priceExtra ?? "");
    setModifierGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              options: [
                ...g.options,
                {
                  id: `opt-${crypto.randomUUID()}`,
                  name: optName,
                  priceExtra: extra,
                  isAvailable: true,
                },
              ],
            }
          : g
      )
    );
    setNewOptionInputs((prev) => ({ ...prev, [groupId]: { name: "", priceExtra: "" } }));
  }

  function removeOptionFromGroup(groupId: string, optionId: string) {
    setModifierGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, options: g.options.filter((o) => o.id !== optionId) }
          : g
      )
    );
  }

  // ── Guides Handlers ──────────────────────────────────────────
  function addGuideBlock() {
    setRecommendations((prev) => [
      ...prev,
      {
        id: `rec-${crypto.randomUUID()}`,
        type: "size_guide",
        title: "Guía de tallas",
        content: "",
      },
    ]);
    setShowGuides(true);
  }

  function updateGuideBlock(id: string, patch: Partial<ProductRecommendationBlock>) {
    setRecommendations((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  }

  function removeGuideBlock(id: string) {
    setRecommendations((prev) => prev.filter((r) => r.id !== id));
  }

  // ── Save Product ─────────────────────────────────────────────
  function handleSave(e: React.FormEvent) {
    e.preventDefault();

    if (!name.trim()) {
      toast.error("El nombre del producto es obligatorio");
      return;
    }
    if (!effectiveCategoryId) {
      toast.error("Selecciona una categoría para el producto");
      return;
    }
    if (regularPrice <= 0) {
      toast.error("Ingresa un precio válido mayor a 0");
      return;
    }

    const cleanGroups = modifierGroups
      .filter((g) => g.name.trim().length > 0 && g.options.length > 0)
      .map((g) => ({
        ...g,
        name: g.name.trim(),
        minSelections: g.isRequired ? Math.max(1, g.minSelections) : 0,
      }));

    const finalPrice = pricingPreview.price;
    const finalCompareAt = pricingPreview.compareAtPrice;
    const cleanDiscount: ProductDiscountConfig | null = discountActive
      ? discountDraft
      : null;

    const cleanRecommendations = recommendations.filter(
      (r) => r.title.trim() || r.content.trim()
    );
    const cleanDetails: ProductDetailsConfig | null =
      cleanRecommendations.length > 0 || isService
        ? {
            recommendations: cleanRecommendations,
            ...(isService ? { isService: true } : {}),
          }
        : null;

    startTransition(async () => {
      // Upload any pending local photos only at save time (prevents orphan cloud files)
      const resolvedUrls: string[] = [];
      const seenUrls = new Set<string>();

      for (const item of galleryItems) {
        if (item.kind === "remote") {
          const normalized = item.url.trim();
          if (normalized && !seenUrls.has(normalized)) {
            seenUrls.add(normalized);
            resolvedUrls.push(normalized);
          }
        } else {
          const uploadedUrl = await uploadFileToCatalog(item.file);
          if (!uploadedUrl) {
            return;
          }
          const normalized = uploadedUrl.trim();
          if (normalized && !seenUrls.has(normalized)) {
            seenUrls.add(normalized);
            resolvedUrls.push(normalized);
          }
        }
      }

      if (isEditing && initialItem) {
        const res = await updateItemAction({
          itemId: initialItem.id,
          categoryId: effectiveCategoryId,
          slug: initialItem.slug || buildProductSlug(name.trim()),
          name: name.trim(),
          price: finalPrice,
          compareAtPrice: finalCompareAt,
          description: description.trim(),
          imageUrl: resolvedUrls[0] ?? "",
          images: resolvedUrls,
          discount: cleanDiscount,
          details: cleanDetails,
          modifierGroups: cleanGroups,
        });

        if (!res.success) {
          toast.error(res.message || "No se pudo actualizar el producto");
          return;
        }

        if (isAvailable !== initialItem.isAvailable) {
          await toggleAvailabilityAction(initialItem.id);
        }

        toast.success("Producto actualizado correctamente");
        router.push("/dashboard/catalogo");
        router.refresh();
      } else {
        const res = await addItemAction({
          categoryId: effectiveCategoryId,
          slug: buildProductSlug(name.trim()),
          name: name.trim(),
          price: finalPrice,
          compareAtPrice: finalCompareAt,
          description: description.trim(),
          imageUrl: resolvedUrls[0] ?? "",
          images: resolvedUrls,
          discount: cleanDiscount,
          details: cleanDetails,
          modifierGroups: cleanGroups,
        });

        if (!res.success) {
          toast.error(res.message || "No se pudo crear el producto");
          return;
        }

        toast.success("Producto creado y publicado en tu catálogo");
        router.push("/dashboard/catalogo");
        router.refresh();
      }
    });
  }

  return (
    <form className={styles.page} onSubmit={handleSave}>
      {/* ── Sticky Top Bar (Shopify-style) ──────────────────────── */}
      <header className={styles.topBar}>
        <div className={styles.topBarLeft}>
          <Link href="/dashboard/catalogo" onNavigate={guardLeave} className={styles.backLink}>
            <ArrowLeft size={18} />
            <span>Catálogo</span>
          </Link>
          <h1 className={styles.pageTitle}>
            {isEditing ? `Editar: ${initialItem?.name}` : "Nuevo producto"}
          </h1>
        </div>

        <div className={styles.topBarActions}>
          <Link href="/dashboard/catalogo" onNavigate={guardLeave} className={styles.secondaryBtn}>
            Cancelar
          </Link>
          <button type="submit" disabled={isPending} className={styles.primaryBtn}>
            {isPending ? <Loader2 size={16} className={styles.spin} /> : <Check size={16} />}
            <span>{isPending ? "Guardando..." : isEditing ? "Guardar cambios" : "Guardar producto"}</span>
          </button>
        </div>
      </header>

      {/* ── Main Responsive 2-Column Layout ─────────────────────── */}
      <div className={styles.layoutGrid}>
        {/* ── LEFT / MAIN COLUMN ──────────────────────────────── */}
        <div className={styles.mainCol}>
          {/* 1. Información básica */}
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Información del producto</h2>
            <div className={styles.fieldStack}>
              <div className={styles.fieldGroup}>
                <label htmlFor="prod-name" className={styles.label}>
                  Nombre del producto <span className={styles.req}>*</span>
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Tenis Urban Runner, Perfume Floral 100ml, Camiseta Básica"
                  className={styles.input}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label htmlFor="prod-desc" className={styles.label}>
                  Descripción
                </label>
                <textarea
                  id="prod-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe materiales, detalles, beneficios o qué incluye..."
                  className={styles.textarea}
                />
              </div>
            </div>
          </section>

          {/* 2. Galería de fotos (subida diferida + galería en la nube) */}
          <section className={styles.card}>
            <div className={styles.cardHeaderRow}>
              <div>
                <h2 className={styles.cardTitle}>Galería de fotos</h2>
                <p className={styles.cardHint}>
                  Sube hasta {MAX_PRODUCT_IMAGES} fotos o reutiliza imágenes de tu galería. Solo se suben al guardar.
                </p>
              </div>
              <span className={styles.countBadge}>
                {galleryItems.length} / {MAX_PRODUCT_IMAGES}
              </span>
            </div>

            {galleryItems.length > 0 && (
              <div className={styles.galleryGrid}>
                {galleryItems.map((item, idx) => {
                  const displayUrl = item.kind === "remote" ? item.url : item.previewUrl;
                  return (
                    <div
                      key={`${displayUrl}-${idx}`}
                      className={`${styles.galleryItem} ${
                        idx === 0 ? styles.galleryItemPrimary : ""
                      }`}
                    >
                      <div
                        className={styles.galleryThumbWrap}
                        style={
                          imageFrame
                            ? { aspectRatio: `${imageFrame.width} / ${imageFrame.height}` }
                            : undefined
                        }
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={displayUrl}
                          alt={`Foto ${idx + 1} del producto`}
                          className={styles.galleryThumb}
                        />
                        {idx === 0 && <span className={styles.primaryBadge}>Principal</span>}
                        {item.kind === "local" && (
                          <span className={styles.localBadge}>Por subir</span>
                        )}
                      </div>

                      <div className={styles.galleryItemActions}>
                        <button
                          type="button"
                          onClick={() =>
                            setCropTarget({
                              index: idx,
                              srcUrl: displayUrl,
                              fileName:
                                item.kind === "local"
                                  ? item.file.name
                                  : `producto-${idx + 1}.jpg`,
                            })
                          }
                          className={styles.galleryActionBtn}
                          title="Ajustar encuadre de esta foto"
                        >
                          <Crop size={14} />
                          <span>Ajustar</span>
                        </button>

                        {idx !== 0 && (
                          <button
                            type="button"
                            onClick={() => handleSetPrimary(idx)}
                            className={styles.galleryActionBtn}
                            title="Usar como foto principal"
                          >
                            <Star size={14} />
                            <span>Principal</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(idx)}
                          className={styles.galleryActionBtnDanger}
                          aria-label={`Eliminar foto ${idx + 1}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {galleryItems.length < MAX_PRODUCT_IMAGES && (
              <button
                type="button"
                onClick={() => setIsMediaPickerOpen(true)}
                disabled={isPending}
                className={styles.uploadZone}
              >
                <div className={styles.uploadZoneIcons}>
                  <Upload size={20} />
                  <FolderOpen size={20} />
                </div>
                <span className={styles.uploadZoneTitle}>
                  {galleryItems.length === 0
                    ? "Agregar fotos del producto"
                    : "Agregar más fotos"}
                </span>
                <span className={styles.uploadZoneHint}>
                  Sube desde tu dispositivo o elige de tu galería en la nube.
                </span>
              </button>
            )}
          </section>

          {/* 3. Opciones y Variantes (Tallas, Colores, ml, etc.) */}
          <section className={styles.card}>
            <div className={styles.cardHeaderRow}>
              <div>
                <h2 className={styles.cardTitle}>
                  <SlidersHorizontal size={18} className={styles.inlineIcon} />
                  Opciones y variantes
                </h2>
                <p className={styles.cardHint}>
                  Para tallas de zapatos, colores, tamaños en ml o adicionales. Se muestran automáticamente en tu tienda.
                </p>
              </div>
            </div>

            {/* Presets rápidos */}
            <div className={styles.presetRow}>
              {VARIANT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => addPresetGroup(preset)}
                  className={styles.presetBtn}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={addBlankGroup}
                className={styles.presetBtnOutline}
              >
                <Plus size={14} />
                <span>Opción personalizada</span>
              </button>
            </div>

            {reusableGroups.length > 0 && (
              <div className={styles.reusableBar}>
                <span className={styles.reusableLabel}>Grupos guardados:</span>
                <div className={styles.reusableChips}>
                  {reusableGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => addReusableGroup(g)}
                      className={styles.reusableChip}
                    >
                      + {g.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {modifierGroups.length === 0 ? (
              <div className={styles.emptyVariants}>
                Si este producto viene en varias tallas, colores o presentaciones (ej. 50 ml / 100 ml), usa los botones de arriba para agregarlas en segundos.
              </div>
            ) : (
              <div className={styles.variantList}>
                {modifierGroups.map((group) => {
                  const isSingle = group.maxSelections === 1;
                  const draftOpt = newOptionInputs[group.id] ?? { name: "", priceExtra: "" };

                  return (
                    <div key={group.id} className={styles.variantCard}>
                      <div className={styles.variantCardTop}>
                        <div className={styles.variantNameWrap}>
                          <label className={styles.smallLabel}>Nombre del grupo</label>
                          <input
                            type="text"
                            value={group.name}
                            onChange={(e) => updateGroup(group.id, { name: e.target.value })}
                            placeholder="Ej. Talla, Color, Presentación"
                            className={styles.input}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => removeGroup(group.id)}
                          aria-label="Eliminar grupo de opciones"
                          className={styles.iconDangerBtn}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <div className={styles.variantRulesRow}>
                        <div className={styles.segmented}>
                          <button
                            type="button"
                            onClick={() => updateGroup(group.id, { maxSelections: 1 })}
                            className={`${styles.segBtn} ${isSingle ? styles.segBtnActive : ""}`}
                          >
                            Elige 1 opción
                          </button>
                          <button
                            type="button"
                            onClick={() => updateGroup(group.id, { maxSelections: 10 })}
                            className={`${styles.segBtn} ${!isSingle ? styles.segBtnActive : ""}`}
                          >
                            Puede elegir varias
                          </button>
                        </div>

                        <label className={styles.checkboxRow}>
                          <input
                            type="checkbox"
                            checked={group.isRequired}
                            onChange={(e) =>
                              updateGroup(group.id, {
                                isRequired: e.target.checked,
                                minSelections: e.target.checked ? 1 : 0,
                              })
                            }
                          />
                          <span>Obligatorio elegir antes de pedir</span>
                        </label>
                      </div>

                      {/* Opciones del grupo */}
                      {group.options.length > 0 && (
                        <div className={styles.optionsWrap}>
                          {group.options.map((opt) => (
                            <div key={opt.id} className={styles.optionPill}>
                              <span className={styles.optionPillName}>{opt.name}</span>
                              {opt.priceExtra > 0 && (
                                <span className={styles.optionPillExtra}>
                                  +{formatCOP(opt.priceExtra)}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => removeOptionFromGroup(group.id, opt.id)}
                                aria-label={`Quitar ${opt.name}`}
                                className={styles.optionPillRemove}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Agregar nueva opción */}
                      <div className={styles.addOptionRow}>
                        <input
                          type="text"
                          value={draftOpt.name}
                          onChange={(e) =>
                            setNewOptionInputs((prev) => ({
                              ...prev,
                              [group.id]: { ...draftOpt, name: e.target.value },
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addOptionToGroup(group.id);
                            }
                          }}
                          placeholder="Nueva opción (ej. 39, Rojo, 100 ml)"
                          className={styles.input}
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={draftOpt.priceExtra}
                          onChange={(e) =>
                            setNewOptionInputs((prev) => ({
                              ...prev,
                              [group.id]: { ...draftOpt, priceExtra: e.target.value },
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addOptionToGroup(group.id);
                            }
                          }}
                          placeholder="+$ extra (opcional)"
                          className={styles.inputExtra}
                        />
                        <button
                          type="button"
                          onClick={() => addOptionToGroup(group.id)}
                          className={styles.secondaryBtn}
                        >
                          <Plus size={16} />
                          <span>Agregar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. Guías e información adicional (Colapsable para no abrumar) */}
          <section className={styles.card}>
            <button
              type="button"
              onClick={() => setShowGuides((prev) => !prev)}
              className={styles.collapseHeader}
            >
              <div className={styles.collapseHeaderLeft}>
                <BookOpen size={18} className={styles.inlineIcon} />
                <div>
                  <h2 className={styles.cardTitle}>Guías y detalles adicionales (opcional)</h2>
                  <p className={styles.cardHint}>
                    Agrega guía de tallas, cuidados o materiales si tu producto lo necesita.
                  </p>
                </div>
              </div>
              {showGuides ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>

            {showGuides && (
              <div className={styles.guidesBody}>
                {recommendations.map((rec) => (
                  <div key={rec.id} className={styles.guideCard}>
                    <div className={styles.guideTop}>
                      <select
                        value={rec.type}
                        onChange={(e) =>
                          updateGuideBlock(rec.id, {
                            type: e.target.value as ProductRecommendationType,
                          })
                        }
                        className={styles.select}
                      >
                        {RECOMMENDATION_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={rec.title}
                        onChange={(e) => updateGuideBlock(rec.id, { title: e.target.value })}
                        placeholder="Título (ej. Guía de tallas)"
                        className={styles.input}
                      />
                      <button
                        type="button"
                        onClick={() => removeGuideBlock(rec.id)}
                        aria-label="Eliminar guía"
                        className={styles.iconDangerBtn}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={rec.content}
                      onChange={(e) => updateGuideBlock(rec.id, { content: e.target.value })}
                      placeholder="Escribe las recomendaciones o detalles..."
                      className={styles.textarea}
                    />
                  </div>
                ))}

                <button
                  type="button"
                  onClick={addGuideBlock}
                  className={styles.secondaryBtn}
                >
                  <Plus size={16} />
                  <span>Agregar guía o recomendación</span>
                </button>
              </div>
            )}
          </section>
        </div>

        {/* ── RIGHT / SIDEBAR COLUMN ──────────────────────────── */}
        <aside className={styles.sideCol}>
          {/* Categoría y Estado */}
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Organización</h2>
            <div className={styles.fieldStack}>
              <div className={styles.fieldGroup}>
                <label htmlFor="prod-cat" className={styles.label}>
                  Categoría <span className={styles.req}>*</span>
                </label>
                <select
                  id="prod-cat"
                  value={rootCategoryId}
                  onChange={(e) => {
                    setRootCategoryId(e.target.value);
                    setSubcategoryId("");
                  }}
                  className={styles.select}
                >
                  {rootCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {subcategoriesForRoot.length > 0 && (
                <div className={styles.fieldGroup}>
                  <label htmlFor="prod-subcat" className={styles.label}>
                    Subcategoría (opcional)
                  </label>
                  <select
                    id="prod-subcat"
                    value={subcategoryId}
                    onChange={(e) => setSubcategoryId(e.target.value)}
                    className={styles.select}
                  >
                    <option value="">Ninguna (usar categoría principal)</option>
                    {subcategoriesForRoot.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={styles.statusToggleCard}>
                <div>
                  <div className={styles.statusTitle}>Es un servicio</div>
                  <div className={styles.statusSub}>
                    Tu tienda mostrará &ldquo;Agendar&rdquo; y el cliente podrá sugerir fecha y horario.
                  </div>
                </div>
                <label className={styles.switch}>
                  <input
                    type="checkbox"
                    checked={isService}
                    onChange={(e) => setIsService(e.target.checked)}
                    aria-label="Es un servicio"
                  />
                  <span className={styles.switchSlider} />
                </label>
              </div>

              {isEditing && (
                <div className={styles.statusToggleCard}>
                  <div>
                    <div className={styles.statusTitle}>Estado en tu tienda</div>
                    <div className={styles.statusSub}>
                      {isAvailable ? "Visible y disponible para comprar" : "Pausado (agotado)"}
                    </div>
                  </div>
                  <label className={styles.switch}>
                    <input
                      type="checkbox"
                      checked={isAvailable}
                      onChange={(e) => setIsAvailable(e.target.checked)}
                    />
                    <span className={styles.switchSlider} />
                  </label>
                </div>
              )}
            </div>
          </section>

          {/* Precio y Descuento (Rediseño limpio tipo Shopify) */}
          <section className={styles.card}>
            <div className={styles.cardHeaderRow}>
              <h2 className={styles.cardTitle}>
                <Tag size={17} className={styles.inlineIcon} />
                Precio y descuento
              </h2>
            </div>

            <div className={styles.fieldStack}>
              <div className={styles.fieldGroup}>
                <label htmlFor="prod-price" className={styles.label}>
                  Precio normal (COP) <span className={styles.req}>*</span>
                </label>
                <div className={styles.currencyInputWrap}>
                  <span className={styles.currencySymbol}>$</span>
                  <input
                    id="prod-price"
                    type="text"
                    inputMode="numeric"
                    required
                    value={regularPrice > 0 ? regularPrice.toLocaleString("es-CO") : ""}
                    onChange={(e) => setRegularPrice(parseDigits(e.target.value))}
                    placeholder="85.000"
                    className={styles.currencyInput}
                  />
                </div>
              </div>

              <div className={styles.discountToggleRow}>
                <div>
                  <div className={styles.statusTitle}>Aplicar descuento</div>
                  <div className={styles.statusSub}>Muestra precio rebajado y etiqueta de oferta</div>
                </div>
                <label className={styles.switch}>
                  <input
                    type="checkbox"
                    checked={discountActive}
                    onChange={(e) => setDiscountActive(e.target.checked)}
                  />
                  <span className={styles.switchSlider} />
                </label>
              </div>

              {discountActive && (
                <div className={styles.discountBox}>
                  <div className={styles.segmented}>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountMode("percentage");
                        if (discountValue > 99) setDiscountValue(15);
                      }}
                      className={`${styles.segBtn} ${
                        discountMode === "percentage" ? styles.segBtnActive : ""
                      }`}
                    >
                      Porcentaje (%)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountMode("fixed");
                        if (regularPrice > 0 && discountValue <= 99) {
                          setDiscountValue(Math.round(regularPrice * 0.85));
                        }
                      }}
                      className={`${styles.segBtn} ${
                        discountMode === "fixed" ? styles.segBtnActive : ""
                      }`}
                    >
                      Precio rebajado ($)
                    </button>
                  </div>

                  {discountMode === "percentage" ? (
                    <div className={styles.fieldGroup}>
                      <label htmlFor="disc-pct" className={styles.smallLabel}>
                        Porcentaje de descuento
                      </label>
                      <div className={styles.currencyInputWrap}>
                        <input
                          id="disc-pct"
                          type="number"
                          min={1}
                          max={99}
                          value={discountValue || ""}
                          onChange={(e) =>
                            setDiscountValue(Math.min(99, Math.max(0, Number(e.target.value))))
                          }
                          className={styles.currencyInput}
                        />
                        <span className={styles.currencySuffix}>%</span>
                      </div>
                    </div>
                  ) : (
                    <div className={styles.fieldGroup}>
                      <label htmlFor="disc-fixed" className={styles.smallLabel}>
                        Precio final en oferta (COP)
                      </label>
                      <div className={styles.currencyInputWrap}>
                        <span className={styles.currencySymbol}>$</span>
                        <input
                          id="disc-fixed"
                          type="text"
                          inputMode="numeric"
                          value={discountValue > 0 ? discountValue.toLocaleString("es-CO") : ""}
                          onChange={(e) => setDiscountValue(parseDigits(e.target.value))}
                          placeholder="68.000"
                          className={styles.currencyInput}
                        />
                      </div>
                    </div>
                  )}

                  <div className={styles.fieldGroup}>
                    <label htmlFor="disc-label" className={styles.smallLabel}>
                      Etiqueta (opcional)
                    </label>
                    <input
                      id="disc-label"
                      type="text"
                      value={discountLabel}
                      onChange={(e) => setDiscountLabel(e.target.value)}
                      placeholder="Ej. Oferta, Lanzamiento (vacío = -20%)"
                      className={styles.input}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <label htmlFor="disc-ends" className={styles.smallLabel}>
                      Válido hasta (opcional)
                    </label>
                    <input
                      id="disc-ends"
                      type="datetime-local"
                      value={discountEndsAt}
                      onChange={(e) => setDiscountEndsAt(e.target.value)}
                      className={styles.input}
                    />
                  </div>

                  {/* Vista previa clara de cómo lo ve el cliente */}
                  {regularPrice > 0 && pricingPreview.compareAtPrice && (
                    <div className={styles.pricePreviewCard}>
                      <div className={styles.pricePreviewLabel}>
                        <Sparkles size={13} />
                        <span>Así lo verá tu cliente:</span>
                      </div>
                      <div className={styles.pricePreviewRow}>
                        <span className={styles.pricePreviewFinal}>
                          {formatCOP(pricingPreview.price)}
                        </span>
                        <span className={styles.pricePreviewOld}>
                          {formatCOP(pricingPreview.compareAtPrice)}
                        </span>
                        <span className={styles.pricePreviewBadge}>
                          {discountLabel.trim() || `-${pricingPreview.discountPercent}%`}
                        </span>
                      </div>
                      <div className={styles.pricePreviewSave}>
                        Ahorra {formatCOP(pricingPreview.savingsAmount)}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* ── Mobile Bottom Sticky Save Bar ───────────────────────── */}
      <div className={styles.mobileBottomBar}>
        <Link href="/dashboard/catalogo" onNavigate={guardLeave} className={styles.secondaryBtn}>
          Cancelar
        </Link>
        <button type="submit" disabled={isPending} className={styles.primaryBtn}>
          {isPending ? <Loader2 size={16} className={styles.spin} /> : <Check size={16} />}
          <span>{isPending ? "Guardando..." : "Guardar producto"}</span>
        </button>
      </div>

      {cropTarget && (
        <ProductImageCropperModal
          srcUrl={cropTarget.srcUrl}
          fileName={cropTarget.fileName}
          onClose={() => {
            if (cropTarget.revokeOnClose) {
              URL.revokeObjectURL(cropTarget.srcUrl);
            }
            setCropTarget(null);
          }}
          onConfirmUpload={handleConfirmCrop}
          frame={imageFrame}
        />
      )}

      <MediaPickerModal
        open={isMediaPickerOpen}
        onClose={() => setIsMediaPickerOpen(false)}
        existingUrls={remoteGalleryUrls}
        maxSelectable={Math.max(1, MAX_PRODUCT_IMAGES - galleryItems.length)}
        folder="all"
        onSelectLocalFiles={handleLocalFilesSelected}
        onSelectCloudUrls={handleCloudUrlsSelected}
      />
      <ConfirmationModal
        isOpen={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => router.push("/dashboard/catalogo")}
        title="¿Salir sin guardar?"
        message="Los cambios que hiciste en este producto se perderán."
        confirmText="Salir sin guardar"
        cancelText="Seguir editando"
        variant="danger"
      />
    </form>
  );
}
