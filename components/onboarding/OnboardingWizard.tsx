"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { saveOnboardingAction } from "@/app/actions/onboarding";
import { SharePageCard } from "@/components/dashboard/overview/SharePageCard";
import { Check, Palette, Store, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import styles from "@/app/(auth)/onboarding/page.module.css";

export interface OnboardingInitialTenant {
  name: string;
  slug: string;
  description: string;
  phone: string;
  brandColor: string;
}

export function OnboardingWizard({
  initialTenant,
}: {
  initialTenant: OnboardingInitialTenant;
}) {
  const [step, setStep] = useState(1);

  const [restaurantName, setRestaurantName] = useState(
    initialTenant.name || "Mi Negocio"
  );
  const [slogan, setSlogan] = useState(initialTenant.description || "");
  const [phone, setPhone] = useState(initialTenant.phone || "");
  const [brandColor, setBrandColor] = useState(
    initialTenant.brandColor || "#2563EB"
  );

  const [categoryName, setCategoryName] = useState("Destacados");
  const [itemName, setItemName] = useState("Producto Estrella");
  const [itemPrice, setItemPrice] = useState("25000");

  const [isSaving, setIsSaving] = useState(false);

  async function handleFinalizeOnboarding() {
    setIsSaving(true);
    const priceNum = parseFloat(itemPrice) || 0;

    const res = await saveOnboardingAction({
      restaurantName,
      slogan,
      phone,
      brandColor,
      categoryName,
      itemName,
      itemPrice: priceNum,
    });

    setIsSaving(false);

    if (res.success) {
      setStep(4);
      toast.success(res.message);
    } else {
      toast.error(res.message);
    }
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.progressHeader}>
          <span className={styles.stepBadge}>PASO {step} DE 4</span>
          <div className={styles.progressBar}>
            <div
              className={styles.progressFill}
              style={{ width: `${(step / 4) * 100}%` }}
            />
          </div>
        </div>

        {step === 1 && (
          <div className={styles.card}>
            <div className={styles.stepIconBox}>
              <Store size={28} />
            </div>
            <h1 className={styles.title}>Datos de tu Tienda</h1>
            <p className={styles.subtitle}>
              Confirma la información principal de tu negocio y el WhatsApp donde recibirás los pedidos.
            </p>

            <div className={styles.formGroup}>
              <Input
                label="Nombre de tu Negocio *"
                value={restaurantName}
                onChange={(e) => setRestaurantName(e.target.value)}
                placeholder="Ej. Tienda Aurora"
                required
              />

              <Input
                label="Eslogan o Descripción Corta"
                value={slogan}
                onChange={(e) => setSlogan(e.target.value)}
                placeholder="Ej. Envíos el mismo día en toda la ciudad"
              />

              <Input
                label="WhatsApp / Teléfono de Contacto *"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 3001234567"
                required
              />
            </div>

            <Button
              variant="primary"
              size="lg"
              fullWidth
              disabled={!restaurantName.trim() || !phone.trim()}
              onClick={() => setStep(2)}
            >
              Continuar a Color de Marca
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className={styles.card}>
            <div className={styles.stepIconBox}>
              <Palette size={28} />
            </div>
            <h2 className={styles.title}>Color de Marca</h2>
            <p className={styles.subtitle}>
              Elige el color distintivo para los botones y acentos de tu catálogo en Lumbral.
            </p>

            <div className={styles.colorPickerSection}>
              <label className={styles.uploadLabel}>Selecciona tu Color Principal</label>
              <div className={styles.colorOptions}>
                {[
                  { name: "Azul Lumbral", hex: "#2563EB" },
                  { name: "Verde Teal", hex: "#0F766E" },
                  { name: "Verde Esmeralda", hex: "#16A34A" },
                  { name: "Naranja Cálido", hex: "#F97316" },
                  { name: "Púrpura", hex: "#9333EA" },
                  { name: "Rojo Carmín", hex: "#DC2626" },
                ].map((item) => (
                  <button
                    key={item.hex}
                    type="button"
                    title={item.name}
                    className={`${styles.colorSwatch} ${brandColor === item.hex ? styles.colorSwatchActive : ""}`}
                    style={{ background: item.hex }}
                    onClick={() => setBrandColor(item.hex)}
                  />
                ))}
              </div>
            </div>

            <div className={styles.securityNote}>
              💡 <strong>Nota sobre el Logo:</strong> Podrás subir tu logo y personalizar el diseño de tu tienda en cualquier momento desde la sección <em>Configuración</em> de tu panel.
            </div>

            <div className={styles.actions}>
              <Button variant="ghost" onClick={() => setStep(1)}>
                Atrás
              </Button>
              <Button variant="primary" size="lg" onClick={() => setStep(3)}>
                Continuar
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className={styles.card}>
            <div className={styles.stepIconBox}>
              <ShoppingBag size={28} />
            </div>
            <h2 className={styles.title}>Crea tu Primer Producto</h2>
            <p className={styles.subtitle}>
              Agrega una categoría y un producto inicial para estrenar tu catálogo interactivo.
            </p>

            <div className={styles.formGroup}>
              <Input
                label="Categoría *"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                placeholder="Ej. Destacados, Nueva Colección, Combos"
                required
              />

              <Input
                label="Nombre del Producto *"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Ej. Camiseta Oversize, Box Regalo"
                required
              />

              <Input
                label="Precio en COP ($) *"
                type="number"
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                placeholder="25000"
                required
              />
            </div>

            <div className={styles.actions}>
              <Button variant="ghost" onClick={() => setStep(2)}>
                Atrás
              </Button>
              <Button
                variant="primary"
                size="lg"
                loading={isSaving}
                onClick={handleFinalizeOnboarding}
              >
                Guardar y Activar Tienda
              </Button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className={styles.card}>
            <div className={styles.iconCircle}>
              <Check size={28} strokeWidth={2.5} />
            </div>
            <h1 className={styles.title}>¡Tu Tienda está Lista!</h1>
            <p className={styles.subtitle}>
              <strong>{restaurantName}</strong> ya tiene su catálogo digital activo en Lumbral. Comparte tu enlace o descarga el código QR ahora mismo.
            </p>

            <div style={{ width: "100%", textAlign: "left", marginTop: "12px" }}>
              <SharePageCard slug={initialTenant.slug} businessName={restaurantName} />
            </div>

            <Link href="/dashboard/inicio" style={{ width: "100%" }}>
              <Button variant="primary" size="lg" fullWidth>
                Ir a mi Panel de Control
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
