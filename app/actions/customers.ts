"use server";

import { revalidatePath } from "next/cache";
import { requireTenantPermission } from "@/lib/access/server";
import { consentEvidence, type ConsentPurpose } from "@/lib/modules/customers/domain/consent";
import { schedulingRepository } from "@/lib/modules/scheduling/scheduling.repository";
import {
  CustomerDomainError,
  customerRepository,
  type CustomerDTO,
  type CustomerInput,
  type SubjectDTO,
  type SubjectInput,
} from "@/lib/modules/customers/customer.repository";

type Result<T> = { success: true; data: T } | { success: false; message: string };

function fail(error: unknown, fallback: string): { success: false; message: string } {
  if (error instanceof CustomerDomainError) return { success: false, message: error.message };
  console.error(`[customers] ${fallback}`, error);
  return { success: false, message: fallback };
}

export async function searchCustomersAction(query: string): Promise<Result<CustomerDTO[]>> {
  const guard = await requireTenantPermission("customers.view");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    return { success: true, data: await customerRepository.search(guard.session.tenantId, String(query ?? "").slice(0, 80)) };
  } catch (error) {
    return fail(error, "No se pudo buscar clientes");
  }
}

export async function getCustomerDetailAction(id: string) {
  const guard = await requireTenantPermission("customers.view");
  if (!guard.ok) return { success: false as const, message: guard.error };
  try {
    const detail = await customerRepository.getById(guard.session.tenantId, id);
    if (!detail) return { success: false as const, message: "Cliente no encontrado" };
    return { success: true as const, data: detail };
  } catch (error) {
    return fail(error, "No se pudo cargar el cliente");
  }
}

export async function createCustomerAction(
  input: CustomerInput & { subject?: SubjectInput | null }
): Promise<Result<CustomerDTO>> {
  const guard = await requireTenantPermission("customers.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const tenantId = guard.session.tenantId;
    const customer = await customerRepository.create(tenantId, input);
    if (input.subject?.name?.trim()) {
      const subject = await customerRepository.addSubject(tenantId, customer.id, input.subject);
      customer.subjects = [...customer.subjects, subject];
    }
    revalidatePath("/dashboard/clientes");
    return { success: true, data: customer };
  } catch (error) {
    return fail(error, "No se pudo crear el cliente");
  }
}

export async function updateCustomerAction(id: string, input: CustomerInput): Promise<Result<CustomerDTO>> {
  const guard = await requireTenantPermission("customers.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const customer = await customerRepository.update(guard.session.tenantId, id, input);
    revalidatePath("/dashboard/clientes");
    return { success: true, data: customer };
  } catch (error) {
    return fail(error, "No se pudo actualizar el cliente");
  }
}

/** The store records an authorization obtained in person, or withdraws one at the customer's request. */
export async function recordCustomerConsentAction(
  id: string,
  input: { purpose: ConsentPurpose; granted: boolean; note?: string | null }
): Promise<Result<null>> {
  const guard = await requireTenantPermission("customers.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  const purpose: ConsentPurpose = input.purpose === "FOLLOW_UP" ? "FOLLOW_UP" : "SERVICE";
  const note = input.note?.trim() ?? "";
  if (input.granted && note.length < 4) return { success: false, message: "Escribe cómo dio el cliente la autorización" };
  try {
    const tenantId = guard.session.tenantId;
    const { tenant } = await schedulingRepository.getAvailabilityInputs(tenantId);
    await customerRepository.recordConsent(tenantId, id, {
      purpose,
      granted: input.granted === true,
      text: consentEvidence(purpose, tenant?.name ?? "el negocio"),
      source: "STORE",
      note: note || null,
      actorUserId: guard.session.userId ?? null,
    });
    revalidatePath("/dashboard/clientes");
    revalidatePath("/dashboard/seguimiento");
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudo guardar la autorización");
  }
}

export async function archiveCustomerAction(id: string): Promise<Result<null>> {
  const guard = await requireTenantPermission("customers.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    await customerRepository.archive(guard.session.tenantId, id);
    revalidatePath("/dashboard/clientes");
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudo archivar el cliente");
  }
}

export async function saveSubjectAction(
  customerId: string,
  subjectId: string | null,
  input: SubjectInput
): Promise<Result<SubjectDTO>> {
  const guard = await requireTenantPermission("customers.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    const tenantId = guard.session.tenantId;
    const subject = subjectId
      ? await customerRepository.updateSubject(tenantId, subjectId, input)
      : await customerRepository.addSubject(tenantId, customerId, input);
    revalidatePath("/dashboard/clientes");
    return { success: true, data: subject };
  } catch (error) {
    return fail(error, "No se pudo guardar la ficha");
  }
}

export async function archiveSubjectAction(subjectId: string): Promise<Result<null>> {
  const guard = await requireTenantPermission("customers.manage");
  if (!guard.ok) return { success: false, message: guard.error };
  try {
    await customerRepository.archiveSubject(guard.session.tenantId, subjectId);
    revalidatePath("/dashboard/clientes");
    return { success: true, data: null };
  } catch (error) {
    return fail(error, "No se pudo archivar la ficha");
  }
}
