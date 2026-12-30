"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  LayoutTemplate,
  Sparkles,
  Palette,
  Eye,
  SlidersHorizontal,
  EyeOff,
  Upload,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  Loader2,
  RotateCcw,
  Save,
  Megaphone,
  Lock,
  ShoppingBag,
  ExternalLink,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import {
  getTemplateById,
  LUMA_TEMPLATES,
  resolveStoredTemplateParams,
  type TemplateDefinition,
} from "@/lib/templates/registry";
import {
  ALLOW_DASHBOARD_SECTION_EDITING,
  DEFAULT_HERO_CONFIG,
  type HeroCtaType,
  type HeroLayout,
  type LandingPayload,
  type LandingSlide,
  type PaymentMethodDefinition,
  type TemplateParamValue,
  type ThemeConfig,
} from "@/lib/types/landing";
import { TemplateSectionFields } from "./TemplateParamsPanel";
import {
  CategoryCoversPanel,
  type LandingCategoryItem,
} from "./CategoryCoversPanel";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import {
  areLandingPayloadsEqual,
  diffLandingChanges,
} from "@/lib/storefront/core/landing-diff";
import { compressImageForUpload } from "@/lib/client-image";
import { uploadImageAction } from "@/app/actions/storage";
import {
  discardLandingDraftAction,
  publishLandingAction,
  saveLandingDraftAction,
} from "@/app/actions/landing";
import styles from "./MobileLandingEditor.module.css";

export type EditorTab =
  | "template"
  | "appearance"
  | "hero"
  | "catalog"
  | "popup";

interface MobileLandingEditorProps {
  tenantSlug: string;
  businessName: string;
  city?: string | null;
  logoUrl: string | null;
  whatsappUrl?: string;
  initialPayload: LandingPayload;
  initialPublishedPayload?: LandingPayload | null;
  initialHasDraft: boolean;
  initialTab?: EditorTab;
  templatePreviewImages?: Record<string, string>;
  disabledTemplateIds?: string[];
  initialCategories?: LandingCategoryItem[];
  availablePaymentMethods?: PaymentMethodDefinition[];
}

const PRESET_COLORS = [
  "#0F3D24",
  "#F25C19",
  "#9F3A52",
  "#4F46E5",
  "#0D9488",
  "#0F172A",
  "#DB2777",
  "#2563EB",
];

function TemplateWireframe({ tpl }: { tpl: TemplateDefinition }) {
  const accent = tpl.previewAccent;
  const isWarm = tpl.surfaceTone === "warm" || tpl.surfaceTone === "soft";
  return (
    <div
      className={styles.templateWireframe}
      style={{ background: isWarm ? "#FAF6F0" : "#FFFFFF" }}
    >
      <div
        className={styles.wireframeHeader}
        style={{ background: "rgba(17, 21, 18, 0.05)" }}
      >
        <div style={{ width: 22, height: 6, borderRadius: 4, background: accent }} />
        <div style={{ width: 16, height: 6, borderRadius: 4, background: "#CBD5E1" }} />
      </div>
      <div
        className={styles.wireframeHero}
        style={{
          height: tpl.id === "editorial-clean" ? 56 : 44,
          background:
            tpl.id === "local-warm"
              ? "#FFFFFF"
              : `linear-gradient(135deg, ${accent} 0%, #111512 100%)`,
          border: tpl.id === "local-warm" ? "1px solid #E5DDD0" : "none",
        }}
      >
        <div
          style={{
            width: "55%",
            height: 6,
            borderRadius: 4,
            background: tpl.id === "local-warm" ? accent : "#FFFFFF",
          }}
        />
        <div
          style={{
            width: "35%",
            height: 5,
            borderRadius: 4,
            background: tpl.id === "local-warm" ? "#CBD5E1" : "rgba(255,255,255,0.6)",
          }}
        />
      </div>
      <div
        className={styles.wireframeGrid}
        style={{
          gridTemplateColumns:
            tpl.id === "local-warm"
              ? "1fr"
              : tpl.id === "boutique-minimal"
              ? "1fr 1fr"
              : "1fr 1fr 1fr",
        }}
      >
        <div className={styles.wireframeCard} />
        <div className={styles.wireframeCard} />
        {tpl.id !== "local-warm" && tpl.id !== "boutique-minimal" && (
          <div className={styles.wireframeCard} />
        )}
      </div>
    </div>
  );
}

