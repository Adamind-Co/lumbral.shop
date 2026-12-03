"use client";

import React, { useRef, useState, useTransition } from "react";
import {
  LayoutTemplate,
  Sparkles,
  Images,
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
} from "lucide-react";
import { toast } from "sonner";
import {
  getTemplateById,
  LUMA_TEMPLATES,
  resolveTemplateParams,
  type TemplateDefinition,
} from "@/lib/templates/registry";
import {
  ALLOW_DASHBOARD_SECTION_EDITING,
  type HeroCtaType,
  type HeroLayout,
  type LandingPayload,
  type LandingSlide,
  type TemplateParamValue,
} from "@/lib/types/landing";
import { TemplateParamsPanel } from "./TemplateParamsPanel";
import {
  CategoryCoversPanel,
  type LandingCategoryItem,
} from "./CategoryCoversPanel";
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
  | "theme"
  | "hero"
  | "categories"
  | "slides"
  | "popup";

interface MobileLandingEditorProps {
  tenantSlug: string;
  businessName: string;
  logoUrl: string | null;
  whatsappUrl?: string;
  initialPayload: LandingPayload;
  initialHasDraft: boolean;
  initialTab?: EditorTab;
  templatePreviewImages?: Record<string, string>;
  disabledTemplateIds?: string[];
  initialCategories?: LandingCategoryItem[];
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
            tpl.id === "local-warm" ? "1fr" : tpl.id === "boutique-minimal" ? "1fr 1fr" : "1fr 1fr 1fr",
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
  logoUrl,
  whatsappUrl,
  initialPayload,
  initialHasDraft,
  initialTab = "template",
  templatePreviewImages = {},
  disabledTemplateIds = [],
  initialCategories = [],
}: MobileLandingEditorProps) {
  const [payload, setPayload] = useState<LandingPayload>(initialPayload);
  const [categories, setCategories] = useState<LandingCategoryItem[]>(initialCategories);
  const [savedSnapshot, setSavedSnapshot] = useState<LandingPayload>(initialPayload);
  const [hasDraft, setHasDraft] = useState(initialHasDraft);
  const [activeTab, setActiveTab] = useState<EditorTab>(initialTab);
  const [mobileMode, setMobileMode] = useState<"edit" | "preview">("edit");
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [failedPreviews, setFailedPreviews] = useState<Record<string, boolean>>({});
  const [isUploadingHero, setIsUploadingHero] = useState(false);
  const [isUploadingSlide, setIsUploadingSlide] = useState(false);
  const [isUploadingPopup, setIsUploadingPopup] = useState(false);
  const [isPending, startTransition] = useTransition();

  const heroFileRef = useRef<HTMLInputElement>(null);
  const slideFileRef = useRef<HTMLInputElement>(null);
  const popupFileRef = useRef<HTMLInputElement>(null);

  const activeTemplate = getTemplateById(payload.templateId);
  const caps = activeTemplate.capabilities;
  const hasHeroTab =
    caps.heroBannerImage || caps.heroHeadline || caps.heroSubheadline || caps.heroCta;
  const resolvedTemplateParams = resolveTemplateParams(
    payload.templateId,
    payload.themeConfig.templateParams
  );

  const isDirty = JSON.stringify(payload) !== JSON.stringify(savedSnapshot);

  const handleSelectTemplate = (tpl: TemplateDefinition) => {
    const nextHasHero =
      tpl.capabilities.heroBannerImage ||
      tpl.capabilities.heroHeadline ||
      tpl.capabilities.heroSubheadline ||
      tpl.capabilities.heroCta;

    if (
      (activeTab === "slides" && !tpl.capabilities.slides) ||
      (activeTab === "hero" && !nextHasHero) ||
      (activeTab === "categories" && !tpl.capabilities.categoryCovers) ||
      (activeTab === "popup" && !tpl.capabilities.popup)
    ) {
      setActiveTab("template");
    }

    setPayload((prev) => ({
      ...prev,
      templateId: tpl.id,
      heroConfig: {
        ...prev.heroConfig,
        layout: tpl.heroLayout,
      },
      themeConfig: {
        ...prev.themeConfig,
        primaryColor: tpl.previewAccent,
        surfaceTone: tpl.surfaceTone,
        borderRadius: tpl.borderRadius,
        templateParams: resolveTemplateParams(tpl.id, prev.themeConfig.templateParams),
      },
    }));
    toast.success(`Diseño "${tpl.name}" aplicado`);
  };

  const handleTemplateParamChange = (key: string, value: TemplateParamValue) => {
    setPayload((prev) => ({
      ...prev,
      themeConfig: {
        ...prev.themeConfig,
        templateParams: {
          ...resolveTemplateParams(prev.templateId, prev.themeConfig.templateParams),
          [key]: value,
        },
      },
    }));
  };

  const handleHeroImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    e.target.value = "";

    setIsUploadingHero(true);
    try {
      const compressed = await compressImageForUpload(rawFile, { maxWidth: 1600, quality: 0.82 });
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
      const compressed = await compressImageForUpload(rawFile, { maxWidth: 1200, quality: 0.84 });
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
      const compressed = await compressImageForUpload(rawFile, { maxWidth: 1600, quality: 0.82 });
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
        setHasDraft(false);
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
      setHasDraft(false);
      toast.info("Cambios descartados");
    });
  };

  return (
    <div className={styles.page}>
      {/* Top Bar */}
      <div className={styles.topBar}>
        <div>
          <h1 className={styles.title}>Mi Página</h1>
          <p className={styles.subtitle}>
            Elige el diseño de tu tienda, ajusta tu portada, carrusel y anuncio inicial.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className={styles.viewStoreBtn}
            onClick={() => setShowLivePreview((prev) => !prev)}
          >
            {showLivePreview ? <EyeOff size={16} /> : <Eye size={16} />}
            <span>{showLivePreview ? "Ocultar vista previa" : "Vista previa interactiva"}</span>
          </button>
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
            setMobileMode("preview");
            setShowLivePreview(true);
          }}
        >
          <Eye size={15} />
          <span>Vista previa</span>
        </button>
      </div>

      {/* Optional Live Preview (hidden by default so template images do the heavy lifting) */}
      {(showLivePreview || mobileMode === "preview") && (
        <div
          className={`${styles.previewShell} ${
            mobileMode !== "preview" ? styles["previewShell--hiddenMobile"] : ""
          }`}
        >
          <div className={styles.previewBadgeRow}>
            <span className={styles.previewLabel}>Vista previa en vivo</span>
            {hasDraft && <span className={styles.draftBadge}>Borrador sin publicar</span>}
          </div>
          <div className={styles.previewFrame}>
            <iframe
              key={`${payload.templateId}-${hasDraft ? "draft" : "live"}`}
              src={`/preview/${encodeURIComponent(tenantSlug)}?templateId=${encodeURIComponent(payload.templateId)}`}
              title={`Vista previa de ${businessName}`}
              style={{
                width: "100%",
                height: 640,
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
        className={mobileMode !== "edit" ? styles["editorArea--hiddenMobile"] : ""}
        style={{ display: "flex", flexDirection: "column", gap: 16 }}
      >
        {/* Mobile-first Editor Tabs */}
        <div className={styles.tabs} role="tablist">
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
            <span>Diseño</span>
          </button>
          {hasHeroTab && (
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
          )}
          {caps.categoryCovers && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "categories"}
              className={`${styles.tabBtn} ${
                activeTab === "categories" ? styles["tabBtn--active"] : ""
              }`}
              onClick={() => setActiveTab("categories")}
            >
              <Images size={17} />
              <span>Categorías ({categories.length})</span>
            </button>
          )}
          {caps.slides && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "slides"}
              className={`${styles.tabBtn} ${
                activeTab === "slides" ? styles["tabBtn--active"] : ""
              }`}
              onClick={() => setActiveTab("slides")}
            >
              <Images size={17} />
              <span>Carrusel ({payload.slidesConfig.length})</span>
            </button>
          )}
          {caps.popup && (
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
              <span>Anuncio</span>
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "theme"}
            className={`${styles.tabBtn} ${
              activeTab === "theme" ? styles["tabBtn--active"] : ""
            }`}
            onClick={() => setActiveTab("theme")}
          >
            <Palette size={17} />
            <span>Colores y estilo</span>
          </button>
        </div>

        {/* Panel: Template & Locked Sections Policy */}
        {activeTab === "template" && (
          <div className={styles.panel}>
            <div>
              <h2 className={styles.panelTitle}>Elige una plantilla</h2>
              <p className={styles.panelHint}>
                Cada plantilla define automáticamente la estructura de tu tienda con buscador, categorías y fichas de producto.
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
                        {isDisabled ? `${tpl.name} · Deshabilitada` : tpl.name}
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

            {caps.primaryColorPicker ? (
              <div className={styles.fieldGroup}>
                <label className={styles.label}>Color predominante del negocio</label>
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
                          themeConfig: { ...prev.themeConfig, primaryColor: color },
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
                        themeConfig: { ...prev.themeConfig, primaryColor: e.target.value },
                      }))
                    }
                    style={{
                      width: 36,
                      height: 36,
                      padding: 0,
                      border: "1px solid #E5DDD0",
                      borderRadius: 9999,
                      cursor: "pointer",
                      background: "none",
                    }}
                  />
                </div>
              </div>
            ) : (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "#F5F5F4",
                  border: "1px solid #E5DDD0",
                  fontSize: "0.8rem",
                  color: "#475569",
                }}
              >
                <strong>{activeTemplate.name}</strong> usa una paleta fija de alto contraste para mantener su estética editorial.
              </div>
            )}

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
                          <Eye size={16} color="#0F3D24" />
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
                <Lock size={16} style={{ flexShrink: 0, marginTop: 2, color: "#0F3D24" }} />
                <div>
                  <strong>Disposición optimizada por la plantilla:</strong> el orden y visibilidad de las secciones se administran automáticamente según el diseño elegido para garantizar una mejor conversión.
                </div>
              </div>
            )}
          </div>
        )}

        {/* Panel: Template-Specific Params + Effects & Motion */}
        {activeTab === "theme" && (
          <>
            <TemplateParamsPanel
              templateName={activeTemplate.name}
              schema={activeTemplate.paramSchema}
              values={resolvedTemplateParams}
              onChange={handleTemplateParamChange}
            />

            {caps.ambientEffects && (
              <div className={styles.panel}>
            <div>
              <h2 className={styles.panelTitle}>Efectos y Animaciones</h2>
              <p className={styles.panelHint}>
                Activa efectos estacionales livianos o ajusta la intensidad de movimiento de tu página.
              </p>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>Efecto estacional / ambiental</label>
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
                          themeConfig: { ...prev.themeConfig, ambientEffect: ef.id },
                        }))
                      }
                      style={{
                        minHeight: 40,
                        borderRadius: 10,
                        border: active ? "2px solid #0F3D24" : "1px solid #E5DDD0",
                        background: active ? "#DCF7C8" : "#FFFFFF",
                        color: active ? "#0F3D24" : "#111512",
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

            <div className={styles.fieldGroup}>
              <label className={styles.label}>Nivel de animaciones</label>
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
                          themeConfig: { ...prev.themeConfig, motionLevel: mot.id },
                        }))
                      }
                      style={{
                        minHeight: 40,
                        borderRadius: 10,
                        border: active ? "2px solid #0F3D24" : "1px solid #E5DDD0",
                        background: active ? "#DCF7C8" : "#FFFFFF",
                        color: active ? "#0F3D24" : "#111512",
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
              </div>
            )}
          </>
        )}

        {/* Panel: Category Covers */}
        {activeTab === "categories" && caps.categoryCovers && (
          <CategoryCoversPanel
            categories={categories}
            onUpdated={(catId, imageUrl) =>
              setCategories((prev) =>
                prev.map((c) => (c.id === catId ? { ...c, imageUrl } : c))
              )
            }
          />
        )}

        {/* Panel: Hero */}
        {activeTab === "hero" && hasHeroTab && (
          <div className={styles.panel}>
            <h2 className={styles.panelTitle}>Personaliza tu portada</h2>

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
                  placeholder="Ej. Nueva colección urbana"
                />
              </div>
            )}

            {caps.heroSubheadline && (
              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="hero-subheadline">
                  Subtítulo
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
          </div>
        )}

        {/* Panel: Slides */}
        {activeTab === "slides" && (
          <div className={styles.panel}>
            <div className={styles.panelHeaderRow}>
              <div>
                <h2 className={styles.panelTitle}>Carrusel de Slides</h2>
                <p className={styles.panelHint}>
                  Sube hasta 6 imágenes promocionales. Las fotos se comprimen automáticamente desde tu celular.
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
                Aún no tienes slides. Toca <strong>Agregar slide</strong> para subir fotos desde tu galería o cámara.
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
                      <input
                        type="text"
                        className={styles.input}
                        placeholder="Título del slide (opcional)"
                        value={slide.title}
                        maxLength={60}
                        onChange={(e) => updateSlide(slide.id, { title: e.target.value })}
                      />
                      <input
                        type="text"
                        className={styles.input}
                        placeholder="Subtítulo o promo (opcional)"
                        value={slide.subtitle}
                        maxLength={100}
                        onChange={(e) => updateSlide(slide.id, { subtitle: e.target.value })}
                      />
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

        {/* Panel: Welcome Pop-up */}
        {activeTab === "popup" && (
          <div className={styles.panel}>
            <div className={styles.panelHeaderRow}>
              <div>
                <h2 className={styles.panelTitle}>Pop-up de Inicio</h2>
                <p className={styles.panelHint}>
                  Muestra un anuncio promocional o aviso importante al entrar a tu tienda. Se muestra solo una vez por sesión del navegador.
                </p>
              </div>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 14px",
                  borderRadius: 9999,
                  border: "1px solid #E5DDD0",
                  background: payload.popupConfig.enabled ? "#DCF7C8" : "#FAF6F0",
                  color: payload.popupConfig.enabled ? "#0F3D24" : "#4B524D",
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
              <label className={styles.label}>Imagen del pop-up (ej. banner de descuento)</label>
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
                        <strong style={{ fontSize: "1rem", color: "#111512" }}>
                          {payload.popupConfig.title}
                        </strong>
                      )}
                      {payload.popupConfig.subtitle.trim() && (
                        <span style={{ fontSize: "0.84rem", color: "#4B524D" }}>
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
          <span>Borrador</span>
        </button>
        <button
          type="button"
          className={styles.publishBtn}
          disabled={isPending}
          onClick={handlePublish}
        >
          {isPending ? <Loader2 size={16} className={styles.spin} /> : <Check size={16} />}
          <span>Publicar</span>
        </button>
      </div>
    </div>
  );
}
