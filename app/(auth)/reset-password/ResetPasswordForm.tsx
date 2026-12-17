"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { completePasswordResetAction } from "@/app/actions/auth";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import loginStyles from "../login/page.module.css";
import resetStyles from "./page.module.css";

interface Props {
  token: string;
}

export function ResetPasswordForm({ token }: Props) {
  const [state, action, pending] = useActionState(completePasswordResetAction, undefined);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  if (state?.success) {
    return (
      <div>
        <div className={resetStyles.successAlert} role="status">
          {state.message ||
            "Tu contraseña ha sido actualizada correctamente. Ya puedes iniciar sesión."}
        </div>
        <div className={resetStyles.statusActions}>
          <Link href="/login" className={resetStyles.primaryLinkBtn}>
            Ir a iniciar sesión
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className={loginStyles.form}>
      <input type="hidden" name="token" value={token} />

      <Input
        label="Nueva contraseña"
        type={showPassword ? "text" : "password"}
        name="password"
        id="reset-password"
        placeholder="Mínimo 6 caracteres"
        autoComplete="new-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={state?.errors?.password?.[0]}
        iconRight={
          <button
            type="button"
            className={loginStyles.eyeBtn}
            onClick={() => setShowPassword((prev) => !prev)}
            tabIndex={-1}
            aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
          >
            {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        }
      />

      <Input
        label="Confirmar contraseña"
        type={showConfirmPassword ? "text" : "password"}
        name="confirmPassword"
        id="reset-confirm-password"
        placeholder="Repite tu nueva contraseña"
        autoComplete="new-password"
        required
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        error={state?.errors?.confirmPassword?.[0]}
        iconRight={
          <button
            type="button"
            className={loginStyles.eyeBtn}
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            tabIndex={-1}
            aria-label={showConfirmPassword ? "Ocultar contraseña" : "Ver contraseña"}
          >
            {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        }
      />

      {state?.message && (
        <div className={loginStyles.errorAlert} role="alert">
          {state.message}
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={pending}
        icon={<KeyRound size={17} />}
        className={loginStyles.submitBtn}
      >
        Guardar nueva contraseña
      </Button>
    </form>
  );
}