export function MobileLandingEditor({
  tenantSlug,
  businessName,
  city,
  initialPayload,
  initialPublishedPayload = null,
  initialHasDraft,
  initialTab = "template",
  templatePreviewImages = {},
  disabledTemplateIds = [],
  initialCategories = [],
}: MobileLandingEditorProps) {
  const [payload, setPayload] = useState<LandingPayload>(initialPayload);
  const [debouncedPayload, setDebouncedPayload] = useState<LandingPayload>(initialPayload);
  const [previewRev, setPreviewRev] = useState(0);
  const [categories, setCategories] = useState<LandingCategoryItem[]>(initialCategories);
  const [savedSnapshot, setSavedSnapshot] = useState<LandingPayload>(initialPayload);
  const [publishedSnapshot, setPublishedSnapshot] = useState<LandingPayload | null>(
    initialPublishedPayload
  );
  const [hasDraft, setHasDraft] = useState(initialHasDraft);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [activeTab, setActiveTab] = useState<EditorTab>(initialTab);
  const [mobileMode, setMobileMode] = useState<"edit" | "preview">("edit");
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [failedPreviews, setFailedPreviews] = useState<Record<string, boolean>>({});
  const [isUploadingHero, setIsUploadingHero] = useState(false);
  const [isUploadingSlide, setIsUploadingSlide] = useState(false);
  const [isUploadingPopup, setIsUploadingPopup] = useState(false);
  const [isPending, startTransition] = useTransition();

  const heroFileRef = useRef<HTMLInputElement>(null);
  const slideFileRef = useRef<HTMLInputElement>(null);
  const popupFileRef = useRef<HTMLInputElement>(null);

  const previewVisible = showLivePreview || mobileMode === "preview";

  useEffect(() => {
    if (!previewVisible) return;
    const timer = window.setTimeout(() => {
      setDebouncedPayload(payload);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [payload, previewVisible]);

  const activeTemplate = getTemplateById(payload.templateId);
  const caps = activeTemplate.capabilities;
  const slidesSupport = activeTemplate.slidesSupport ?? {
    title: true,
    subtitle: true,
    mode: "standalone" as const,
  };

  const resolvedTemplateParams = resolveStoredTemplateParams(
    payload.templateId,
    payload.themeConfig
  );

  const motionFields = activeTemplate.paramSchema.filter(
    (field) =>
      field.section === "appearance" &&
      (field.key === "motionLevel" || field.key === "ambientEffect")
  );
  const appearanceFields = activeTemplate.paramSchema.filter(
    (field) => field.section === "appearance" &&
      !(field.key === "palette" && activeTemplate.themes) &&
      !motionFields.includes(field)
  );
  const headerFields = activeTemplate.paramSchema.filter(
    (f) => f.section === "header"
  );
  const heroExtraFields = activeTemplate.paramSchema.filter(
    (f) => f.section === "hero"
  );
  const catalogFields = activeTemplate.paramSchema.filter(
    (f) => f.section === "catalog"
  );
  const productFields = activeTemplate.paramSchema.filter(
    (f) => f.section === "product"
  );
  const footerFields = activeTemplate.paramSchema.filter(
    (f) => f.section === "footer"
  );

  const hasHeroCoreFields =
    caps.heroBannerImage ||
    caps.heroHeadline ||
    caps.heroSubheadline ||
    caps.heroCta ||
    heroExtraFields.length > 0;

  const showCategoryCoversBlock =
    caps.categoryCovers &&
    (payload.templateId !== "urban-catalog" ||
      resolvedTemplateParams.showCategoryStrip !== false);

  const isDirty = !areLandingPayloadsEqual(payload, savedSnapshot);
  const hasPublishableChanges =
    publishedSnapshot === null || !areLandingPayloadsEqual(payload, publishedSnapshot);
  const pendingPublishChanges = showPublishConfirm
    ? diffLandingChanges(publishedSnapshot, payload)
    : [];

  const handleSelectTemplate = (tpl: TemplateDefinition) => {
    setPayload((prev) => {
      const currentParams = resolveStoredTemplateParams(
        prev.templateId,
        prev.themeConfig
      );
      const nextMap = {
        ...(prev.themeConfig.templateParamsById ?? {}),
        [prev.templateId]: currentParams,
      };
      const targetParams = resolveStoredTemplateParams(tpl.id, {
        templateParams: nextMap[tpl.id],
        templateParamsById: nextMap,
      });
      nextMap[tpl.id] = targetParams;

      const contentById = {
        ...(prev.themeConfig.templateContentById ?? {}),
        [prev.templateId]: {
          heroConfig: prev.heroConfig,
          slidesConfig: prev.slidesConfig,
        },
      };
      const targetContent = contentById[tpl.id];
      const presentationByTemplate = {
        ...(prev.themeConfig.presentationByTemplate ?? {}),
        [prev.templateId]: prev.themeConfig.presentationByTemplate?.[prev.templateId] ?? {
          primaryColor: prev.themeConfig.primaryColor,
          motionLevel: prev.themeConfig.motionLevel ?? "subtle",
          ambientEffect: prev.themeConfig.ambientEffect ?? "none",
        },
      };
      const targetPresentation = presentationByTemplate[tpl.id] ?? {
        primaryColor: tpl.previewAccent,
        motionLevel: "subtle" as const,
        ambientEffect: "none" as const,
      };
      presentationByTemplate[tpl.id] = targetPresentation;

      return {
        ...prev,
        templateId: tpl.id,
        heroConfig: targetContent?.heroConfig
          ? { ...targetContent.heroConfig, layout: tpl.heroLayout }
          : {
          ...DEFAULT_HERO_CONFIG,
          layout: tpl.heroLayout,
          headline: businessName || DEFAULT_HERO_CONFIG.headline,
          },
        slidesConfig: targetContent?.slidesConfig ?? [],
        themeConfig: {
          ...prev.themeConfig,
          primaryColor:
            targetPresentation.primaryColor,
          motionLevel: targetPresentation.motionLevel,
          ambientEffect: targetPresentation.ambientEffect,
          surfaceTone: tpl.surfaceTone,
          borderRadius: tpl.borderRadius,
          templateParams: targetParams,
          templateParamsById: nextMap,
          templateContentById: contentById,
          presentationByTemplate,
        },
      };
    });
    toast.success(`Diseño "${tpl.name}" seleccionado`);
  };

  const handleTemplateParamChange = (key: string, value: TemplateParamValue) => {
    setPayload((prev) => {
      const base = resolveStoredTemplateParams(prev.templateId, prev.themeConfig);
      const updated = { ...base, [key]: value };
      return {
        ...prev,
        themeConfig: {
          ...prev.themeConfig,
          templateParams: updated,
          templateParamsById: {
            ...(prev.themeConfig.templateParamsById ?? {}),
            [prev.templateId]: updated,
          },
        },
      };
    });
  };

  const handleHeroImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    e.target.value = "";

    setIsUploadingHero(true);
    try {
      const compressed = await compressImageForUpload(rawFile, { maxWidth: 2400, quality: 0.92 });
      const fd = new FormData();
      fd.append("file", compressed);

      const res = await uploadImageAction(fd, "landing-hero");
      if (res.error || !res.publicUrl) {
        toast.error(res.error || "Error al subir la imagen");
        return;
      }

      setPayload((prev) => ({
        ...prev,
        heroConfig: { ...prev.heroConfig, imageUrl: res.publicUrl! },
      }));
      toast.success("Imagen de portada actualizada");
    } finally {
      setIsUploadingHero(false);
    }
  };

  const handlePopupImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    e.target.value = "";

    setIsUploadingPopup(true);
    try {
      const compressed = await compressImageForUpload(rawFile, { maxWidth: 2000, quality: 0.92 });
      const fd = new FormData();
      fd.append("file", compressed);

      const res = await uploadImageAction(fd, "landing-popup");
      if (res.error || !res.publicUrl) {
        toast.error(res.error || "Error al subir la imagen del anuncio");
        return;
      }

      setPayload((prev) => ({
        ...prev,
        popupConfig: { ...prev.popupConfig, imageUrl: res.publicUrl!, enabled: true },
      }));
      toast.success("Imagen del anuncio subida");
    } finally {
      setIsUploadingPopup(false);
    }
  };

  const handleAddSlideUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    e.target.value = "";

    if (payload.slidesConfig.length >= 6) {
      toast.error("Máximo 6 imágenes permitidas en el carrusel");
      return;
    }

    setIsUploadingSlide(true);
    try {
      const compressed = await compressImageForUpload(rawFile, { maxWidth: 2400, quality: 0.92 });
      const fd = new FormData();
      fd.append("file", compressed);

      const res = await uploadImageAction(fd, "landing-slides");
      if (res.error || !res.publicUrl) {
        toast.error(res.error || "Error al subir la imagen");
        return;
      }

      const newSlide: LandingSlide = {
        id: crypto.randomUUID(),
        imageUrl: res.publicUrl,
        title: "",
        subtitle: "",
        ctaLabel: null,
        ctaUrl: null,
        isActive: true,
        sortOrder: payload.slidesConfig.length,
      };

      setPayload((prev) => ({
        ...prev,
        slidesConfig: [...prev.slidesConfig, newSlide],
      }));
      toast.success("Imagen agregada al carrusel");
    } finally {
      setIsUploadingSlide(false);
    }
  };

  const updateSlide = (id: string, patch: Partial<LandingSlide>) => {
    setPayload((prev) => ({
      ...prev,
      slidesConfig: prev.slidesConfig.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const moveSlide = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= payload.slidesConfig.length) return;

    const next = [...payload.slidesConfig];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);

    setPayload((prev) => ({
      ...prev,
      slidesConfig: next.map((s, idx) => ({ ...s, sortOrder: idx })),
    }));
  };

  const removeSlide = (id: string) => {
    setPayload((prev) => ({
      ...prev,
      slidesConfig: prev.slidesConfig
        .filter((s) => s.id !== id)
        .map((s, idx) => ({ ...s, sortOrder: idx })),
    }));
  };

  const handleSaveDraft = () => {
    startTransition(async () => {
      const res = await saveLandingDraftAction(payload);
      if (res.success) {
        setSavedSnapshot(payload);
        setHasDraft(true);
        setPreviewRev((r) => r + 1);
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    });
  };

  const handlePublish = () => {
    startTransition(async () => {
      const res = await publishLandingAction(payload);
      if (res.success) {
        setSavedSnapshot(payload);
        setPublishedSnapshot(payload);
        setHasDraft(false);
        setShowPublishConfirm(false);
        setPreviewRev((r) => r + 1);
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleToggleSection = (key: string) => {
    if (!ALLOW_DASHBOARD_SECTION_EDITING) return;
    setPayload((prev) => ({
      ...prev,
      sectionsConfig: prev.sectionsConfig.map((sec) =>
        sec.key === key ? { ...sec, isVisible: !sec.isVisible } : sec
      ),
    }));
  };

  const handleMoveSection = (index: number, delta: -1 | 1) => {
    if (!ALLOW_DASHBOARD_SECTION_EDITING) return;
    setPayload((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.sectionsConfig.length) return prev;
      const next = [...prev.sectionsConfig];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        sectionsConfig: next.map((s, idx) => ({ ...s, sortOrder: idx })),
      };
    });
  };

  const handleDiscard = () => {
    startTransition(async () => {
      if (hasDraft) {
        await discardLandingDraftAction();
      }
      setPayload(savedSnapshot);
      setDebouncedPayload(savedSnapshot);
      setHasDraft(false);
      setPreviewRev((r) => r + 1);
      toast.info("Cambios descartados");
    });
  };

  const previewSrc = `/preview/${encodeURIComponent(
    tenantSlug
  )}?draftState=${encodeURIComponent(JSON.stringify(debouncedPayload))}&rev=${previewRev}`;

  return (
    <div className={styles.page}>
      {/* Top Bar */}
      <div className={styles.topBar}>
        <div>
          <h1 className={styles.title}>Diseño de página</h1>
          <p className={styles.subtitle}>
            Personaliza la plantilla, apariencia, portada, catálogo y aviso de bienvenida de tu tienda.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`${styles.viewStoreBtn} ${styles.desktopPreviewToggle}`}
            onClick={() => {
              setDebouncedPayload(payload);
              setShowLivePreview((prev) => !prev);
            }}
          >
            {showLivePreview ? <EyeOff size={16} /> : <Eye size={16} />}
            <span>{showLivePreview ? "Ocultar vista previa" : "Vista previa en vivo"}</span>
          </button>
          <Link
            href={`/${tenantSlug}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.viewStoreBtn}
          >
            <ExternalLink size={15} />
            <span>Ver tienda</span>
          </Link>
        </div>
      </div>

      {/* Mobile-only Edit / Preview Switch */}
      <div className={styles.mobileModeSwitch}>
        <button
          type="button"
          className={`${styles.mobileModeBtn} ${
            mobileMode === "edit" ? styles["mobileModeBtn--active"] : ""
          }`}
          onClick={() => setMobileMode("edit")}
        >
          <SlidersHorizontal size={15} />
          <span>Editar</span>
        </button>
        <button
          type="button"
          className={`${styles.mobileModeBtn} ${
            mobileMode === "preview" ? styles["mobileModeBtn--active"] : ""
          }`}
          onClick={() => {
            setDebouncedPayload(payload);
            setMobileMode("preview");
            setShowLivePreview(true);
          }}
        >
          <Eye size={15} />
          <span>Vista previa</span>
        </button>
      </div>

      {/* Split Workspace: Editor (Left) + Sticky Live Preview (Right on Desktop) */}
      <div
        className={`${styles.workspace} ${
          showLivePreview ? styles["workspace--withPreview"] : ""
        }`}
      >
        {previewVisible && (
          <div
            className={`${styles.previewShell} ${
              mobileMode !== "preview" ? styles["previewShell--hiddenMobile"] : ""
            }`}
          >
            <div className={styles.previewBadgeRow}>
              <span className={styles.previewLabel}>
                Vista previa · {activeTemplate.name}
              </span>
              {(isDirty || hasDraft) && (
                <span className={styles.draftBadge}>
                  {isDirty ? "Sin guardar" : "Borrador"}
                </span>
              )}
            </div>
            <div className={styles.previewFrame}>
              <iframe
                src={previewSrc}
                title={`Vista previa de ${businessName}`}
                style={{
                  width: "100%",
                  height: 620,
                  border: "none",
                  borderRadius: 20,
                  background: "#FFFFFF",
                  display: "block",
                }}
              />
            </div>
          </div>
        )}

        <div
          className={`${styles.editorArea} ${
            mobileMode !== "edit" ? styles["editorArea--hiddenMobile"] : ""
          }`}
          style={{ display: "flex", flexDirection: "column", gap: 16 }}
        >
        {/* 5 Semantic Merchant-First Tabs */}
        <div className={styles.tabs} role="tablist" aria-label="Partes del diseño">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "template"}
            className={`${styles.tabBtn} ${
              activeTab === "template" ? styles["tabBtn--active"] : ""
            }`}
            onClick={() => setActiveTab("template")}
          >
            <LayoutTemplate size={17} />
            <span>Plantilla</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "appearance"}
            className={`${styles.tabBtn} ${
              activeTab === "appearance" ? styles["tabBtn--active"] : ""
            }`}
            onClick={() => setActiveTab("appearance")}
          >
            <Palette size={17} />
            <span>Colores</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "hero"}
            className={`${styles.tabBtn} ${
              activeTab === "hero" ? styles["tabBtn--active"] : ""
            }`}
            onClick={() => setActiveTab("hero")}
          >
            <Sparkles size={17} />
            <span>Portada</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "catalog"}
            className={`${styles.tabBtn} ${
              activeTab === "catalog" ? styles["tabBtn--active"] : ""
            }`}
            onClick={() => setActiveTab("catalog")}
          >
            <ShoppingBag size={17} />
            <span>Catálogo</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "popup"}
            className={`${styles.tabBtn} ${
              activeTab === "popup" ? styles["tabBtn--active"] : ""
            }`}
            onClick={() => setActiveTab("popup")}
          >
            <Megaphone size={17} />
            <span>Aviso</span>
          </button>
        </div>

        {/* 1. TAB: PLANTILLA */}
        {activeTab === "template" && (
          <div className={styles.panel}>
            <div>
              <h2 className={styles.panelTitle}>Elige tu plantilla</h2>
              <p className={styles.panelHint}>
                Puedes explorar distintos diseños sin perder tus textos ni ajustes guardados en cada plantilla.
              </p>
            </div>

            <div className={styles.templateGrid}>
              {LUMA_TEMPLATES.filter(
                (tpl) => !disabledTemplateIds.includes(tpl.id) || payload.templateId === tpl.id
              ).map((tpl) => {
                const selected = payload.templateId === tpl.id;
                const isDisabled = disabledTemplateIds.includes(tpl.id);
                const imgSrc = templatePreviewImages[tpl.id] || tpl.previewImage;
                const imgFailed = Boolean(failedPreviews[tpl.id]);

                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      if (!isDisabled) handleSelectTemplate(tpl);
                    }}
                    className={`${styles.templateCard} ${
                      selected ? styles["templateCard--active"] : ""
                    }`}
                  >
                    <div className={styles.templatePreviewBox}>
                      {!imgFailed && imgSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgSrc}
                          alt={`Vista de ${tpl.name}`}
                          className={styles.templatePreviewImg}
                          onError={() =>
                            setFailedPreviews((prev) => ({ ...prev, [tpl.id]: true }))
                          }
                        />
                      ) : (
                        <TemplateWireframe tpl={tpl} />
                      )}
                      <span className={styles.templateBadge}>
                        {isDisabled
                          ? `${tpl.name} · Deshabilitada`
                          : selected
                          ? `${tpl.name} · Activa`
                          : tpl.name}
                      </span>
                    </div>

                    <div className={styles.templateInfo}>
                      <div className={styles.templateNameRow}>
                        <span className={styles.templateName}>{tpl.name}</span>
                        {selected && <Check size={16} className={styles.checkIcon} />}
                      </div>
                      <p className={styles.templateTagline}>{tpl.tagline}</p>
                      <span className={styles.templateFor}>Ideal para: {tpl.recommendedFor}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {ALLOW_DASHBOARD_SECTION_EDITING ? (
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Secciones de tu página</label>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {payload.sectionsConfig.map((sec, idx) => (
                    <div
                      key={sec.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: "1px solid #E2E8F0",
                        background: sec.isVisible ? "#FFFFFF" : "#F8FAFC",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleSection(sec.key)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          padding: 0,
                          color: sec.isVisible ? "#0F172A" : "#94A3B8",
                          fontWeight: 600,
                          fontSize: "0.875rem",
                        }}
                      >
                        {sec.isVisible ? (
                          <Eye size={16} color="#4F46E5" />
                        ) : (
                          <EyeOff size={16} color="#94A3B8" />
                        )}
                        <span>{sec.label}</span>
                      </button>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`Subir ${sec.label}`}
                          disabled={idx === 0}
                          onClick={() => handleMoveSection(idx, -1)}
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`Bajar ${sec.label}`}
                          disabled={idx === payload.sectionsConfig.length - 1}
                          onClick={() => handleMoveSection(idx, 1)}
                        >
                          <ArrowDown size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className={styles.lockedLayoutNotice}>
                <Lock size={16} style={{ flexShrink: 0, marginTop: 2, color: "#4F46E5" }} />
                <div>
                  <strong>Estructura optimizada por {activeTemplate.name}:</strong> las demás pestañas se adaptan automáticamente para mostrarte únicamente las opciones reales que utiliza este diseño.
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. TAB: APARIENCIA */}
        {activeTab === "appearance" && (
          <>
            <div className={styles.panel}>
              <div>
                <h2 className={styles.panelTitle}>Colores y presentación</h2>
                <p className={styles.panelHint}>
                  Define la paleta visual y las proporciones de tarjetas de {activeTemplate.name}.
                </p>
              </div>

              {activeTemplate.colorMode === "palettes" && activeTemplate.themes && (
                <div className={styles.fieldGroup}>
                  <span className={styles.label}>Tema de color</span>
                  <div className={styles.themeChoices} role="radiogroup" aria-label="Tema de color">
                    {activeTemplate.themes.map((theme) => {
                      const selected = resolvedTemplateParams.palette === theme.id;
                      return (
                        <button key={theme.id} type="button" role="radio" aria-checked={selected}
                          className={`${styles.themeChoice} ${selected ? styles.themeChoiceActive : ""}`}
                          onClick={() => handleTemplateParamChange("palette", theme.id)}>
                          <span className={styles.themeSwatches} aria-hidden="true">
                            {[theme.backgroundColor, theme.primaryColor, theme.textColor].map((color) =>
                              <span key={color} style={{ backgroundColor: color }} />)}
                          </span>
                          <span><strong>{theme.name}</strong><small>{theme.description}</small></span>
                          {selected && <Check size={17} aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTemplate.colorMode === "picker" && (
                <div className={styles.fieldGroup}>
                  <label className={styles.label}>Color principal de marca</label>
                  <div className={styles.colorRow}>
                    {PRESET_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Color ${color}`}
                        className={`${styles.colorDot} ${
                          payload.themeConfig.primaryColor === color
                            ? styles["colorDot--active"]
                            : ""
                        }`}
                        style={{ background: color }}
                        onClick={() =>
                          setPayload((prev) => ({
                            ...prev,
                            themeConfig: {
                              ...prev.themeConfig,
                              primaryColor: color,
                              presentationByTemplate: {
                                ...(prev.themeConfig.presentationByTemplate ?? {}),
                                [prev.templateId]: {
                                  ...(prev.themeConfig.presentationByTemplate?.[prev.templateId] ?? {
                                    motionLevel: prev.themeConfig.motionLevel ?? "subtle",
                                    ambientEffect: prev.themeConfig.ambientEffect ?? "none",
                                  }),
                                  primaryColor: color,
                                },
                              },
                            },
                          }))
                        }
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Color personalizado"
                      value={payload.themeConfig.primaryColor}
                      onChange={(e) =>
                        setPayload((prev) => ({
                          ...prev,
                          themeConfig: {
                            ...prev.themeConfig,
                            primaryColor: e.target.value,
                            presentationByTemplate: {
                              ...(prev.themeConfig.presentationByTemplate ?? {}),
                              [prev.templateId]: {
                                ...(prev.themeConfig.presentationByTemplate?.[prev.templateId] ?? {
                                  motionLevel: prev.themeConfig.motionLevel ?? "subtle",
                                  ambientEffect: prev.themeConfig.ambientEffect ?? "none",
                                }),
                                primaryColor: e.target.value,
                              },
                            },
                          },
                        }))
                      }
                      style={{
                        width: 36,
                        height: 36,
                        padding: 0,
                        border: "1px solid #E2E8F0",
                        borderRadius: 9999,
                        cursor: "pointer",
                        background: "none",
                      }}
                    />
                  </div>
                </div>
              )}

              {activeTemplate.colorMode === "fixed" && (
                <div className={styles.lockedLayoutNotice}>
                  <Palette size={16} style={{ flexShrink: 0, marginTop: 2, color: "#0F172A" }} />
                  <div>
                    <strong>Estética monocromática de estudio:</strong> {activeTemplate.name} utiliza lienzo blanco puro y negro editorial (`#111111`) para que resalten tus fotografías de producto y etiquetas de oferta.
                  </div>
                </div>
              )}

              {caps.surfaceAndRadius && (
                <div className={styles.twoCol}>
                  <div className={styles.fieldGroup}>
                    <label className={styles.label}>Tono de fondo</label>
                    <div
                      className={styles.segmented}
                      style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}
                    >
                      {(
                        [
                          { value: "light", label: "Claro" },
                          { value: "soft", label: "Suave" },
                          { value: "warm", label: "Cálido" },
                          { value: "dark", label: "Oscuro" },
                        ] as Array<{ value: ThemeConfig["surfaceTone"]; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`${styles.segBtn} ${
                            payload.themeConfig.surfaceTone === opt.value
                              ? styles["segBtn--active"]
                              : ""
                          }`}
                          onClick={() =>
                            setPayload((prev) => ({
                              ...prev,
                              themeConfig: { ...prev.themeConfig, surfaceTone: opt.value },
                            }))
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.label}>Bordes de tarjetas y botones</label>
                    <div
                      className={styles.segmented}
                      style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}
                    >
                      {(
                        [
                          { value: "sharp", label: "Rectos" },
                          { value: "rounded", label: "Redondeados" },
                          { value: "pill", label: "Suaves" },
                        ] as Array<{ value: ThemeConfig["borderRadius"]; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`${styles.segBtn} ${
                            payload.themeConfig.borderRadius === opt.value
                              ? styles["segBtn--active"]
                              : ""
                          }`}
                          onClick={() =>
                            setPayload((prev) => ({
                              ...prev,
                              themeConfig: { ...prev.themeConfig, borderRadius: opt.value },
                            }))
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {appearanceFields.length > 0 && (
                <TemplateSectionFields
                  schema={appearanceFields}
                  section="appearance"
                  values={resolvedTemplateParams}
                  onChange={handleTemplateParamChange}
                />
              )}
            </div>

            {motionFields.length > 0 ? (
              <div className={styles.panel}>
                <h2 className={styles.panelTitle}>Movimiento y efectos</h2>
                <TemplateSectionFields
                  schema={motionFields.filter((field) =>
                    field.key !== "ambientEffect" || resolvedTemplateParams.motionLevel !== "none"
                  )}
                  values={resolvedTemplateParams}
                  onChange={handleTemplateParamChange}
                />
              </div>
            ) : <div className={styles.panel}>
              <div>
                <h2 className={styles.panelTitle}>Movimiento y Efectos</h2>
                <p className={styles.panelHint}>
                  Controla las micro-interacciones de la tienda{caps.ambientEffects ? " y efectos de temporada" : ""}.
                </p>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>Intensidad de animaciones</label>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                    gap: 8,
                  }}
                >
                  {(
                    [
                      { id: "none", label: "Cero" },
                      { id: "subtle", label: "Sutil" },
                      { id: "expressive", label: "Animada" },
                    ] as const
                  ).map((mot) => {
                    const active = (payload.themeConfig.motionLevel ?? "subtle") === mot.id;
                    return (
                      <button
                        key={mot.id}
                        type="button"
                        onClick={() =>
                          setPayload((prev) => ({
                            ...prev,
                            themeConfig: {
                              ...prev.themeConfig,
                              motionLevel: mot.id,
                              presentationByTemplate: {
                                ...(prev.themeConfig.presentationByTemplate ?? {}),
                                [prev.templateId]: {
                                  ...(prev.themeConfig.presentationByTemplate?.[prev.templateId] ?? {
                                    primaryColor: prev.themeConfig.primaryColor,
                                    ambientEffect: prev.themeConfig.ambientEffect ?? "none",
                                  }),
                                  motionLevel: mot.id,
                                },
                              },
                            },
                          }))
                        }
                        style={{
                          minHeight: 40,
                          borderRadius: 10,
                          border: active ? "2px solid #4F46E5" : "1px solid #E2E8F0",
                          background: active ? "#EEF2FF" : "#FFFFFF",
                          color: active ? "#4F46E5" : "#0F172A",
                          fontSize: "0.8125rem",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        {mot.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {caps.ambientEffects && (
                <div className={styles.fieldGroup}>
                  <label className={styles.label}>Efecto estacional sobre pantalla</label>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                      gap: 8,
                    }}
                  >
                    {(
                      [
                        { id: "none", label: "Ninguno" },
                        { id: "snow", label: "Nieve ❄️" },
                        { id: "sparkles", label: "Destellos ✨" },
                        { id: "confetti", label: "Confeti 🎉" },
                      ] as const
                    ).map((ef) => {
                      const active = (payload.themeConfig.ambientEffect ?? "none") === ef.id;
                      return (
                        <button
                          key={ef.id}
                          type="button"
                          onClick={() =>
                            setPayload((prev) => ({
                              ...prev,
                              themeConfig: {
                                ...prev.themeConfig,
                                ambientEffect: ef.id,
                                presentationByTemplate: {
                                  ...(prev.themeConfig.presentationByTemplate ?? {}),
                                  [prev.templateId]: {
                                    ...(prev.themeConfig.presentationByTemplate?.[prev.templateId] ?? {
                                      primaryColor: prev.themeConfig.primaryColor,
                                      motionLevel: prev.themeConfig.motionLevel ?? "subtle",
                                    }),
                                    ambientEffect: ef.id,
                                  },
                                },
                              },
                            }))
                          }
                          style={{
                            minHeight: 40,
                            borderRadius: 10,
                            border: active ? "2px solid #4F46E5" : "1px solid #E2E8F0",
                            background: active ? "#EEF2FF" : "#FFFFFF",
                            color: active ? "#4F46E5" : "#0F172A",
                            fontSize: "0.8rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          {ef.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>}
          </>
        )}

        {/* 3. TAB: ENCABEZADO Y PORTADA */}
        {activeTab === "hero" && (
          <>
            {headerFields.length > 0 && (
              <div className={styles.panel}>
                <div>
                  <h2 className={styles.panelTitle}>Barra superior y confianza</h2>
                  <p className={styles.panelHint}>
                    Información rápida que ve el comprador justo en la cabecera de tu tienda.
                  </p>
                </div>

                <TemplateSectionFields
                  schema={headerFields}
                  section="header"
                  values={resolvedTemplateParams}
                  onChange={handleTemplateParamChange}
                />
              </div>
            )}

            {hasHeroCoreFields && (
              <div className={styles.panel}>
                <div>
                  <h2 className={styles.panelTitle}>Portada principal</h2>
                  <p className={styles.panelHint}>
                    Personaliza el mensaje e imagen de bienvenida de {activeTemplate.name}.
                  </p>
                </div>

                {caps.heroBannerImage && (
                  <div className={styles.fieldGroup}>
                    <label className={styles.label}>Imagen de portada</label>
                    <input
                      ref={heroFileRef}
                      type="file"
                      accept="image/*"
                      className={styles.hiddenInput}
                      onChange={handleHeroImageUpload}
                    />
                    <div className={styles.uploadRow}>
                      <button
                        type="button"
                        className={styles.uploadBtn}
                        onClick={() => heroFileRef.current?.click()}
                        disabled={isUploadingHero}
                      >
                        {isUploadingHero ? (
                          <Loader2 size={18} className={styles.spin} />
                        ) : (
                          <Upload size={18} />
                        )}
                        <span>
                          {payload.heroConfig.imageUrl
                            ? "Cambiar foto"
                            : "Subir desde celular / PC"}
                        </span>
                      </button>
                      {payload.heroConfig.imageUrl && (
                        <button
                          type="button"
                          className={styles.dangerIconBtn}
                          aria-label="Quitar imagen de portada"
                          onClick={() =>
                            setPayload((prev) => ({
                              ...prev,
                              heroConfig: { ...prev.heroConfig, imageUrl: null },
                            }))
                          }
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {ALLOW_DASHBOARD_SECTION_EDITING && (
                  <div className={styles.fieldGroup}>
                    <label className={styles.label}>Diseño del Hero</label>
                    <div className={styles.segmented}>
                      {(
                        [
                          { value: "full-bleed", label: "Fondo completo" },
                          { value: "split", label: "Dividido" },
                          { value: "card", label: "Compacto" },
                        ] as { value: HeroLayout; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          className={`${styles.segBtn} ${
                            payload.heroConfig.layout === opt.value
                              ? styles["segBtn--active"]
                              : ""
                          }`}
                          onClick={() =>
                            setPayload((prev) => ({
                              ...prev,
                              heroConfig: { ...prev.heroConfig, layout: opt.value },
                            }))
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {caps.heroHeadline && (
                  <div className={styles.fieldGroup}>
                    <label className={styles.label} htmlFor="hero-headline">
                      Título principal
                    </label>
                    <input
                      id="hero-headline"
                      type="text"
                      maxLength={80}
                      className={styles.input}
                      value={payload.heroConfig.headline}
                      onChange={(e) =>
                        setPayload((prev) => ({
                          ...prev,
                          heroConfig: { ...prev.heroConfig, headline: e.target.value },
                        }))
                      }
                      placeholder={`Ej. Bienvenido a ${businessName}`}
                    />
                  </div>
                )}

                {caps.heroSubheadline && (
                  <div className={styles.fieldGroup}>
                    <label className={styles.label} htmlFor="hero-subheadline">
                      Subtítulo de bienvenida
                    </label>
                    <textarea
                      id="hero-subheadline"
                      rows={2}
                      maxLength={160}
                      className={styles.textarea}
                      value={payload.heroConfig.subheadline}
                      onChange={(e) =>
                        setPayload((prev) => ({
                          ...prev,
                          heroConfig: { ...prev.heroConfig, subheadline: e.target.value },
                        }))
                      }
                      placeholder="Describe tu propuesta de valor en una frase corta"
                    />
                  </div>
                )}

                {caps.heroCta && (
                  <>
                    <div className={styles.twoCol}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.label} htmlFor="hero-cta-label">
                          Texto del botón
                        </label>
                        <input
                          id="hero-cta-label"
                          type="text"
                          maxLength={32}
                          className={styles.input}
                          value={payload.heroConfig.ctaLabel}
                          onChange={(e) =>
                            setPayload((prev) => ({
                              ...prev,
                              heroConfig: { ...prev.heroConfig, ctaLabel: e.target.value },
                            }))
                          }
                        />
                      </div>

                      <div className={styles.fieldGroup}>
                        <label className={styles.label} htmlFor="hero-cta-type">
                          Acción del botón
                        </label>
                        <select
                          id="hero-cta-type"
                          className={styles.input}
                          value={payload.heroConfig.ctaType}
                          onChange={(e) =>
                            setPayload((prev) => ({
                              ...prev,
                              heroConfig: {
                                ...prev.heroConfig,
                                ctaType: e.target.value as HeroCtaType,
                              },
                            }))
                          }
                        >
                          <option value="catalog">Ir al catálogo</option>
                          <option value="whatsapp">Abrir WhatsApp</option>
                          <option value="external">Enlace externo</option>
                        </select>
                      </div>
                    </div>

                    {payload.heroConfig.ctaType === "external" && (
                      <div className={styles.fieldGroup}>
                        <label className={styles.label} htmlFor="hero-cta-url">
                          URL de destino
                        </label>
                        <input
                          id="hero-cta-url"
                          type="url"
                          className={styles.input}
                          value={payload.heroConfig.ctaUrl ?? ""}
                          onChange={(e) =>
                            setPayload((prev) => ({
                              ...prev,
                              heroConfig: { ...prev.heroConfig, ctaUrl: e.target.value },
                            }))
                          }
                          placeholder="https://..."
                        />
                      </div>
                    )}
                  </>
                )}

                {heroExtraFields.length > 0 && (
                  <TemplateSectionFields
                    schema={heroExtraFields}
                    section="hero"
                    values={resolvedTemplateParams}
                    onChange={handleTemplateParamChange}
                  />
                )}
              </div>
            )}

            {caps.slides && (
              <div className={styles.panel}>
                <div className={styles.panelHeaderRow}>
                  <div>
                    <h2 className={styles.panelTitle}>
                      Carrusel de imágenes ({payload.slidesConfig.length}/6)
                    </h2>
                    <p className={styles.panelHint}>
                      {slidesSupport.mode === "hero-carousel"
                        ? "Cuando subes slides, tu portada principal se convierte automáticamente en un carrusel interactivo."
                        : "Muestra hasta 6 banners promocionales horizontales bajo tu portada."}
                    </p>
                  </div>
                  <input
                    ref={slideFileRef}
                    type="file"
                    accept="image/*"
                    className={styles.hiddenInput}
                    onChange={handleAddSlideUpload}
                  />
                  <button
                    type="button"
                    className={styles.uploadBtn}
                    onClick={() => slideFileRef.current?.click()}
                    disabled={isUploadingSlide || payload.slidesConfig.length >= 6}
                  >
                    {isUploadingSlide ? (
                      <Loader2 size={18} className={styles.spin} />
                    ) : (
                      <Upload size={18} />
                    )}
                    <span>Agregar slide</span>
                  </button>
                </div>

                {payload.slidesConfig.length === 0 ? (
                  <div className={styles.emptySlides}>
                    Aún no tienes slides. Toca <strong>Agregar slide</strong> para subir fotos promocionales.
                  </div>
                ) : (
                  <div className={styles.slidesList}>
                    {payload.slidesConfig.map((slide, idx) => (
                      <div key={slide.id} className={styles.slideEditorCard}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={slide.imageUrl}
                          alt={slide.title || `Slide ${idx + 1}`}
                          className={styles.slideThumb}
                        />
                        <div className={styles.slideFields}>
                          {slidesSupport.title || slidesSupport.subtitle ? (
                            <>
                              {slidesSupport.title && (
                                <input
                                  type="text"
                                  className={styles.input}
                                  placeholder="Título sobre el slide (opcional)"
                                  value={slide.title}
                                  maxLength={60}
                                  onChange={(e) =>
                                    updateSlide(slide.id, { title: e.target.value })
                                  }
                                />
                              )}
                              {slidesSupport.subtitle && (
                                <input
                                  type="text"
                                  className={styles.input}
                                  placeholder="Subtítulo o promo (opcional)"
                                  value={slide.subtitle}
                                  maxLength={100}
                                  onChange={(e) =>
                                    updateSlide(slide.id, { subtitle: e.target.value })
                                  }
                                />
                              )}
                            </>
                          ) : (
                            <span className={styles.panelHint}>
                              Banner visual #{idx + 1} (esta plantilla muestra la fotografía limpia sin texto superpuesto).
                            </span>
                          )}
                        </div>
                        <div className={styles.slideActions}>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            aria-label="Subir slide"
                            disabled={idx === 0}
                            onClick={() => moveSlide(idx, -1)}
                          >
                            <ArrowUp size={16} />
                          </button>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            aria-label="Bajar slide"
                            disabled={idx === payload.slidesConfig.length - 1}
                            onClick={() => moveSlide(idx, 1)}
                          >
                            <ArrowDown size={16} />
                          </button>
                          <button
                            type="button"
                            className={styles.dangerIconBtn}
                            aria-label="Eliminar slide"
                            onClick={() => removeSlide(slide.id)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* 4. TAB: CATÁLOGO */}
        {activeTab === "catalog" && (
          <>
            <div className={styles.bizBridgeCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <ShoppingBag size={17} style={{ color: "#4F46E5", flexShrink: 0 }} />
                <span>
                  ¿Quieres agregar productos, fotos o cambiar precios?
                </span>
              </div>
              <Link href="/dashboard/catalogo" className={styles.bizBridgeLink}>
                <span>Administrar productos</span>
                <ExternalLink size={13} />
              </Link>
            </div>

            {catalogFields.length > 0 && (
              <div className={styles.panel}>
                <div>
                  <h2 className={styles.panelTitle}>Organización del catálogo</h2>
                  <p className={styles.panelHint}>
                    Configura cómo se agrupan y exploran tus productos en {activeTemplate.name}.
                  </p>
                </div>

                <TemplateSectionFields
                  schema={catalogFields}
                  section="catalog"
                  values={resolvedTemplateParams}
                  onChange={handleTemplateParamChange}
                />
              </div>
            )}

            {showCategoryCoversBlock && (
              <CategoryCoversPanel
                categories={categories}
                onUpdated={(catId, imageUrl) => {
                  setCategories((prev) =>
                    prev.map((c) => (c.id === catId ? { ...c, imageUrl } : c))
                  );
                  setPreviewRev((r) => r + 1);
                }}
              />
            )}

            {productFields.length > 0 && (
              <div className={styles.panel}>
                <div>
                  <h2 className={styles.panelTitle}>Ficha de producto</h2>
                  <p className={styles.panelHint}>
                    Información complementaria visible al abrir el detalle de un artículo.
                  </p>
                </div>

                <TemplateSectionFields
                  schema={productFields}
                  section="product"
                  values={resolvedTemplateParams}
                  onChange={handleTemplateParamChange}
                />
              </div>
            )}

            {footerFields.length > 0 && (
              <div className={styles.panel}>
                <div>
                  <h2 className={styles.panelTitle}>Pie de página</h2>
                  <p className={styles.panelHint}>
                    Personaliza la información visible en la parte inferior de tu tienda.
                  </p>
                </div>

                <TemplateSectionFields
                  schema={footerFields}
                  section="footer"
                  values={resolvedTemplateParams}
                  onChange={handleTemplateParamChange}
                />
              </div>
            )}

            <div className={styles.bizBridgeCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <ShoppingBag size={17} style={{ color: "#4F46E5", flexShrink: 0 }} />
                <span>
                  Los medios de pago aceptados se administran de forma independiente en Configuraciones.
                </span>
              </div>
              <Link href="/dashboard/tienda/configuraciones/pagos" className={styles.bizBridgeLink}>
                <span>Configurar medios de pago</span>
                <ExternalLink size={13} />
              </Link>
            </div>
          </>
        )}

        {/* 5. TAB: AVISO DE BIENVENIDA */}
        {activeTab === "popup" && (
          <div className={styles.panel}>
            <div className={styles.panelHeaderRow}>
              <div>
                <h2 className={styles.panelTitle}>Aviso de bienvenida</h2>
                <p className={styles.panelHint}>
                  Muestra un anuncio promocional o mensaje importante cuando alguien entra a tu tienda.
                </p>
              </div>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 14px",
                  borderRadius: 9999,
                  border: "1px solid #E2E8F0",
                  background: payload.popupConfig.enabled ? "#EEF2FF" : "#F8FAFC",
                  color: payload.popupConfig.enabled ? "#4F46E5" : "#475569",
                  fontWeight: 700,
                  fontSize: "0.84rem",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={payload.popupConfig.enabled}
                  onChange={(e) =>
                    setPayload((prev) => ({
                      ...prev,
                      popupConfig: { ...prev.popupConfig, enabled: e.target.checked },
                    }))
                  }
                />
                <span>{payload.popupConfig.enabled ? "Activo" : "Desactivado"}</span>
              </label>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>Imagen del aviso (ej. banner de descuento)</label>
              <input
                ref={popupFileRef}
                type="file"
                accept="image/*"
                className={styles.hiddenInput}
                onChange={handlePopupImageUpload}
              />
              <div className={styles.uploadRow}>
                <button
                  type="button"
                  className={styles.uploadBtn}
                  onClick={() => popupFileRef.current?.click()}
                  disabled={isUploadingPopup}
                >
                  {isUploadingPopup ? (
                    <Loader2 size={18} className={styles.spin} />
                  ) : (
                    <Upload size={18} />
                  )}
                  <span>
                    {payload.popupConfig.imageUrl
                      ? "Cambiar imagen del pop-up"
                      : "Subir imagen promocional"}
                  </span>
                </button>
                {payload.popupConfig.imageUrl && (
                  <button
                    type="button"
                    className={styles.dangerIconBtn}
                    aria-label="Quitar imagen del pop-up"
                    onClick={() =>
                      setPayload((prev) => ({
                        ...prev,
                        popupConfig: { ...prev.popupConfig, imageUrl: null },
                      }))
                    }
                  >
                    <Trash2 size={18} />
                  </button>
                )}
              </div>
            </div>

            <div className={styles.twoCol}>
              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="popup-title">
                  Título (opcional si la imagen ya tiene texto)
                </label>
                <input
                  id="popup-title"
                  type="text"
                  maxLength={70}
                  className={styles.input}
                  value={payload.popupConfig.title}
                  onChange={(e) =>
                    setPayload((prev) => ({
                      ...prev,
                      popupConfig: { ...prev.popupConfig, title: e.target.value },
                    }))
                  }
                  placeholder="Ej. 20% OFF en toda la tienda"
                />
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="popup-cta-label">
                  Texto del botón (opcional)
                </label>
                <input
                  id="popup-cta-label"
                  type="text"
                  maxLength={32}
                  className={styles.input}
                  value={payload.popupConfig.ctaLabel}
                  onChange={(e) =>
                    setPayload((prev) => ({
                      ...prev,
                      popupConfig: { ...prev.popupConfig, ctaLabel: e.target.value },
                    }))
                  }
                  placeholder="Ej. Ver ofertas"
                />
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label} htmlFor="popup-subtitle">
                Descripción corta (opcional)
              </label>
              <textarea
                id="popup-subtitle"
                rows={2}
                maxLength={150}
                className={styles.textarea}
                value={payload.popupConfig.subtitle}
                onChange={(e) =>
                  setPayload((prev) => ({
                    ...prev,
                    popupConfig: { ...prev.popupConfig, subtitle: e.target.value },
                  }))
                }
                placeholder="Válido hasta agotar existencias..."
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label} htmlFor="popup-cta-url">
                Enlace del botón (opcional)
              </label>
              <input
                id="popup-cta-url"
                type="url"
                className={styles.input}
                value={payload.popupConfig.ctaUrl ?? ""}
                onChange={(e) =>
                  setPayload((prev) => ({
                    ...prev,
                    popupConfig: { ...prev.popupConfig, ctaUrl: e.target.value || null },
                  }))
                }
                placeholder="https://... o dejar vacío para cerrar el pop-up"
              />
            </div>

            {(payload.popupConfig.imageUrl || payload.popupConfig.title.trim()) && (
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Vista previa del pop-up</label>
                <div className={styles.popupPreviewCard}>
                  {payload.popupConfig.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={payload.popupConfig.imageUrl}
                      alt="Vista previa pop-up"
                      className={styles.popupPreviewImg}
                    />
                  )}
                  {(payload.popupConfig.title.trim() ||
                    payload.popupConfig.subtitle.trim() ||
                    payload.popupConfig.ctaLabel.trim()) && (
                    <div className={styles.popupPreviewBody}>
                      {payload.popupConfig.title.trim() && (
                        <strong style={{ fontSize: "1rem", color: "#0F172A" }}>
                          {payload.popupConfig.title}
                        </strong>
                      )}
                      {payload.popupConfig.subtitle.trim() && (
                        <span style={{ fontSize: "0.84rem", color: "#475569" }}>
                          {payload.popupConfig.subtitle}
                        </span>
                      )}
                      {payload.popupConfig.ctaLabel.trim() && (
                        <span
                          style={{
                            marginTop: 6,
                            display: "inline-block",
                            padding: "7px 16px",
                            borderRadius: 9999,
                            background: payload.themeConfig.primaryColor || "#0F3D24",
                            color: "#FFFFFF",
                            fontSize: "0.82rem",
                            fontWeight: 700,
                          }}
                        >
                          {payload.popupConfig.ctaLabel}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      {/* Sticky Action Bar */}
      <div className={styles.stickyBar}>
        <button
          type="button"
          className={styles.secondaryBtn}
          disabled={isPending || (!isDirty && !hasDraft)}
          onClick={handleDiscard}
        >
          <RotateCcw size={16} />
          <span>Descartar</span>
        </button>
        <button
          type="button"
          className={styles.secondaryBtn}
          disabled={isPending || !isDirty}
          onClick={handleSaveDraft}
        >
          <Save size={16} />
          <span>Guardar borrador</span>
        </button>
        <button
          type="button"
          className={styles.publishBtn}
          disabled={isPending || !hasPublishableChanges}
          onClick={() => setShowPublishConfirm(true)}
        >
          {isPending ? <Loader2 size={16} className={styles.spin} /> : <Check size={16} />}
          <span>Publicar</span>
        </button>
      </div>

      <ConfirmationModal
        isOpen={showPublishConfirm}
        onClose={() => setShowPublishConfirm(false)}
        onConfirm={handlePublish}
        title="¿Publicar estos cambios en tu tienda?"
        confirmText="Confirmar y publicar"
        cancelText="Seguir editando"
        variant="primary"
        isLoading={isPending}
        message={
          <div>
            <p style={{ margin: "0 0 10px 0" }}>
              Tus clientes verán de inmediato las siguientes actualizaciones en tu tienda:
            </p>
            <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
              {pendingPublishChanges.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        }
      />
    </div>
  );
}
