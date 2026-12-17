/**
 * Utilities for calculating subscription time remaining,
 * expiration dates, and lifecycle statuses for Luma's two plans (DEMO & EMPRENDEDOR).
 */

export interface SubscriptionTimeCalculation {
  daysRemaining: number | null;
  hoursRemaining: number | null;
  percentElapsed: number;
  urgencyStatus:
    | "UNLIMITED"
    | "ACTIVE"
    | "EXPIRING_SOON"
    | "GRACE_PERIOD"
    | "EXPIRED"
    | "TRIAL"
    | "SUSPENDED"
    | "NOT_CONFIGURED";
  statusLabel: string;
  badgeVariant: "success" | "warning" | "danger" | "info" | "neutral";
  isExpired: boolean;
  isExpiringSoon: boolean;
  isInGracePeriod?: boolean;
  isLockedOut?: boolean;
  daysRemainingInGrace?: number | null;
  graceDaysTotal?: number;
  formattedEndDate: string | null;
  formattedStartDate: string | null;
}

export function formatDateShort(date: Date | string | null | undefined): string | null {
  if (!date) return null;
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return null;

  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatDateInput(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "";

  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "—";

  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatCurrencyCOP(amount: number | null | undefined): string {
  if (amount == null) return "$0";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function addDaysToDate(baseDate: Date | string, days: number): Date {
  const d = typeof baseDate === "string" ? new Date(baseDate) : new Date(baseDate.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

export function calculateSubscriptionTime(params: {
  currentPeriodStart?: Date | string | null;
  currentPeriodEnd?: Date | string | null;
  /** @deprecated Legacy fallback; currentPeriodEnd is canonical */
  trialEndsAt?: Date | string | null;
  status?: string | null;
  planKey?: string | null;
  referenceDate?: Date;
}): SubscriptionTimeCalculation {
  const now = params.referenceDate || new Date();
  const planKey = (params.planKey || "EMPRENDEDOR").toUpperCase();
  const status = (params.status || "ACTIVE").toUpperCase();

  const startDate = params.currentPeriodStart
    ? typeof params.currentPeriodStart === "string"
      ? new Date(params.currentPeriodStart)
      : params.currentPeriodStart
    : null;

  const rawEnd = params.currentPeriodEnd ?? params.trialEndsAt ?? null;
  const endDate = rawEnd
    ? typeof rawEnd === "string"
      ? new Date(rawEnd)
      : rawEnd
    : null;

  const formattedStartDate = formatDateShort(startDate);
  const formattedEndDate = formatDateShort(endDate);

  // 1. Suspended / Cancelled / Past due manually
  if (status === "SUSPENDED" || status === "CANCELLED" || status === "PAST_DUE") {
    return {
      daysRemaining: null,
      hoursRemaining: null,
      percentElapsed: 100,
      urgencyStatus: "SUSPENDED",
      statusLabel: "Bloqueada",
      badgeVariant: "danger",
      isExpired: true,
      isExpiringSoon: false,
      isLockedOut: true,
      formattedEndDate,
      formattedStartDate,
    };
  }

  // 2. Explicitly marked EXPIRED
  if (status === "EXPIRED") {
    return {
      daysRemaining: endDate ? Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : 0,
      hoursRemaining: 0,
      percentElapsed: 100,
      urgencyStatus: "EXPIRED",
      statusLabel: planKey === "DEMO" ? "Demo vencida" : "Vencida",
      badgeVariant: "danger",
      isExpired: true,
      isExpiringSoon: false,
      isLockedOut: true,
      formattedEndDate,
      formattedStartDate,
    };
  }

  // 3. No expiration date configured
  if (!endDate) {
    if (planKey === "DEMO" || status === "TRIAL") {
      return {
        daysRemaining: null,
        hoursRemaining: null,
        percentElapsed: 0,
        urgencyStatus: "NOT_CONFIGURED",
        statusLabel: "Sin fecha de vencimiento",
        badgeVariant: "warning",
        isExpired: false,
        isExpiringSoon: true,
        isLockedOut: false,
        formattedEndDate: "Sin configurar",
        formattedStartDate,
      };
    }

    return {
      daysRemaining: null,
      hoursRemaining: null,
      percentElapsed: 0,
      urgencyStatus: "UNLIMITED",
      statusLabel: "Sin vencimiento",
      badgeVariant: "neutral",
      isExpired: false,
      isExpiringSoon: false,
      isLockedOut: false,
      formattedEndDate: "Sin límite",
      formattedStartDate,
    };
  }

  const isDemo = planKey === "DEMO" || status === "TRIAL";
  const diffMs = endDate.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const diffHours = Math.ceil(diffMs / (1000 * 60 * 60));

  let percentElapsed = 0;
  if (startDate && endDate > startDate) {
    const totalCycleMs = endDate.getTime() - startDate.getTime();
    const elapsedMs = now.getTime() - startDate.getTime();
    percentElapsed = Math.min(100, Math.max(0, Math.round((elapsedMs / totalCycleMs) * 100)));
  } else if (diffDays < 0) {
    percentElapsed = 100;
  }

  // Expiring today
  if (diffDays === 0 && diffMs >= 0) {
    return {
      daysRemaining: 0,
      hoursRemaining: Math.max(0, diffHours),
      percentElapsed: 98,
      urgencyStatus: "EXPIRING_SOON",
      statusLabel: isDemo ? "Demo vence hoy" : "Vence hoy",
      badgeVariant: "danger",
      isExpired: false,
      isExpiringSoon: true,
      isLockedOut: false,
      formattedEndDate,
      formattedStartDate,
    };
  }

  // Overdue
  if (diffMs < 0 || diffDays < 0) {
    const absDays = Math.abs(diffDays);

    // Demo expires immediately without 7-day paid grace
    if (isDemo) {
      return {
        daysRemaining: diffDays,
        hoursRemaining: diffHours,
        percentElapsed: 100,
        urgencyStatus: "EXPIRED",
        statusLabel: absDays === 0 ? "Demo vencida" : `Demo vencida (${absDays}d)`,
        badgeVariant: "danger",
        isExpired: true,
        isExpiringSoon: false,
        isInGracePeriod: false,
        isLockedOut: true,
        formattedEndDate,
        formattedStartDate,
      };
    }

    // Paid plan: 7-day grace period before lockout
    const GRACE_DAYS = 7;
    if (absDays <= GRACE_DAYS) {
      const daysRemainingInGrace = Math.max(0, GRACE_DAYS - absDays);
      return {
        daysRemaining: diffDays,
        hoursRemaining: diffHours,
        percentElapsed: 100,
        urgencyStatus: "GRACE_PERIOD",
        statusLabel: `En gracia (${daysRemainingInGrace}d)`,
        badgeVariant: "warning",
        isExpired: true,
        isExpiringSoon: true,
        isInGracePeriod: true,
        isLockedOut: false,
        daysRemainingInGrace,
        graceDaysTotal: GRACE_DAYS,
        formattedEndDate,
        formattedStartDate,
      };
    }

    const overdueDays = absDays - GRACE_DAYS;
    return {
      daysRemaining: diffDays,
      hoursRemaining: diffHours,
      percentElapsed: 100,
      urgencyStatus: "EXPIRED",
      statusLabel: `Vencida (${overdueDays}d)`,
      badgeVariant: "danger",
      isExpired: true,
      isExpiringSoon: false,
      isInGracePeriod: false,
      isLockedOut: true,
      daysRemainingInGrace: 0,
      graceDaysTotal: GRACE_DAYS,
      formattedEndDate,
      formattedStartDate,
    };
  }

  // Expiring soon (1 to 7 days)
  if (diffDays <= 7) {
    return {
      daysRemaining: diffDays,
      hoursRemaining: diffHours,
      percentElapsed,
      urgencyStatus: "EXPIRING_SOON",
      statusLabel: `${isDemo ? "Demo" : "Vence"} en ${diffDays}d`,
      badgeVariant: "warning",
      isExpired: false,
      isExpiringSoon: true,
      isLockedOut: false,
      formattedEndDate,
      formattedStartDate,
    };
  }

  // Active Demo (> 7 days)
  if (isDemo) {
    return {
      daysRemaining: diffDays,
      hoursRemaining: diffHours,
      percentElapsed,
      urgencyStatus: "TRIAL",
      statusLabel: `Demo · ${diffDays}d`,
      badgeVariant: "info",
      isExpired: false,
      isExpiringSoon: false,
      isLockedOut: false,
      formattedEndDate,
      formattedStartDate,
    };
  }

  // Active Paid (> 7 days)
  return {
    daysRemaining: diffDays,
    hoursRemaining: diffHours,
    percentElapsed,
    urgencyStatus: "ACTIVE",
    statusLabel: `${diffDays}d restantes`,
    badgeVariant: "success",
    isExpired: false,
    isExpiringSoon: false,
    isLockedOut: false,
    formattedEndDate,
    formattedStartDate,
  };
}
