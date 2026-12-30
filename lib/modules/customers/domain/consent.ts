/**
 * Data-processing authorizations (Colombia, Ley 1581 de 2012 and Decreto 1377 de 2013).
 *
 * SERVICE   — required to book. Only to manage appointments; never advertising.
 * FOLLOW_UP — optional and never pre-checked: WhatsApp messages about this appointment
 *             and when to book the next one. The label must keep naming both, because
 *             "time to come back" messages are commercial contact.
 *
 * The form shows a short label; the purpose is explained in the store's policy, linked
 * beside it. Each record stores both texts and the version. Change POLICY_VERSION
 * whenever any of these texts changes.
 */
export const POLICY_VERSION = "2026-12-29";

export type ConsentPurpose = "SERVICE" | "FOLLOW_UP";
export type ConsentSource = "PUBLIC_BOOKING" | "CUSTOMER_LINK" | "STORE";

/** Short text beside each checkbox. */
export const CONSENT_LABELS: Record<ConsentPurpose, string> = {
  SERVICE: "Autorizo el tratamiento de mis datos",
  FOLLOW_UP: "Me gustaría que me avisen por WhatsApp sobre mi cita y la próxima",
};

/** What each authorization covers, as published in the store's policy. */
export function consentPurpose(purpose: ConsentPurpose, storeName: string, subjectLabel?: string | null): string {
  if (purpose === "FOLLOW_UP") {
    return `${storeName} te escribe por WhatsApp para confirmar y recordar tu cita, y para avisarte cuándo programar la próxima. Es opcional y puedes retirarlo cuando quieras.`;
  }
  const data = subjectLabel ? `tu nombre, tu celular y los datos de tu ${subjectLabel.toLowerCase()}` : "tu nombre y tu celular";
  return `${storeName} usa ${data} para gestionar tus citas: reservarlas, organizarlas y atenderte. No se usan con fines publicitarios ni se venden a terceros.`;
}

/** Evidence stored with each authorization: the label and the purpose behind it. */
export function consentEvidence(purpose: ConsentPurpose, storeName: string, subjectLabel?: string | null): string {
  return `${CONSENT_LABELS[purpose]}. ${consentPurpose(purpose, storeName, subjectLabel)}`;
}
