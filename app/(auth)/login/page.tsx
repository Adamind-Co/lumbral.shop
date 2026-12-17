"use client";

import { Suspense, useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { loginAction } from "@/app/actions/auth";
import { resolveSafeRedirectPath } from "@/lib/auth-redirect";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { ArrowLeft, Eye, EyeOff, ImagePlus } from "lucide-react";
import styles from "./page.module.css";

function LumbralLogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="#111512" />
      <path
        d="M11 10.5C11 9.67157 11.6716 9 12.5 9H15.5C16.3284 9 17 9.67157 17 10.5V21H24.5C25.3284 21 26 21.6716 26 22.5V25.5C26 26.3284 25.3284 27 24.5 27H12.5C11.6716 27 11 26.3284 11 25.5V10.5Z"
        fill="#FAF6F0"
      />
      <circle cx="23.5" cy="12.5" r="4" fill="#F25C19" />
    </svg>
  );
}

const QUERY_ERROR_MESSAGES: Record<string, string> = {
  invalid_confirmation_code:
    "El enlace de confirmación es inválido o ya expiró. Inicia sesión o solicita un nuevo enlace a soporte.",
};

function LoginFormContent() {
  const searchParams = useSearchParams();
  const safeRedirect = resolveSafeRedirectPath(searchParams.get("redirect"));
  const queryErrorCode = searchParams.get("error");
  const queryErrorMessage = queryErrorCode ? QUERY_ERROR_MESSAGES[queryErrorCode] : undefined;

  const [state, action, pending] = useActionState(loginAction, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [heroImgMissing, setHeroImgMissing] = useState(false);

  useEffect(() => {
    if (state?.success && state?.redirectUrl) {
      window.location.href = resolveSafeRedirectPath(state.redirectUrl);
    }
  }, [state]);

  const errorMessage = state?.message || (!state?.errors ? queryErrorMessage : undefined);

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {/* Top Bar: Logo + Back to Landing */}
        <div className={styles.topBar}>
          <Link href="/" className={styles.brandLink} aria-label="Lumbral Inicio">
            <LumbralLogoMark size={30} />
            <span className={styles.brandText}>Lumbral</span>
          </Link>
          <Link href="/" className={styles.backLink}>
            <ArrowLeft size={15} />
            <span>Volver al inicio</span>
          </Link>
        </div>

        {/* Split Card */}
        <div className={styles.card}>
          {/* Left Column: Form */}
          <div className={styles.leftCol}>
            <div className={styles.cardHeader}>
              <p className={styles.eyebrow}>Acceso a tu cuenta</p>
              <h1 className={styles.title}>Iniciar sesión</h1>
              <p className={styles.subtitle}>
                Ingresa con tu correo y contraseña para administrar tu catálogo en{" "}
                <span className={styles.subtitleHighlight}>Lumbral</span>.
              </p>
            </div>

            <form action={action} className={styles.form}>
              <input type="hidden" name="redirect" value={safeRedirect} />

              <Input
                label="Correo electrónico"
                type="email"
                name="email"
                id="login-email"
                placeholder="tu@negocio.com"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={state?.errors?.email?.[0]}
              />

              <Input
                label="Contraseña"
                type={showPassword ? "text" : "password"}
                name="password"
                id="login-password"
                placeholder="••••••••"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={state?.errors?.password?.[0]}
                iconRight={
                  <button
                    type="button"
                    className={styles.eyeBtn}
                    onClick={() => setShowPassword(!showPassword)}
                    tabIndex={-1}
                    aria-label={
                      showPassword ? "Ocultar contraseña" : "Ver contraseña"
                    }
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                }
              />

              {errorMessage && (
                <div className={styles.errorAlert} role="alert">
                  {errorMessage}
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={pending || (state?.success ?? false)}
                id="login-submit-btn"
                className={styles.submitBtn}
              >
                {state?.success ? "Ingresando..." : "Iniciar sesión"}
              </Button>
            </form>
          </div>

          {/* Right Column: Hero Photo Visual */}
          <div className={styles.rightCol}>
            {!heroImgMissing ? (
              <img
                src="/images/luma/hero-product.jpg"
                alt="Lumbral"
                className={styles.rightColImg}
                onError={() => setHeroImgMissing(true)}
              />
            ) : (
              <div className={styles.rightColPlaceholder}>
                <div className={styles.placeholderBadge}>
                  <ImagePlus size={26} strokeWidth={1.75} />
                  <span>Espacio para tu foto</span>
                  <small>public/images/luma/hero-product.jpg</small>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className={styles.poweredBy}>
          © {new Date().getFullYear()} Lumbral · Un producto de Adamind Labs
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className={styles.page} />}>
      <LoginFormContent />
    </Suspense>
  );
}
