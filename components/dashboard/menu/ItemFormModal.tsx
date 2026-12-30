import React, { useState, useTransition, useRef, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Plus,
  Trash2,
  Upload,
  Loader2,
  X,
  Bookmark,
  Check,
  Pencil,
  ArrowLeft,
  Minus,
  Maximize2,
  GripHorizontal,
  Move,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Crop,
  Sparkles,
  Ruler,
  ShieldCheck,
  Tag,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { applyDiscountDraft } from "@/lib/pricing/discount-engine";
import { buildProductSlug } from "@/lib/slug";
import { toCanvasSafeImageUrl } from "@/lib/client-image";
import {
  MAX_PRODUCT_IMAGES,
  type ProductDetailsConfig,
  type ProductDiscountConfig,
  type ProductRecommendationBlock,
  type ProductRecommendationType,
} from "@/lib/types/product";
import styles from "./ItemFormModal.module.css";
import { ModifierGroupData } from "./MenuPageClient";

export const PRODUCT_IMAGE_ASPECT_RATIO = 4 / 3;
export const PRODUCT_IMAGE_EXPORT_WIDTH = 960;
export const PRODUCT_IMAGE_EXPORT_HEIGHT = 720;

export interface CropGeometry {
  wRel: number;
  hRel: number;
  leftPct: number;
  topPct: number;
  clampedPanX: number;
  clampedPanY: number;
  fitZoom: number;
}

/**
 * Computes normalized 4:3 crop geometry shared identically between CSS live preview and HTML5 <canvas> export.
 * - zoom = 1 means "cover" (fills the 4:3 frame completely without empty margins).
 * - zoom = fitZoom (<= 1) means "contain" (100% of the source image fits inside 4:3 without cutting any edge).
 * - panX / panY are normalized offsets relative to the 4:3 frame width/height (0 = centered).
 */
export function computeCropGeometry(
  naturalWidth: number,
  naturalHeight: number,
  zoom: number,
  panX: number,
  panY: number,
  targetAspect = PRODUCT_IMAGE_ASPECT_RATIO
): CropGeometry {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const imgAspect = safeW / safeH;

  const coverRatioW = Math.max(1, imgAspect / targetAspect);
  const coverRatioH = Math.max(1, targetAspect / imgAspect);
  const fitZoom = Number((1 / Math.max(coverRatioW, coverRatioH)).toFixed(4));

  const safeZoom = Math.max(fitZoom, Math.min(3, zoom));
  const wRel = coverRatioW * safeZoom;
  const hRel = coverRatioH * safeZoom;

  const maxPanX = wRel > 1 ? (wRel - 1) / 2 : 0;
  const maxPanY = hRel > 1 ? (hRel - 1) / 2 : 0;

  const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, panX));
  const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, panY));

  const leftPct = (0.5 - wRel / 2 + clampedPanX) * 100;
  const topPct = (0.5 - hRel / 2 + clampedPanY) * 100;

  return {
    wRel,
    hRel,
    leftPct,
    topPct,
    clampedPanX,
    clampedPanY,
    fitZoom,
  };
}

interface Category {
  id: string;
  name: string;
  parentId?: string | null;
}

export interface ItemFormData {
  id?: string;
  categoryId: string;
  slug?: string | null;
  name: string;
  description: string;
  price: number;
  compareAtPrice?: number | null;
  imageUrl: string;
  images?: string[];
  discount?: ProductDiscountConfig | null;
  details?: ProductDetailsConfig | null;
  modifierGroups: ModifierGroupData[];
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  initialData?: ItemFormData;
  categories: Category[];
  reusableGroups?: ModifierGroupData[];
  onSave: (data: ItemFormData) => Promise<{ success: boolean; message?: string }>;
  onSaveReusableGroup?: (group: ModifierGroupData) => Promise<{ success: boolean; message?: string }>;
  onDeleteReusableGroup?: (groupId: string) => Promise<{ success: boolean; message?: string }>;
  onUploadImage: (file: File) => Promise<{ success: boolean; url?: string; message?: string }>;
  quotaNotice?: string | null;
}

/**
 * Formats a numeric value or digit string into Colombian Peso display format (e.g. "$ 25.000").
 * Returns "" when empty or 0 so inputs never trap the user with a default "0".
 */
export function formatCOPInput(
  value: number | string | null | undefined,
  prefix = "$ "
): string {
  const digits = String(value ?? "")
    .replace(/\D/g, "")
    .replace(/^0+/, "");
  if (!digits) return "";
  const numeric = parseInt(digits, 10);
  if (!Number.isFinite(numeric) || numeric <= 0) return "";
  return `${prefix}${new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: 0,
  }).format(numeric)}`;
}

/**
 * Extracts integer COP amount from a formatted input string.
 */
