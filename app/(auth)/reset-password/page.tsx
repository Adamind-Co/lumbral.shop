import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";
import { validateAdminPasswordResetToken } from "@/lib/password-reset";
import { ResetPasswordForm } from "./ResetPasswordForm";
import loginStyles from "../login/page.module.css";
import resetStyles from "./page.module.css";

export const dynamic = "force-dynamic";

function LumaLogoMark({ size = 30 }: { size?: number }) {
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

interface PageProps {
  searchParams: Promise<{ token?: string | string[] }>;
}

export default async function ResetPasswordPage({ searchParams }: PageProps) {
  const resolved = await searchParams;
  const rawToken = typeof resolved.token === "string" ? resolved.token.trim() : "";
  const validation = await validateAdminPasswordResetToken(rawToken);

  return (
    <div className={loginStyles.page}>
      <div className={loginStyles.container}>
        <div className={loginStyles.topBar}>
          <Link href="/" className={loginStyles.brandLink} aria-label="Luma Inicio">
            <LumaLogoMark size={30} />
            <span className={loginStyles.brandText}>Luma</span>
          </Link>
          <Link href="/login" className={loginStyles.backLink}>
            <ArrowLeft size={15} />
            <span>Volver a iniciar sesión</span>
          </Link>
        </div>

        <div className={loginStyles.card}>
          <div className={loginStyles.leftCol}>
            <div className={loginStyles.cardHeader}>
              <p className={loginStyles.eyebrow}>Seguridad de cuenta</p>
              <h1 className={loginStyles.title}>
                {validation.valid ? "Nueva contraseña" : "Enlace inválido o expirado"}
              </h1>
              <p className={loginStyles.subtitle}>
                {validation.valid
                  ? "Elige una contraseña segura de al menos 6 caracteres para recuperar el acceso a tu panel."
                  : "Los enlaces de restablecimiento son de un solo uso y solo pueden ser emitidos por la administración de Luma."}
              </p>
            </div>

            {validation.valid ? (
              <ResetPasswordForm token={rawToken} />
            ) : (
              <div>
                <div className={loginStyles.errorAlert} role="alert">
                  Este enlace no es válido, ya fue utilizado o ha expirado. Solicita un nuevo enlace
                  al equipo de administración de Luma.
                </div>
                <div className={resetStyles.statusActions}>
                  <Link href="/login" className={resetStyles.primaryLinkBtn}>
                    Volver al inicio de sesión
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className={loginStyles.rightCol}>
            <div className={loginStyles.rightColPlaceholder}>
              <div className={loginStyles.placeholderBadge}>
                <KeyRound size={26} strokeWidth={1.75} />
                <span>Restablecimiento seguro</span>
                <small>Acceso protegido con token de un solo uso</small>
              </div>
            </div>
          </div>
        </div>

        <p className={loginStyles.poweredBy}>
          © {new Date().getFullYear()} Luma · Un producto de Adamind Labs
        </p>
      </div>
    </div>
  );
}