export function parseCOPInput(raw: string): number {
  const digits = raw.replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return 0;
  const parsed = parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ItemFormModal({
  isOpen,
  onClose,
  initialData,
  categories,
  reusableGroups = [],
  onSave,
  onSaveReusableGroup,
  onDeleteReusableGroup,
  onUploadImage,
  quotaNotice,
}: Props) {
  const [activeTab, setActiveTab] = useState<"basic" | "gallery" | "details" | "modifiers">("basic");
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryFileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingExtra, setIsUploadingExtra] = useState(false);

  const rootCategories = categories.filter((c) => !c.parentId);
  const initialCatObj = categories.find((c) => c.id === initialData?.categoryId);
  const initialRootId =
    initialCatObj?.parentId || initialCatObj?.id || rootCategories[0]?.id || categories[0]?.id || "";
  const initialSubId = initialCatObj?.parentId ? initialCatObj.id : "";

  // Main Product Form State
  const [selectedRootCategoryId, setSelectedRootCategoryId] = useState(initialRootId);
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState(initialSubId);
  const categoryId = selectedSubcategoryId || selectedRootCategoryId;
  const availableSubcategories = categories.filter(
    (c) => c.parentId && c.parentId === selectedRootCategoryId
  );

  const [name, setName] = useState(initialData?.name || "");
  const [customSlug, setCustomSlug] = useState(initialData?.slug || "");
  const [description, setDescription] = useState(
    initialData?.description || ""
  );

  const initialRegularPrice =
    initialData?.compareAtPrice && initialData.compareAtPrice > (initialData?.price || 0)
      ? Math.round(initialData.compareAtPrice)
      : initialData?.price && initialData.price > 0
      ? Math.round(initialData.price)
      : 0;

  const [regularPrice, setRegularPrice] = useState<number>(initialRegularPrice);

  const initialDiscount: ProductDiscountConfig = initialData?.discount
    ? initialData.discount
    : initialData?.compareAtPrice &&
      initialData?.price &&
      initialData.compareAtPrice > initialData.price
    ? {
        isActive: true,
        mode: "fixed",
        value: Math.round(initialData.price),
        label: null,
        endsAt: null,
      }
    : {
        isActive: false,
        mode: "percentage",
        value: 15,
        label: null,
        endsAt: null,
      };

  const [discountConfig, setDiscountConfig] =
    useState<ProductDiscountConfig>(initialDiscount);

  const computedDiscount = applyDiscountDraft(regularPrice, discountConfig);
  const priceValue = computedDiscount.price;

  const [imageUrl, setImageUrl] = useState(initialData?.imageUrl || "");
  const [galleryImages, setGalleryImages] = useState<string[]>(() => {
    const list = initialData?.images ? [...initialData.images] : [];
    if (initialData?.imageUrl && !list.includes(initialData.imageUrl)) {
      list.unshift(initialData.imageUrl);
    }
    return list.slice(0, MAX_PRODUCT_IMAGES);
  });

  const [recommendations, setRecommendations] = useState<ProductRecommendationBlock[]>(
    () => initialData?.details?.recommendations ?? []
  );
  const [uploadingGuideRecId, setUploadingGuideRecId] = useState<string | null>(null);
  const [modifierGroups, setModifierGroups] = useState<ModifierGroupData[]>(
    () =>
      (initialData?.modifierGroups || []).map((g) => {
        const matchedReusable = reusableGroups.find(
          (r) =>
            !r.id.startsWith("derived-") &&
            r.name.trim().toLowerCase() === g.name.trim().toLowerCase() &&
            g.name.trim().length > 0
        );
        if (matchedReusable) {
          return {
            ...g,
            name: matchedReusable.name,
            previousName: matchedReusable.name,
            isRequired: matchedReusable.isRequired,
            minSelections: matchedReusable.minSelections,
            maxSelections: matchedReusable.maxSelections,
            saveAsReusable: true,
            options: matchedReusable.options.map((o) => ({ ...o })),
          };
        }
        return g;
      })
  );

  // Interactive 4:3 Photo Framer state
  const [cropDraft, setCropDraft] = useState<{
    srcUrl: string;
    fileName: string;
    naturalWidth: number;
    naturalHeight: number;
  } | null>(null);
  const [rawSourceImage, setRawSourceImage] = useState<{
    srcUrl: string;
    fileName: string;
  } | null>(null);
  // Revokes the blob: copy created for the current crop source (no-op for local files)
  const cropSourceRevokeRef = useRef<() => void>(() => {});
  useEffect(() => () => cropSourceRevokeRef.current(), []);
  const [cropZoom, setCropZoom] = useState<number>(1);
  const [cropPan, setCropPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingCrop, setIsDraggingCrop] = useState(false);
  const cropStageRef = useRef<HTMLDivElement>(null);
  const cropDragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  // Draft strings for min/max inputs so the user can backspace without getting stuck on "0" or "1"
  const [selectionDrafts, setSelectionDrafts] = useState<Record<string, string>>({});
  const [savingReusableId, setSavingReusableId] = useState<string | null>(null);

  // Floating Window State (for Reusable Modifier Groups)
  const [isReusableWindowOpen, setIsReusableWindowOpen] = useState(false);
  const [isWindowMinimized, setIsWindowMinimized] = useState(false);
  const [windowPos, setWindowPos] = useState<{ x: number; y: number }>({ x: 60, y: 90 });
  const dragOffsetRef = useRef<{ x: number; y: number } | null>(null);

  // Editor state inside the Floating Window
  const [editingReusable, setEditingReusable] = useState<ModifierGroupData | null>(null);
  const [isSavingWindowGroup, setIsSavingWindowGroup] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setWindowPos({
        x: Math.max(20, window.innerWidth - 460),
        y: 80,
      });
    }
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragOffsetRef.current) return;
      const nextX = Math.max(
        10,
        Math.min(window.innerWidth - 320, e.clientX - dragOffsetRef.current.x)
      );
      const nextY = Math.max(
        10,
        Math.min(window.innerHeight - 60, e.clientY - dragOffsetRef.current.y)
      );
      setWindowPos({ x: nextX, y: nextY });
    };
    const handleMouseUp = () => {
      dragOffsetRef.current = null;
    };
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  if (!isOpen) return null;

  const startDraggingWindow = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    dragOffsetRef.current = {
      x: e.clientX - windowPos.x,
      y: e.clientY - windowPos.y,
    };
  };

  const openFramerWithSource = async (srcUrl: string, fileName = "plato.jpg") => {
    try {
      // Same-origin copy so the export canvas is not tainted by a cached non-CORS response
      const safe = await toCanvasSafeImageUrl(srcUrl);
      const img = new window.Image();
      img.onload = () => {
        cropSourceRevokeRef.current();
        cropSourceRevokeRef.current = safe.revoke;
        setCropDraft({
          srcUrl: safe.url,
          fileName,
          naturalWidth: img.naturalWidth || 800,
          naturalHeight: img.naturalHeight || 600,
        });
        setCropZoom(1);
        setCropPan({ x: 0, y: 0 });
      };
      img.onerror = (err) => {
        safe.revoke();
        console.error("Crop source failed to decode:", err);
        toast.error("No se pudo cargar la imagen para ajustar el encuadre.");
      };
      img.src = safe.url;
    } catch (err) {
      console.error("Crop source failed to load:", err);
      toast.error("No se pudo cargar la imagen para ajustar el encuadre.");
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Por favor selecciona una imagen válida.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setRawSourceImage({ srcUrl: objectUrl, fileName: file.name });
    openFramerWithSource(objectUrl, file.name);
  };

  const activeCropGeometry = cropDraft
    ? computeCropGeometry(
        cropDraft.naturalWidth,
        cropDraft.naturalHeight,
        cropZoom,
        cropPan.x,
        cropPan.y
      )
    : null;

  const handleCropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropDraft || !activeCropGeometry) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingCrop(true);
    cropDragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startPanX: activeCropGeometry.clampedPanX,
      startPanY: activeCropGeometry.clampedPanY,
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingCrop || !cropDragStartRef.current || !cropStageRef.current || !cropDraft) {
      return;
    }
    const rect = cropStageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const deltaX = (e.clientX - cropDragStartRef.current.clientX) / rect.width;
    const deltaY = (e.clientY - cropDragStartRef.current.clientY) / rect.height;

    const nextGeo = computeCropGeometry(
      cropDraft.naturalWidth,
      cropDraft.naturalHeight,
      cropZoom,
      cropDragStartRef.current.startPanX + deltaX,
      cropDragStartRef.current.startPanY + deltaY
    );

    setCropPan({ x: nextGeo.clampedPanX, y: nextGeo.clampedPanY });
  };

  const handleCropPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingCrop) {
      setIsDraggingCrop(false);
      cropDragStartRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleCropZoomChange = (nextZoom: number) => {
    if (!cropDraft) return;
    const geo = computeCropGeometry(
      cropDraft.naturalWidth,
      cropDraft.naturalHeight,
      nextZoom,
      cropPan.x,
      cropPan.y
    );
    setCropZoom( Math.max(geo.fitZoom, Math.min(3, nextZoom)) );
    setCropPan({ x: geo.clampedPanX, y: geo.clampedPanY });
  };

  const handleConfirmCropAndUpload = async () => {
    if (!cropDraft || !activeCropGeometry) return;

    setIsUploading(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = (err) => reject(err);
        el.src = cropDraft.srcUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = PRODUCT_IMAGE_EXPORT_WIDTH;
      canvas.height = PRODUCT_IMAGE_EXPORT_HEIGHT;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        throw new Error("No se pudo inicializar el lienzo de recorte");
      }

      // Soft ambient fill if the user zoomed out below 1.0x ("Encajar completa")
      if (activeCropGeometry.wRel < 0.999 || activeCropGeometry.hRel < 0.999) {
        const coverGeo = computeCropGeometry(
          cropDraft.naturalWidth,
          cropDraft.naturalHeight,
          1,
          0,
          0
        );
        ctx.save();
        ctx.filter = "blur(22px) brightness(0.9)";
        const bgW = coverGeo.wRel * PRODUCT_IMAGE_EXPORT_WIDTH * 1.08;
        const bgH = coverGeo.hRel * PRODUCT_IMAGE_EXPORT_HEIGHT * 1.08;
        const bgX = (PRODUCT_IMAGE_EXPORT_WIDTH - bgW) / 2;
        const bgY = (PRODUCT_IMAGE_EXPORT_HEIGHT - bgH) / 2;
        ctx.drawImage(img, bgX, bgY, bgW, bgH);
        ctx.restore();
      } else {
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(0, 0, PRODUCT_IMAGE_EXPORT_WIDTH, PRODUCT_IMAGE_EXPORT_HEIGHT);
      }

      const drawW = activeCropGeometry.wRel * PRODUCT_IMAGE_EXPORT_WIDTH;
      const drawH = activeCropGeometry.hRel * PRODUCT_IMAGE_EXPORT_HEIGHT;
      const drawX = (activeCropGeometry.leftPct / 100) * PRODUCT_IMAGE_EXPORT_WIDTH;
      const drawY = (activeCropGeometry.topPct / 100) * PRODUCT_IMAGE_EXPORT_HEIGHT;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const blob = await new Promise<Blob | null>((resolve) =>
        // Lossless hand-off: the server does the single lossy encode (avoids JPEG→AVIF generation loss)
        canvas.toBlob((b) => resolve(b), "image/png")
      );

      if (!blob) {
        throw new Error("No se pudo procesar la imagen recortada");
      }

      const baseName = cropDraft.fileName.replace(/\.[^/.]+$/, "") || "plato";
      const croppedFile = new File([blob], `${baseName}-4x3.png`, {
        type: "image/png",
      });

      const res = await onUploadImage(croppedFile);
      setIsUploading(false);

      if (res.success && res.url) {
        const uploadedUrl = res.url;
        setImageUrl(uploadedUrl);
        setGalleryImages((prev) => {
          const filtered = prev.filter((u) => u !== uploadedUrl);
          return [uploadedUrl, ...filtered].slice(0, MAX_PRODUCT_IMAGES);
        });
        setCropDraft(null);
        toast.success("Imagen encuadrada y subida correctamente");
      } else {
        toast.error(res.message || "Error al subir la imagen");
      }
    } catch (err) {
      console.error("Error cropping image:", err);
      setIsUploading(false);
      toast.error("No se pudo procesar el encuadre de la imagen");
    }
  };

  const handleExtraGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (galleryImages.length >= MAX_PRODUCT_IMAGES) {
      toast.error(`Máximo ${MAX_PRODUCT_IMAGES} fotos por producto`);
      return;
    }
    setIsUploadingExtra(true);
    try {
      const res = await onUploadImage(file);
      if (res.success && res.url) {
        const newUrl = res.url;
        setGalleryImages((prev) => {
          if (prev.includes(newUrl)) return prev;
          const next = [...prev, newUrl].slice(0, MAX_PRODUCT_IMAGES);
          if (!imageUrl) setImageUrl(newUrl);
          return next;
        });
        toast.success("Foto agregada a la galería");
      } else {
        toast.error(res.message || "No se pudo subir la foto");
      }
    } finally {
      setIsUploadingExtra(false);
    }
  };

  const handleSetPrimaryPhoto = (url: string) => {
    setImageUrl(url);
    setGalleryImages((prev) => [url, ...prev.filter((u) => u !== url)].slice(0, MAX_PRODUCT_IMAGES));
  };

  const handleRemoveGalleryPhoto = (url: string) => {
    const next = galleryImages.filter((u) => u !== url);
    setGalleryImages(next);
    if (imageUrl === url) {
      setImageUrl(next[0] ?? "");
    }
  };

  const addRecommendationPreset = (type: ProductRecommendationType) => {
    const defaults: Record<
      ProductRecommendationType,
      { title: string; content: string; columns?: string[]; rows?: { label: string; values: string[] }[] }
    > = {
      care: {
        title: "Cuidados y lavado",
        content: "Lavar a mano o en ciclo suave con agua fría.\nNo usar blanqueador.\nSecar a la sombra.",
      },
      size_guide: {
        title: "Guía de medidas",
        content: "Medidas aproximadas de la prenda extendida en centímetros.",
        columns: ["S", "M", "L"],
        rows: [
          { label: "Pecho (cm)", values: ["92", "98", "104"] },
          { label: "Largo (cm)", values: ["66", "68", "70"] },
        ],
      },
      materials: {
        title: "Materiales y composición",
        content: "100% algodón peinado de alta durabilidad.",
      },
      usage: {
        title: "Recomendaciones de uso",
        content: "Ideal para uso diario o clima templado.",
      },
      shipping: {
        title: "Envío y tiempos",
        content: "Despacho en 24 a 48 horas hábiles.",
      },
      custom: {
        title: "Información adicional",
        content: "",
      },
    };

    const preset = defaults[type];
    setRecommendations((prev) => [
      ...prev,
      {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type,
        title: preset.title,
        content: preset.content,
        imageUrl: null,
        columns: preset.columns,
        rows: preset.rows,
      },
    ]);
  };

  const updateRecommendation = (
    recId: string,
    patch: Partial<ProductRecommendationBlock>
  ) => {
    setRecommendations((prev) =>
      prev.map((r) => (r.id === recId ? { ...r, ...patch } : r))
    );
  };

  const removeRecommendation = (recId: string) => {
    setRecommendations((prev) => prev.filter((r) => r.id !== recId));
  };

  const handleGuideImageUpload = async (
    recId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingGuideRecId(recId);
    try {
      const res = await onUploadImage(file);
      if (res.success && res.url) {
        updateRecommendation(recId, { imageUrl: res.url });
        toast.success("Imagen de guía subida");
      } else {
        toast.error(res.message || "Error al subir imagen");
      }
    } finally {
      setUploadingGuideRecId(null);
    }
  };

  const handleSave = () => {
    if (cropDraft) {
      toast.info(
        "Haz clic en 'Aplicar encuadre y subir' para confirmar cómo se verá tu foto antes de guardar el artículo."
      );
      return;
    }

    if (!name.trim() || regularPrice <= 0 || !categoryId) {
      toast.error("Nombre, precio mayor a $ 0 y categoría son obligatorios");
      return;
    }

    if (discountConfig.isActive && priceValue <= 0) {
      toast.error("El descuento no puede dejar el precio final en $ 0");
      return;
    }

    const finalGallery = [...galleryImages];
    if (imageUrl && !finalGallery.includes(imageUrl)) {
      finalGallery.unshift(imageUrl);
    }
    const primaryUrl = finalGallery[0] ?? imageUrl ?? "";

    startTransition(async () => {
      const res = await onSave({
        id: initialData?.id,
        categoryId,
        slug: customSlug.trim() || null,
        name: name.trim(),
        description: description.trim(),
        price: priceValue,
        compareAtPrice: computedDiscount.compareAtPrice,
        imageUrl: primaryUrl,
        images: finalGallery.slice(0, MAX_PRODUCT_IMAGES),
        discount: discountConfig.isActive ? discountConfig : null,
        details: { recommendations },
        modifierGroups,
      });

      if (res.success) {
        toast.success(res.message);
        onClose();
      } else {
        toast.error(res.message);
      }
    });
  };

  // Dish Modifier Actions
  const addManualModifierGroup = () => {
    const newGroup: ModifierGroupData = {
      id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: "",
      isRequired: false,
      minSelections: 0,
      maxSelections: 1,
      saveAsReusable: false,
      options: [
        {
          id: `temp-opt-${Date.now()}`,
          name: "",
          priceExtra: 0,
          isAvailable: true,
        },
      ],
    };
    setModifierGroups([...modifierGroups, newGroup]);
  };

  const syncGroupIntoDishState = (template: ModifierGroupData) => {
    const cleanTemplateName = template.name.trim().toLowerCase();
    const prevTemplateName = template.previousName?.trim().toLowerCase();
    const syncedOptions = template.options.map((opt, idx) => ({
      id: `temp-opt-${Date.now()}-${idx}`,
      name: opt.name.trim(),
      priceExtra: opt.priceExtra,
      isAvailable: opt.isAvailable ?? true,
    }));

    setModifierGroups((prev) =>
      prev.map((g) => {
        const gName = g.name.trim().toLowerCase();
        const gPrev = g.previousName?.trim().toLowerCase();
        const isMatch =
          gName === cleanTemplateName ||
          (prevTemplateName &&
            (gName === prevTemplateName || gPrev === prevTemplateName)) ||
          (gPrev && gPrev === cleanTemplateName);
        if (!isMatch) return g;
        return {
          ...g,
          name: template.name.trim(),
          previousName: template.name.trim(),
          isRequired: template.isRequired,
          minSelections: template.minSelections,
          maxSelections: template.maxSelections,
          saveAsReusable: true,
          options: syncedOptions,
        };
      })
    );
  };

  const applyReusableGroup = (template: ModifierGroupData) => {
    const cleanTemplateName = template.name.trim().toLowerCase();
    const prevTemplateName = template.previousName?.trim().toLowerCase();
    const alreadyExists = modifierGroups.some((g) => {
      const gName = g.name.trim().toLowerCase();
      const gPrev = g.previousName?.trim().toLowerCase();
      return (
        gName === cleanTemplateName ||
        (prevTemplateName &&
          (gName === prevTemplateName || gPrev === prevTemplateName)) ||
        (gPrev && gPrev === cleanTemplateName)
      );
    });

    if (alreadyExists) {
      syncGroupIntoDishState(template);
      toast.success(`"${template.name.trim()}" actualizado en este artículo`);
      return;
    }

    const clonedGroup: ModifierGroupData = {
      id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: template.name.trim(),
      previousName: template.name.trim(),
      isRequired: template.isRequired,
      minSelections: template.minSelections,
      maxSelections: template.maxSelections,
      saveAsReusable: true,
      options: template.options.map((opt, idx) => ({
        id: `temp-opt-${Date.now()}-${idx}`,
        name: opt.name.trim(),
        priceExtra: opt.priceExtra,
        isAvailable: opt.isAvailable ?? true,
      })),
    };

    setModifierGroups((prev) => [...prev, clonedGroup]);
    toast.success(`"${template.name.trim()}" agregado al artículo`);
  };

  const handleBookmarkGroup = async (group: ModifierGroupData) => {
    if (!onSaveReusableGroup) {
      updateGroup(group.id, "saveAsReusable", !group.saveAsReusable);
      return;
    }
    if (!group.name.trim()) {
      toast.error("Escribe primero el nombre del grupo (ej. Bebidas)");
      return;
    }
    const validOpts = group.options.filter((o) => o.name.trim().length > 0);
    if (validOpts.length === 0) {
      toast.error("Agrega al menos una opción al grupo antes de guardarlo");
      return;
    }

    const cleanName = group.name.trim();
    setSavingReusableId(group.id);
    const res = await onSaveReusableGroup({
      ...group,
      name: cleanName,
      previousName: group.previousName || cleanName,
      saveAsReusable: true,
      options: validOpts,
    });
    setSavingReusableId(null);

    if (res.success) {
      setModifierGroups((prev) =>
        prev.map((g) =>
          g.id === group.id
            ? {
                ...g,
                name: cleanName,
                previousName: cleanName,
                saveAsReusable: true,
              }
            : g
        )
      );
      toast.success(
        res.message || `"${cleanName}" guardado y actualizado en todos los artículos`
      );
    } else {
      toast.error(res.message || "Error al guardar grupo reutilizable");
    }
  };

  // Floating Window Editor Actions
  const startNewReusableInWindow = () => {
    setEditingReusable({
      id: `temp-reusable-${Date.now()}`,
      name: "",
      isRequired: false,
      minSelections: 0,
      maxSelections: 1,
      options: [
        {
          id: `temp-ropt-${Date.now()}`,
          name: "",
          priceExtra: 0,
          isAvailable: true,
        },
      ],
    });
  };

  const handleSaveReusableFromWindow = async (alsoAddToDish: boolean) => {
    if (!editingReusable || !onSaveReusableGroup) return;
    if (!editingReusable.name.trim()) {
      toast.error("El nombre del grupo es obligatorio");
      return;
    }
    const validOpts = editingReusable.options.filter(
      (o) => o.name.trim().length > 0
    );
    if (validOpts.length === 0) {
      toast.error("Agrega al menos una opción con nombre");
      return;
    }

    const cleanName = editingReusable.name.trim();
    const cleanGroup: ModifierGroupData = {
      ...editingReusable,
      name: cleanName,
      previousName: editingReusable.previousName || cleanName,
      saveAsReusable: true,
      options: validOpts,
    };

    setIsSavingWindowGroup(true);
    const res = await onSaveReusableGroup(cleanGroup);
    setIsSavingWindowGroup(false);

    if (res.success) {
      const cleanNameLower = cleanName.toLowerCase();
      const prevNameLower = cleanGroup.previousName?.trim().toLowerCase();
      const existsInCurrentDish = modifierGroups.some((g) => {
        const gName = g.name.trim().toLowerCase();
        const gPrev = g.previousName?.trim().toLowerCase();
        return (
          gName === cleanNameLower ||
          (prevNameLower &&
            (gName === prevNameLower || gPrev === prevNameLower)) ||
          (gPrev && gPrev === cleanNameLower)
        );
      });

      if (existsInCurrentDish) {
        syncGroupIntoDishState(cleanGroup);
        toast.success(
          res.message || `"${cleanName}" actualizado en todos los artículos`
        );
      } else if (alsoAddToDish) {
        applyReusableGroup(cleanGroup);
      } else {
        toast.success(
          res.message || `"${cleanName}" actualizado en todos los artículos`
        );
      }
      setEditingReusable(null);
    } else {
      toast.error(res.message || "No se pudo guardar el grupo");
    }
  };

  const handleDeleteReusableTemplate = async (template: ModifierGroupData) => {
    if (!onDeleteReusableGroup) return;
    if (template.id.startsWith("derived-")) {
      toast.info("Este grupo proviene de otro artículo existente en tu catálogo.");
      return;
    }
    const res = await onDeleteReusableGroup(template.id);
    if (res.success) {
      toast.success("Grupo eliminado de la biblioteca");
    } else {
      toast.error(res.message || "Error al eliminar");
    }
  };

  const updateGroup = (
    groupId: string,
    field: keyof ModifierGroupData,
    value: string | boolean | number
  ) => {
    setModifierGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, [field]: value } : g))
    );
  };

  const deleteGroup = (groupId: string) => {
    setModifierGroups(modifierGroups.filter((g) => g.id !== groupId));
  };

  const addOption = (groupId: string) => {
    setModifierGroups(
      modifierGroups.map((g) => {
        if (g.id === groupId) {
          return {
            ...g,
            options: [
              ...g.options,
              {
                id: `temp-opt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                name: "",
                priceExtra: 0,
                isAvailable: true,
              },
            ],
          };
        }
        return g;
      })
    );
  };

  const updateOption = (
    groupId: string,
    optionId: string,
    field: string,
    value: string | number
  ) => {
    setModifierGroups(
      modifierGroups.map((g) => {
        if (g.id === groupId) {
          return {
            ...g,
            options: g.options.map((o) =>
              o.id === optionId ? { ...o, [field]: value } : o
            ),
          };
        }
        return g;
      })
    );
  };

  const deleteOption = (groupId: string, optionId: string) => {
    setModifierGroups(
      modifierGroups.map((g) => {
        if (g.id === groupId) {
          return {
            ...g,
            options: g.options.filter((o) => o.id !== optionId),
          };
        }
        return g;
      })
    );
  };

  const getDraftValue = (
    groupId: string,
    field: "minSelections" | "maxSelections",
    actualValue: number
  ) => {
    const key = `${groupId}:${field}`;
    if (key in selectionDrafts) {
      return selectionDrafts[key];
    }
    return actualValue === 0 && field === "minSelections"
      ? ""
      : String(actualValue);
  };

  const handleSelectionChange = (
    groupId: string,
    field: "minSelections" | "maxSelections",
    raw: string
  ) => {
    const key = `${groupId}:${field}`;
    const digits = raw.replace(/\D/g, "");
    setSelectionDrafts((prev) => ({ ...prev, [key]: digits }));
    if (digits !== "") {
      updateGroup(groupId, field, parseInt(digits, 10));
    } else {
      updateGroup(groupId, field, field === "maxSelections" ? 1 : 0);
    }
  };

  const handleSelectionBlur = (
    groupId: string,
    field: "minSelections" | "maxSelections"
  ) => {
    const key = `${groupId}:${field}`;
    setSelectionDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={initialData ? "Editar Artículo" : "Nuevo Artículo"}
        size="lg"
      >
        <div className={styles.container}>
          {!initialData && quotaNotice && (
            <div
              style={{
                background: "#EFF6FF",
                border: "1px solid #BFDBFE",
                color: "#1E40AF",
                padding: "10px 14px",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 500,
                marginBottom: "12px",
              }}
            >
              {quotaNotice}
            </div>
          )}

          <div className={styles.tabs}>
            <button
              className={`${styles.tab} ${
                activeTab === "basic" ? styles.activeTab : ""
              }`}
              onClick={() => setActiveTab("basic")}
              type="button"
            >
              Básico y Precio
            </button>
            <button
              className={`${styles.tab} ${
                activeTab === "gallery" ? styles.activeTab : ""
              }`}
              onClick={() => setActiveTab("gallery")}
              type="button"
            >
              Galería ({galleryImages.length})
            </button>
            <button
              className={`${styles.tab} ${
                activeTab === "details" ? styles.activeTab : ""
              }`}
              onClick={() => setActiveTab("details")}
              type="button"
            >
              Detalles y Guías ({recommendations.length})
            </button>
            <button
              className={`${styles.tab} ${
                activeTab === "modifiers" ? styles.activeTab : ""
              }`}
              onClick={() => setActiveTab("modifiers")}
              type="button"
            >
              Opciones / Variantes
              {modifierGroups.length > 0 ? ` (${modifierGroups.length})` : ""}
            </button>
          </div>

          <div className={styles.content}>
            {activeTab === "basic" && (
              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label>Nombre del Artículo *</label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={isPending}
                    placeholder="Ej. Camiseta Oversize Algodón"
                  />
                  {name.trim() && (
                    <span style={{ fontSize: 11.5, color: "#64748B" }}>
                      URL corta: <strong>/a/{customSlug.trim() || buildProductSlug(name)}</strong>
                    </span>
                  )}
                </div>
                <div className={styles.field}>
                  <label>Precio Regular (COP) *</label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={formatCOPInput(regularPrice, "$ ")}
                    onChange={(e) =>
                      setRegularPrice(parseCOPInput(e.target.value))
                    }
                    disabled={isPending}
                    placeholder="$ 85.000"
                  />
                </div>
                <div className={styles.field}>
                  <label>Categoría *</label>
                  <select
                    className={styles.select}
                    value={selectedRootCategoryId}
                    onChange={(e) => {
                      setSelectedRootCategoryId(e.target.value);
                      setSelectedSubcategoryId("");
                    }}
                    disabled={isPending}
                  >
                    <option value="" disabled>
                      Selecciona una categoría
                    </option>
                    {rootCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.field}>
                  <label>Subcategoría (opcional)</label>
                  <select
                    className={styles.select}
                    value={selectedSubcategoryId}
                    onChange={(e) => setSelectedSubcategoryId(e.target.value)}
                    disabled={isPending || availableSubcategories.length === 0}
                  >
                    <option value="">
                      {availableSubcategories.length === 0
                        ? "Sin subcategorías en esta categoría"
                        : "Ninguna (directo en categoría principal)"}
                    </option>
                    {availableSubcategories.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Motor de Descuentos */}
                <div className={styles.discountBox}>
                  <div className={styles.discountHeader}>
                    <label className={styles.discountToggle}>
                      <input
                        type="checkbox"
                        checked={discountConfig.isActive}
                        onChange={(e) =>
                          setDiscountConfig((prev) => ({
                            ...prev,
                            isActive: e.target.checked,
                          }))
                        }
                      />
                      <span>Aplicar descuento promocional</span>
                    </label>
                    {discountConfig.isActive && computedDiscount.savingsAmount > 0 && (
                      <span className={styles.discountSummaryPill}>
                        Precio final: {formatCOPInput(priceValue, "$ ")} (-
                        {computedDiscount.discountPercent}%)
                      </span>
                    )}
                  </div>

                  {discountConfig.isActive && (
                    <div className={styles.discountGrid}>
                      <div className={styles.field}>
                        <label>Tipo de descuento</label>
                        <select
                          className={styles.select}
                          value={discountConfig.mode}
                          onChange={(e) =>
                            setDiscountConfig((prev) => ({
                              ...prev,
                              mode: e.target.value === "fixed" ? "fixed" : "percentage",
                              value: e.target.value === "fixed" ? Math.max(0, Math.round(regularPrice * 0.85)) : 15,
                            }))
                          }
                        >
                          <option value="percentage">% Porcentaje de descuento</option>
                          <option value="fixed">$ Precio final promocional</option>
                        </select>
                      </div>

                      <div className={styles.field}>
                        <label>
                          {discountConfig.mode === "percentage"
                            ? "Porcentaje (%)"
                            : "Precio promocional (COP)"}
                        </label>
                        {discountConfig.mode === "percentage" ? (
                          <Input
                            type="number"
                            min={1}
                            max={99}
                            value={discountConfig.value || ""}
                            onChange={(e) =>
                              setDiscountConfig((prev) => ({
                                ...prev,
                                value: Math.min(99, Math.max(0, Number(e.target.value) || 0)),
                              }))
                            }
                            placeholder="Ej. 20"
                          />
                        ) : (
                          <Input
                            type="text"
                            inputMode="numeric"
                            value={formatCOPInput(discountConfig.value, "$ ")}
                            onChange={(e) =>
                              setDiscountConfig((prev) => ({
                                ...prev,
                                value: parseCOPInput(e.target.value),
                              }))
                            }
                            placeholder="$ 65.000"
                          />
                        )}
                      </div>

                      <div className={styles.field}>
                        <label>Etiqueta (opcional)</label>
                        <Input
                          value={discountConfig.label ?? ""}
                          onChange={(e) =>
                            setDiscountConfig((prev) => ({
                              ...prev,
                              label: e.target.value || null,
                            }))
                          }
                          placeholder="Ej. Oferta, Hot Sale"
                          maxLength={24}
                        />
                      </div>

                      <div className={styles.field}>
                        <label>Válido hasta (opcional)</label>
                        <Input
                          type="date"
                          value={discountConfig.endsAt ? discountConfig.endsAt.slice(0, 10) : ""}
                          onChange={(e) =>
                            setDiscountConfig((prev) => ({
                              ...prev,
                              endsAt: e.target.value ? `${e.target.value}T23:59:59` : null,
                            }))
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className={styles.field} style={{ gridColumn: "1 / -1" }}>
                  <label>Descripción</label>
                  <textarea
                    className={styles.textarea}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    disabled={isPending}
                    placeholder="Material, corte, beneficios o detalles clave del producto..."
                    rows={3}
                  />
                </div>
                <div className={styles.field} style={{ gridColumn: "1 / -1" }}>
                  <label>URL personalizada corta (opcional)</label>
                  <Input
                    value={customSlug}
                    onChange={(e) => setCustomSlug(e.target.value)}
                    disabled={isPending}
                    placeholder={buildProductSlug(name || "camiseta-oversize")}
                  />
                </div>
              </div>
            )}

            {activeTab === "gallery" && (
              <div className={styles.formGrid}>
                <div className={styles.field} style={{ gridColumn: "1 / -1" }}>
                  <div className={styles.imageFieldHeader}>
                    <label>Foto Principal (Encuadre 4:3)</label>
                    <span className={styles.imageFieldBadge}>
                      {galleryImages.length} / {MAX_PRODUCT_IMAGES} fotos
                    </span>
                  </div>

                  {cropDraft && activeCropGeometry ? (
                    <div className={styles.cropperWorkspace}>
                      <div className={styles.cropperColumns}>
                        {/* Left Column: Interactive 4:3 Drag & Zoom Stage */}
                        <div className={styles.cropperStageCol}>
                          <div className={styles.cropperStageLabelRow}>
                            <span className={styles.cropperStageTitle}>
                              <Move size={14} /> Arrastra la foto para encuadrar el artículo
                            </span>
                            <span className={styles.cropperZoomBadge}>
                              {Math.round(cropZoom * 100)}%
                            </span>
                          </div>

                          <div
                            ref={cropStageRef}
                            className={`${styles.cropStage} ${
                              isDraggingCrop ? styles.cropStageDragging : ""
                            }`}
                            onPointerDown={handleCropPointerDown}
                            onPointerMove={handleCropPointerMove}
                            onPointerUp={handleCropPointerUp}
                            onPointerCancel={handleCropPointerUp}
                          >
                            {/* Soft blurred backdrop when zoomed out below 100% */}
                            {(activeCropGeometry.wRel < 0.999 ||
                              activeCropGeometry.hRel < 0.999) && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={cropDraft.srcUrl}
                                alt=""
                                aria-hidden="true"
                                className={styles.cropAmbientBg}
                                draggable={false}
                              />
                            )}

                            {/* Positioned & scaled dish image */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={cropDraft.srcUrl}
                              alt="Encuadre del artículo"
                              className={styles.cropStageImg}
                              draggable={false}
                              style={{
                                width: `${activeCropGeometry.wRel * 100}%`,
                                height: `${activeCropGeometry.hRel * 100}%`,
                                left: `${activeCropGeometry.leftPct}%`,
                                top: `${activeCropGeometry.topPct}%`,
                              }}
                            />

                            {/* Rule-of-thirds visual guide grid */}
                            <div className={styles.cropGridOverlay} aria-hidden="true">
                              <div className={styles.cropGridLineV1} />
                              <div className={styles.cropGridLineV2} />
                              <div className={styles.cropGridLineH1} />
                              <div className={styles.cropGridLineH2} />
                            </div>
                          </div>

                          {/* Zoom Slider + Quick Framing Presets */}
                          <div className={styles.cropControlsBar}>
                            <div className={styles.cropZoomRow}>
                              <button
                                type="button"
                                className={styles.cropIconBtn}
                                onClick={() =>
                                  handleCropZoomChange(
                                    Math.max(activeCropGeometry.fitZoom, cropZoom - 0.1)
                                  )
                                }
                                title="Alejar"
                              >
                                <ZoomOut size={15} />
                              </button>
                              <input
                                type="range"
                                min={activeCropGeometry.fitZoom}
                                max={2.5}
                                step={0.02}
                                value={cropZoom}
                                onChange={(e) =>
                                  handleCropZoomChange(parseFloat(e.target.value))
                                }
                                className={styles.cropZoomSlider}
                                aria-label="Zoom de encuadre"
                              />
                              <button
                                type="button"
                                className={styles.cropIconBtn}
                                onClick={() =>
                                  handleCropZoomChange(Math.min(2.5, cropZoom + 0.1))
                                }
                                title="Acercar"
                              >
                                <ZoomIn size={15} />
                              </button>
                            </div>

                            <div className={styles.cropPresetsRow}>
                              <button
                                type="button"
                                className={`${styles.cropPresetBtn} ${
                                  Math.abs(cropZoom - 1) < 0.03 ? styles.cropPresetBtnActive : ""
                                }`}
                                onClick={() => {
                                  setCropZoom(1);
                                  setCropPan({ x: 0, y: 0 });
                                }}
                              >
                                Llenar 4:3
                              </button>
                              {activeCropGeometry.fitZoom < 0.98 && (
                                <button
                                  type="button"
                                  className={`${styles.cropPresetBtn} ${
                                    Math.abs(cropZoom - activeCropGeometry.fitZoom) < 0.03
                                      ? styles.cropPresetBtnActive
                                      : ""
                                  }`}
                                  onClick={() => {
                                    setCropZoom(activeCropGeometry.fitZoom);
                                    setCropPan({ x: 0, y: 0 });
                                  }}
                                >
                                  Encajar sin recortar
                                </button>
                              )}
                              <button
                                type="button"
                                className={styles.cropPresetBtn}
                                onClick={() => setCropPan({ x: 0, y: 0 })}
                              >
                                <RotateCcw size={12} /> Centrar
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Right Column: Live Card Preview as seen on Public Menu */}
                        <div className={styles.cropperPreviewCol}>
                          <span className={styles.cropperStageTitle}>
                            Vista previa en el Catálogo
                          </span>
                          <div className={styles.liveCardPreview}>
                            <div className={styles.liveCardImageBox}>
                              {(activeCropGeometry.wRel < 0.999 ||
                                activeCropGeometry.hRel < 0.999) && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={cropDraft.srcUrl}
                                  alt=""
                                  aria-hidden="true"
                                  className={styles.cropAmbientBg}
                                  draggable={false}
                                />
                              )}
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={cropDraft.srcUrl}
                                alt="Vista previa en tarjeta"
                                className={styles.cropStageImg}
                                draggable={false}
                                style={{
                                  width: `${activeCropGeometry.wRel * 100}%`,
                                  height: `${activeCropGeometry.hRel * 100}%`,
                                  left: `${activeCropGeometry.leftPct}%`,
                                  top: `${activeCropGeometry.topPct}%`,
                                }}
                              />
                            </div>
                            <div className={styles.liveCardBody}>
                              <span className={styles.liveCardTitle}>
                                {name.trim() || "Nombre del artículo"}
                              </span>
                              <span className={styles.liveCardDesc}>
                                {description.trim() ||
                                  "Así verán tus clientes el artículo y su encuadre en el catálogo."}
                              </span>
                              <span className={styles.liveCardPrice}>
                                {formatCOPInput(priceValue, "$ ") || "$ 25.000"}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className={styles.cropperActionsFooter}>
                        <Button
                          variant="outline"
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploading}
                        >
                          <Upload size={15} /> Elegir otra foto
                        </Button>
                        <div className={styles.cropperRightBtns}>
                          <Button
                            variant="ghost"
                            type="button"
                            onClick={() => setCropDraft(null)}
                            disabled={isUploading}
                          >
                            Cancelar
                          </Button>
                          <Button
                            type="button"
                            onClick={handleConfirmCropAndUpload}
                            disabled={isUploading}
                          >
                            {isUploading ? (
                              <>
                                <Loader2 size={15} className={styles.spin} /> Subiendo...
                              </>
                            ) : (
                              <>
                                <Check size={15} /> Aplicar encuadre y subir
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : imageUrl ? (
                    <div className={styles.uploadedCardPreviewRow}>
                      <div className={styles.imagePreview}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={imageUrl} alt="Vista previa 4:3" />
                      </div>
                      <div className={styles.uploadedCardActions}>
                        <span className={styles.uploadedHintText}>
                          La imagen está ajustada a la proporción <strong>4:3</strong> que ven los usuarios en las tarjetas y el detalle de tu catálogo.
                        </span>
                        <div className={styles.uploadedButtonsRow}>
                          <Button
                            variant="outline"
                            type="button"
                            onClick={() => {
                              const source = rawSourceImage?.srcUrl || imageUrl;
                              const fname = rawSourceImage?.fileName || "plato.jpg";
                              openFramerWithSource(source, fname);
                            }}
                          >
                            <Crop size={15} /> Ajustar encuadre
                          </Button>
                          <Button
                            variant="outline"
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                          >
                            <Upload size={15} /> Cambiar foto
                          </Button>
                          <Button
                            variant="ghost"
                            type="button"
                            onClick={() => {
                              setImageUrl("");
                              setRawSourceImage(null);
                            }}
                          >
                            <Trash2 size={15} /> Quitar
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={styles.uploadBox}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {isUploading ? (
                        <Loader2 className={styles.spin} />
                      ) : (
                        <Upload color="#64748b" />
                      )}
                      <span>
                        {isUploading
                          ? "Subiendo..."
                          : "Clic para subir foto y ajustar encuadre (4:3)"}
                      </span>
                    </div>
                  )}

                  <input
                    type="file"
                    ref={fileInputRef}
                    hidden
                    accept="image/*"
                    onChange={handleImageUpload}
                  />
                </div>

                {/* Additional Multi-Image Gallery */}
                <div className={styles.field} style={{ gridColumn: "1 / -1" }}>
                  <div className={styles.imageFieldHeader}>
                    <label>Galería adicional (máximo {MAX_PRODUCT_IMAGES} fotos en total)</label>
                    <Button
                      variant="outline"
                      type="button"
                      size="sm"
                      disabled={isUploadingExtra || galleryImages.length >= MAX_PRODUCT_IMAGES}
                      onClick={() => galleryFileInputRef.current?.click()}
                    >
                      {isUploadingExtra ? (
                        <Loader2 size={14} className={styles.spin} />
                      ) : (
                        <Plus size={14} />
                      )}{" "}
                      Agregar foto
                    </Button>
                    <input
                      type="file"
                      ref={galleryFileInputRef}
                      hidden
                      accept="image/*"
                      onChange={handleExtraGalleryUpload}
                    />
                  </div>

                  {galleryImages.length > 0 && (
                    <div className={styles.galleryGrid}>
                      {galleryImages.map((url, idx) => {
                        const isPrimary = url === imageUrl || (idx === 0 && !imageUrl);
                        return (
                          <div key={`${url}-${idx}`} className={styles.galleryCard}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt={`Foto ${idx + 1}`} className={styles.galleryThumb} />
                            <div className={styles.galleryCardActions}>
                              <button
                                type="button"
                                className={styles.galleryPrimaryBtn}
                                onClick={() => handleSetPrimaryPhoto(url)}
                                title="Marcar como foto principal"
                              >
                                <Star
                                  size={12}
                                  fill={isPrimary ? "#0F3D24" : "none"}
                                  style={{ display: "inline", marginRight: 3 }}
                                />
                                {isPrimary ? "Principal" : "Usar"}
                              </button>
                              <button
                                type="button"
                                className={styles.iconBtnDanger}
                                onClick={() => handleRemoveGalleryPhoto(url)}
                                title="Quitar foto"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "details" && (
              <div className={styles.modifiersSection}>
                <p className={styles.modSubtitle} style={{ marginBottom: 10 }}>
                  Agrega bloques de recomendaciones para la página E-Commerce del producto (cuidados, lavado, guía de medidas, materiales).
                </p>

                <div className={styles.recPresetsRow}>
                  <button
                    type="button"
                    className={styles.recPresetBtn}
                    onClick={() => addRecommendationPreset("care")}
                  >
                    <Sparkles size={14} /> + Cuidados / Lavado
                  </button>
                  <button
                    type="button"
                    className={styles.recPresetBtn}
                    onClick={() => addRecommendationPreset("size_guide")}
                  >
                    <Ruler size={14} /> + Guía de medidas
                  </button>
                  <button
                    type="button"
                    className={styles.recPresetBtn}
                    onClick={() => addRecommendationPreset("materials")}
                  >
                    <ShieldCheck size={14} /> + Materiales
                  </button>
                  <button
                    type="button"
                    className={styles.recPresetBtn}
                    onClick={() => addRecommendationPreset("custom")}
                  >
                    <Tag size={14} /> + Bloque personalizado
                  </button>
                </div>

                {recommendations.length === 0 ? (
                  <div className={styles.emptyModifiers}>
                    <p>Aún no has agregado recomendaciones ni guía de medidas a este producto.</p>
                  </div>
                ) : (
                  <div className={styles.groupsList}>
                    {recommendations.map((rec) => (
                      <div key={rec.id} className={styles.recEditorCard}>
                        <div className={styles.recEditorTop}>
                          <Input
                            value={rec.title}
                            onChange={(e) =>
                              updateRecommendation(rec.id, { title: e.target.value })
                            }
                            placeholder="Título del bloque"
                            style={{ flex: 1 }}
                          />
                          <button
                            type="button"
                            className={styles.iconBtnDanger}
                            onClick={() => removeRecommendation(rec.id)}
                            title="Eliminar bloque"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        <textarea
                          className={styles.textarea}
                          rows={3}
                          value={rec.content}
                          onChange={(e) =>
                            updateRecommendation(rec.id, { content: e.target.value })
                          }
                          placeholder="Escribe las instrucciones o recomendaciones..."
                        />

                        {rec.type === "size_guide" && (
                          <div className={styles.sizeTableEditor}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <strong style={{ fontSize: 12.5 }}>Tabla de tallas / medidas</strong>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  const cols = rec.columns ?? ["S", "M", "L"];
                                  const nextRows = [
                                    ...(rec.rows ?? []),
                                    { label: "Nueva medida", values: cols.map(() => "") },
                                  ];
                                  updateRecommendation(rec.id, { columns: cols, rows: nextRows });
                                }}
                              >
                                <Plus size={13} /> Fila
                              </Button>
                            </div>
                            {(rec.columns ?? []).length > 0 && (
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                <span style={{ fontSize: 11.5, color: "#64748B", alignSelf: "center" }}>
                                  Tallas/Columnas:
                                </span>
                                {(rec.columns ?? []).map((col, cIdx) => (
                                  <Input
                                    key={cIdx}
                                    value={col}
                                    onChange={(e) => {
                                      const nextCols = [...(rec.columns ?? [])];
                                      nextCols[cIdx] = e.target.value;
                                      updateRecommendation(rec.id, { columns: nextCols });
                                    }}
                                    style={{ width: 64 }}
                                  />
                                ))}
                              </div>
                            )}
                            {(rec.rows ?? []).map((row, rIdx) => (
                              <div
                                key={rIdx}
                                className={styles.sizeTableRow}
                                style={{
                                  gridTemplateColumns: `1.2fr repeat(${(rec.columns ?? []).length}, 1fr) auto`,
                                }}
                              >
                                <Input
                                  value={row.label}
                                  placeholder="Medida"
                                  onChange={(e) => {
                                    const nextRows = [...(rec.rows ?? [])];
                                    nextRows[rIdx] = { ...row, label: e.target.value };
                                    updateRecommendation(rec.id, { rows: nextRows });
                                  }}
                                />
                                {(rec.columns ?? []).map((_, cIdx) => (
                                  <Input
                                    key={cIdx}
                                    value={row.values[cIdx] ?? ""}
                                    placeholder="-"
                                    onChange={(e) => {
                                      const nextRows = [...(rec.rows ?? [])];
                                      const nextVals = [...row.values];
                                      nextVals[cIdx] = e.target.value;
                                      nextRows[rIdx] = { ...row, values: nextVals };
                                      updateRecommendation(rec.id, { rows: nextRows });
                                    }}
                                  />
                                ))}
                                <button
                                  type="button"
                                  className={styles.iconBtnDanger}
                                  onClick={() => {
                                    const nextRows = (rec.rows ?? []).filter((_, idx) => idx !== rIdx);
                                    updateRecommendation(rec.id, { rows: nextRows });
                                  }}
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          <label
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              padding: "6px 12px",
                              borderRadius: 8,
                              border: "1px dashed #CBD5E1",
                              background: "#F8FAFC",
                              fontSize: 12.5,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            {uploadingGuideRecId === rec.id ? (
                              <Loader2 size={14} className={styles.spin} />
                            ) : (
                              <Upload size={14} />
                            )}
                            <span>{rec.imageUrl ? "Cambiar imagen de guía" : "Subir imagen (opcional)"}</span>
                            <input
                              type="file"
                              hidden
                              accept="image/*"
                              onChange={(e) => handleGuideImageUpload(rec.id, e)}
                            />
                          </label>
                          {rec.imageUrl && (
                            <button
                              type="button"
                              className={styles.iconBtnDanger}
                              onClick={() => updateRecommendation(rec.id, { imageUrl: null })}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "modifiers" && (
              <div className={styles.modifiersSection}>
                {/* Minimalist single-line toolbar */}
                <div className={styles.modToolbar}>
                  <div className={styles.modToolbarLeft}>
                    <p className={styles.modSubtitle}>
                      Agrega grupos de opciones para este artículo.
                    </p>
                  </div>
                  <div className={styles.modToolbarActions}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsReusableWindowOpen(true);
                        setIsWindowMinimized(false);
                      }}
                      className={`${styles.reusableWindowTrigger} ${
                        isReusableWindowOpen
                          ? styles.reusableWindowTriggerActive
                          : ""
                      }`}
                    >
                      <Bookmark size={14} /> Grupos Reutilizables (
                      {reusableGroups.length})
                    </button>
                    <Button
                      variant="outline"
                      onClick={addManualModifierGroup}
                      type="button"
                    >
                      <Plus size={15} /> Grupo Manual
                    </Button>
                  </div>
                </div>

                {modifierGroups.length === 0 ? (
                  <div className={styles.emptyModifiers}>
                    <p>Sin opciones adicionales en este artículo.</p>
                    <div className={styles.addGroupButtonsRow}>
                      <Button
                        onClick={() => {
                          setIsReusableWindowOpen(true);
                          setIsWindowMinimized(false);
                        }}
                        type="button"
                      >
                        <Bookmark size={15} /> Usar / Crear Reutilizable
                      </Button>
                      <Button
                        variant="outline"
                        onClick={addManualModifierGroup}
                        type="button"
                      >
                        <Plus size={15} /> Agregar Manual
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className={styles.groupsList}>
                    {modifierGroups.map((group) => {
                      const matchedReusable = reusableGroups.find(
                        (r) =>
                          r.name.trim().toLowerCase() ===
                            group.name.trim().toLowerCase() &&
                          group.name.trim().length > 0
                      );
                      const isSavedReusable = Boolean(group.saveAsReusable);

                      if (isSavedReusable) {
                        return (
                          <div
                            key={group.id}
                            className={`${styles.groupCard} ${styles.reusableReadOnlyCard}`}
                          >
                            <div className={styles.reusableCardTopRow}>
                              <div className={styles.reusableCardTitleBlock}>
                                <div className={styles.reusableCardTitleLine}>
                                  <span className={styles.reusableCardTitle}>
                                    {group.name}
                                  </span>
                                  <span className={styles.reusableBadge}>
                                    <Bookmark size={11} /> Grupo Reutilizable
                                  </span>
                                </div>
                                <span className={styles.reusableCardMeta}>
                                  {group.isRequired ? "Obligatorio" : "Opcional"}{" "}
                                  · Mín: {group.minSelections} · Máx:{" "}
                                  {group.maxSelections} · {group.options.length}{" "}
                                  {group.options.length === 1
                                    ? "opción"
                                    : "opciones"}
                                </span>
                              </div>

                              <div className={styles.reusableListActions}>
                                <button
                                  type="button"
                                  className={styles.reusableEditLinkBtn}
                                  onClick={() => {
                                    const target = matchedReusable || group;
                                    setIsReusableWindowOpen(true);
                                    setIsWindowMinimized(false);
                                    setEditingReusable({
                                      ...target,
                                      previousName: target.name,
                                      options: target.options.map((o) => ({
                                        ...o,
                                      })),
                                    });
                                  }}
                                  title="Editar en el apartado de Acompañantes Reutilizables"
                                >
                                  <Pencil size={13} /> Editar en Acompañantes
                                </button>
                                <button
                                  className={styles.iconBtnDanger}
                                  onClick={() => deleteGroup(group.id)}
                                  title="Quitar opción de este artículo"
                                  type="button"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>

                            <div className={styles.reusableOptionsGrid}>
                              {group.options.map((opt) => (
                                <div
                                  key={opt.id}
                                  className={styles.reusableOptionPill}
                                >
                                  <span
                                    className={styles.reusableOptionPillName}
                                  >
                                    {opt.name}
                                  </span>
                                  <span
                                    className={styles.reusableOptionPillPrice}
                                  >
                                    {opt.priceExtra > 0
                                      ? formatCOPInput(opt.priceExtra, "+ $ ")
                                      : "Gratis"}
                                  </span>
                                </div>
                              ))}
                            </div>

                            <p className={styles.reusableLockedNotice}>
                              Los grupos reutilizables solo se modifican desde el
                              apartado de Acompañantes para actualizar todos los
                              artículos por igual.
                            </p>
                          </div>
                        );
                      }

                      return (
                        <div key={group.id} className={styles.groupCard}>
                          <div className={styles.groupHeader}>
                            <div className={styles.groupHeaderRow}>
                              <Input
                                value={group.name}
                                onChange={(e) =>
                                  updateGroup(group.id, "name", e.target.value)
                                }
                                placeholder="Nombre del grupo manual (Ej. Término de la carne)"
                                style={{ flex: 1 }}
                              />
                              <button
                                type="button"
                                className={styles.iconBtn}
                                onClick={() => handleBookmarkGroup(group)}
                                disabled={savingReusableId === group.id}
                                title="Guardar como acompañante reutilizable"
                              >
                                {savingReusableId === group.id ? (
                                  <Loader2 size={16} className={styles.spin} />
                                ) : (
                                  <Bookmark size={16} />
                                )}
                              </button>
                              <button
                                className={styles.iconBtnDanger}
                                onClick={() => deleteGroup(group.id)}
                                title="Quitar grupo del artículo"
                                type="button"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>

                            <div className={styles.groupSettingsRow}>
                              <label className={styles.checkboxLabel}>
                                <input
                                  type="checkbox"
                                  checked={group.isRequired}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    updateGroup(
                                      group.id,
                                      "isRequired",
                                      checked
                                    );
                                    if (checked && group.minSelections === 0) {
                                      updateGroup(
                                        group.id,
                                        "minSelections",
                                        1
                                      );
                                    }
                                  }}
                                />
                                Obligatorio
                              </label>
                              <label className={styles.numberLabel}>
                                Mín
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="0"
                                  value={getDraftValue(
                                    group.id,
                                    "minSelections",
                                    group.minSelections
                                  )}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onChange={(e) =>
                                    handleSelectionChange(
                                      group.id,
                                      "minSelections",
                                      e.target.value
                                    )
                                  }
                                  onBlur={() =>
                                    handleSelectionBlur(
                                      group.id,
                                      "minSelections"
                                    )
                                  }
                                  style={{ width: "58px" }}
                                />
                              </label>
                              <label className={styles.numberLabel}>
                                Máx
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="1"
                                  value={getDraftValue(
                                    group.id,
                                    "maxSelections",
                                    group.maxSelections
                                  )}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onChange={(e) =>
                                    handleSelectionChange(
                                      group.id,
                                      "maxSelections",
                                      e.target.value
                                    )
                                  }
                                  onBlur={() =>
                                    handleSelectionBlur(
                                      group.id,
                                      "maxSelections"
                                    )
                                  }
                                  style={{ width: "58px" }}
                                />
                              </label>
                            </div>
                          </div>

                          <div className={styles.optionsList}>
                            {group.options.map((opt, oIdx) => (
                              <div key={opt.id} className={styles.optionRow}>
                                <Input
                                  value={opt.name}
                                  onChange={(e) =>
                                    updateOption(
                                      group.id,
                                      opt.id,
                                      "name",
                                      e.target.value
                                    )
                                  }
                                  placeholder={`Opción ${oIdx + 1} (Ej. Término 3/4)`}
                                  style={{ flex: 1 }}
                                />
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  value={formatCOPInput(opt.priceExtra, "+ $ ")}
                                  onChange={(e) =>
                                    updateOption(
                                      group.id,
                                      opt.id,
                                      "priceExtra",
                                      parseCOPInput(e.target.value)
                                    )
                                  }
                                  placeholder="+ $ 0 (Gratis)"
                                  style={{ width: "140px" }}
                                />
                                <button
                                  className={styles.iconBtnDanger}
                                  onClick={() => deleteOption(group.id, opt.id)}
                                  type="button"
                                  title="Eliminar opción"
                                >
                                  <X size={16} />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              className={styles.addOptionLink}
                              onClick={() => addOption(group.id)}
                            >
                              <Plus size={14} /> Añadir opción
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className={styles.footer}>
            <Button
              variant="outline"
              onClick={onClose}
              disabled={isPending}
              type="button"
            >
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={isPending} type="button">
              {isPending && <Loader2 size={16} className={styles.spin} />}{" "}
              Guardar Artículo
            </Button>
          </div>
        </div>
      </Modal>

      {/* Secondary Draggable Window for Reusable Modifier Groups */}
      {isReusableWindowOpen && (
        <div
          className={styles.floatingWindow}
          style={{
            left: `${windowPos.x}px`,
            top: `${windowPos.y}px`,
          }}
        >
          <div
            className={styles.floatingWindowHeader}
            onMouseDown={startDraggingWindow}
          >
            <div className={styles.floatingWindowTitleGroup}>
              {editingReusable ? (
                <button
                  type="button"
                  className={styles.floatingWindowControlBtn}
                  onClick={() => setEditingReusable(null)}
                  title="Volver a la lista"
                >
                  <ArrowLeft size={14} />
                </button>
              ) : (
                <GripHorizontal size={15} color="#94a3b8" />
              )}
              <span>
                {editingReusable
                  ? editingReusable.name
                    ? `Editar: ${editingReusable.name}`
                    : "Nuevo Grupo Reutilizable"
                  : "Grupos Reutilizables"}
              </span>
            </div>
            <div className={styles.floatingWindowControls}>
              <button
                type="button"
                className={styles.floatingWindowControlBtn}
                onClick={() => setIsWindowMinimized(!isWindowMinimized)}
                title={isWindowMinimized ? "Expandir" : "Minimizar"}
              >
                {isWindowMinimized ? (
                  <Maximize2 size={13} />
                ) : (
                  <Minus size={14} />
                )}
              </button>
              <button
                type="button"
                className={styles.floatingWindowControlBtn}
                onClick={() => {
                  setIsReusableWindowOpen(false);
                  setEditingReusable(null);
                }}
                title="Cerrar ventana"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {!isWindowMinimized && (
            <>
              <div className={styles.floatingWindowBody}>
                {!editingReusable ? (
                  reusableGroups.length === 0 ? (
                    <div
                      style={{
                        textAlign: "center",
                        padding: "24px 12px",
                        color: "#64748b",
                        fontSize: "13px",
                      }}
                    >
                      Aún no tienes grupos reutilizables (ej. Bebidas).
                    </div>
                  ) : (
                    reusableGroups.map((tpl) => {
                      const isAdded = modifierGroups.some(
                        (g) =>
                          g.name.trim().toLowerCase() ===
                          tpl.name.trim().toLowerCase()
                      );
                      return (
                        <div key={tpl.id} className={styles.reusableListRow}>
                          <div className={styles.reusableListInfo}>
                            <span className={styles.reusableListName}>
                              {tpl.name}
                            </span>
                            <span className={styles.reusableListSub}>
                              {tpl.options.length}{" "}
                              {tpl.options.length === 1 ? "opción" : "opciones"}{" "}
                              · {tpl.isRequired ? "Obligatorio" : "Opcional"}
                            </span>
                          </div>
                          <div className={styles.reusableListActions}>
                            <button
                              type="button"
                              disabled={isAdded}
                              onClick={() => applyReusableGroup(tpl)}
                              className={`${styles.useGroupBtn} ${
                                isAdded ? styles.useGroupBtnAdded : ""
                              }`}
                            >
                              {isAdded ? (
                                <>
                                  <Check size={12} /> En artículo
                                </>
                              ) : (
                                <>
                                  <Plus size={12} /> Usar
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              onClick={() =>
                                setEditingReusable({
                                  ...tpl,
                                  previousName: tpl.name,
                                  options: tpl.options.map((o) => ({ ...o })),
                                })
                              }
                              title="Editar grupo"
                            >
                              <Pencil size={14} />
                            </button>
                            {!tpl.id.startsWith("derived-") &&
                              onDeleteReusableGroup && (
                                <button
                                  type="button"
                                  className={styles.iconBtnDanger}
                                  onClick={() =>
                                    handleDeleteReusableTemplate(tpl)
                                  }
                                  title="Eliminar de la biblioteca"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                          </div>
                        </div>
                      );
                    })
                  )
                ) : (
                  /* Minimalist Form inside Floating Window */
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                    }}
                  >
                    <Input
                      value={editingReusable.name}
                      onChange={(e) =>
                        setEditingReusable({
                          ...editingReusable,
                          name: e.target.value,
                        })
                      }
                      placeholder="Nombre (Ej. Bebidas)"
                    />
                    <div className={styles.groupSettingsRow}>
                      <label className={styles.checkboxLabel}>
                        <input
                          type="checkbox"
                          checked={editingReusable.isRequired}
                          onChange={(e) =>
                            setEditingReusable({
                              ...editingReusable,
                              isRequired: e.target.checked,
                              minSelections:
                                e.target.checked &&
                                editingReusable.minSelections === 0
                                  ? 1
                                  : editingReusable.minSelections,
                            })
                          }
                        />
                        Obligatorio
                      </label>
                      <label className={styles.numberLabel}>
                        Mín
                        <Input
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={
                            editingReusable.minSelections === 0
                              ? ""
                              : String(editingReusable.minSelections)
                          }
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const d = e.target.value.replace(/\D/g, "");
                            setEditingReusable({
                              ...editingReusable,
                              minSelections: d ? parseInt(d, 10) : 0,
                            });
                          }}
                          style={{ width: "54px" }}
                        />
                      </label>
                      <label className={styles.numberLabel}>
                        Máx
                        <Input
                          type="text"
                          inputMode="numeric"
                          placeholder="1"
                          value={String(editingReusable.maxSelections)}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const d = e.target.value.replace(/\D/g, "");
                            setEditingReusable({
                              ...editingReusable,
                              maxSelections: d ? parseInt(d, 10) : 1,
                            });
                          }}
                          style={{ width: "54px" }}
                        />
                      </label>
                    </div>

                    <div className={styles.optionsList}>
                      {editingReusable.options.map((opt, idx) => (
                        <div key={opt.id} className={styles.optionRow}>
                          <Input
                            value={opt.name}
                            onChange={(e) =>
                              setEditingReusable({
                                ...editingReusable,
                                options: editingReusable.options.map((o) =>
                                  o.id === opt.id
                                    ? { ...o, name: e.target.value }
                                    : o
                                ),
                              })
                            }
                            placeholder={`Opción ${idx + 1} (Ej. Coca-Cola)`}
                            style={{ flex: 1 }}
                          />
                          <Input
                            type="text"
                            inputMode="numeric"
                            value={formatCOPInput(opt.priceExtra, "+ $ ")}
                            onChange={(e) =>
                              setEditingReusable({
                                ...editingReusable,
                                options: editingReusable.options.map((o) =>
                                  o.id === opt.id
                                    ? {
                                        ...o,
                                        priceExtra: parseCOPInput(
                                          e.target.value
                                        ),
                                      }
                                    : o
                                ),
                              })
                            }
                            placeholder="+ $ 0 (Gratis)"
                            style={{ width: "125px" }}
                          />
                          <button
                            type="button"
                            className={styles.iconBtnDanger}
                            onClick={() =>
                              setEditingReusable({
                                ...editingReusable,
                                options: editingReusable.options.filter(
                                  (o) => o.id !== opt.id
                                ),
                              })
                            }
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className={styles.addOptionLink}
                        onClick={() =>
                          setEditingReusable({
                            ...editingReusable,
                            options: [
                              ...editingReusable.options,
                              {
                                id: `temp-ropt-${Date.now()}-${Math.random()
                                  .toString(36)
                                  .slice(2, 5)}`,
                                name: "",
                                priceExtra: 0,
                                isAvailable: true,
                              },
                            ],
                          })
                        }
                      >
                        <Plus size={14} /> Añadir opción
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className={styles.floatingWindowFooter}>
                {!editingReusable ? (
                  <Button
                    onClick={startNewReusableInWindow}
                    type="button"
                    style={{ width: "100%" }}
                  >
                    <Plus size={15} /> Nuevo Grupo Reutilizable
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => handleSaveReusableFromWindow(false)}
                      disabled={isSavingWindowGroup}
                      type="button"
                    >
                      Guardar
                    </Button>
                    <Button
                      onClick={() => handleSaveReusableFromWindow(true)}
                      disabled={isSavingWindowGroup}
                      type="button"
                    >
                      {isSavingWindowGroup && (
                        <Loader2 size={14} className={styles.spin} />
                      )}{" "}
                      Guardar y usar en artículo
                    </Button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}


