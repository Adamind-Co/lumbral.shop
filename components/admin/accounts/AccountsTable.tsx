"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  UserPlus,
  KeyRound,
  Edit2,
  Trash2,
  Ban,
  CheckCircle2,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { formatDateTime } from "@/lib/subscription-utils";
import { ChangePasswordModal } from "./ChangePasswordModal";
import { CreateAccountModal } from "./CreateAccountModal";
import { EditUserModal } from "./EditUserModal";
import {
  deleteUserAction,
  toggleUserBlockedAction,
} from "@/app/actions/platform-admin-accounts";
import { toast } from "sonner";
import styles from "./AccountsTable.module.css";
import type { UserAccountSummary } from "@/lib/repositories/platform-admin.repository";
import type { StaffRole } from "@/lib/types";

interface TenantOption {
  id: string;
  name: string;
  slug: string;
}

interface Props {
  accounts: UserAccountSummary[];
  tenants: TenantOption[];
  currentAdminId?: string;
}

export function AccountsTable({ accounts, tenants, currentAdminId }: Props) {
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<"ALL" | "OWNER" | "SUPERADMIN" | "BLOCKED">("ALL");

  const [selectedUser, setSelectedUser] = useState<UserAccountSummary | null>(null);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const [userToBlock, setUserToBlock] = useState<UserAccountSummary | null>(null);
  const [isTogglingBlock, setIsTogglingBlock] = useState(false);

  const [userToDelete, setUserToDelete] = useState<UserAccountSummary | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  const handleRefresh = () => {
    router.refresh();
  };

  const handleConfirmToggleBlock = async () => {
    if (!userToBlock) return;
    setIsTogglingBlock(true);
    const res = await toggleUserBlockedAction({
      userId: userToBlock.id,
      block: !userToBlock.isBlocked,
    });
    setIsTogglingBlock(false);

    if (res.success) {
      toast.success(res.message);
      setUserToBlock(null);
      handleRefresh();
    } else {
      toast.error(res.message);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!userToDelete) return;
    setIsDeletingUser(true);
    const res = await deleteUserAction({
      userId: userToDelete.id,
      confirmationEmail: userToDelete.email,
      deleteTenantIfSoleUser: userToDelete.isSoleTenantUser,
    });
    setIsDeletingUser(false);

    if (res.success) {
      toast.success(res.message);
      setUserToDelete(null);
      handleRefresh();
    } else {
      toast.error(res.message);
    }
  };

  const counts = useMemo(() => {
    return {
      all: accounts.length,
      owners: accounts.filter((a) => a.role === "OWNER").length,
      supers: accounts.filter((a) => a.role === "SUPERADMIN").length,
      blocked: accounts.filter((a) => a.isBlocked).length,
    };
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    return accounts.filter((acc) => {
      if (q) {
        const matchName = acc.name.toLowerCase().includes(q);
        const matchEmail = acc.email.toLowerCase().includes(q);
        const matchTenant = acc.tenant.name.toLowerCase().includes(q);
        const matchSlug = acc.tenant.slug.toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchTenant && !matchSlug) return false;
      }

      if (filterTab === "OWNER" && acc.role !== "OWNER") return false;
      if (filterTab === "SUPERADMIN" && acc.role !== "SUPERADMIN") return false;
      if (filterTab === "BLOCKED" && !acc.isBlocked) return false;

      return true;
    });
  }, [accounts, searchQuery, filterTab]);

  const getRoleBadge = (role: StaffRole) => {
    if (role === "SUPERADMIN") {
      return (
        <span className={`${styles.roleBadge} ${styles["roleBadge--super"]}`}>
          Super Admin
        </span>
      );
    }
    return (
      <span className={`${styles.roleBadge} ${styles["roleBadge--owner"]}`}>
        Propietario
      </span>
    );
  };

  return (
    <div className={styles.container}>
      <div className={styles.headerRow}>
        <div>
          <h2 className={styles.title}>Usuarios</h2>
          <p className={styles.subtitle}>
            Cuentas de propietarios y administradores con acceso al panel.
          </p>
        </div>
        <Button
          variant="primary"
          icon={<UserPlus size={15} />}
          onClick={() => setIsCreateModalOpen(true)}
        >
          Nuevo usuario
        </Button>
      </div>

      {/* Unified Page-Level Controls */}
      <div className={styles.controlsBar}>
        <div className={styles.searchWrapper}>
          <Search size={15} className={styles.searchIcon} />
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Buscar por nombre, correo o tienda..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className={styles.roleTabs}>
          {[
            { id: "ALL" as const, label: `Todos (${counts.all})`, icon: <Users size={13} /> },
            { id: "OWNER" as const, label: `Propietarios (${counts.owners})`, icon: <User size={13} /> },
            { id: "SUPERADMIN" as const, label: `Super Admin (${counts.supers})`, icon: <ShieldCheck size={13} /> },
            { id: "BLOCKED" as const, label: `Bloqueados (${counts.blocked})`, icon: <Ban size={13} /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`${styles.tabBtn} ${filterTab === tab.id ? styles["tabBtn--active"] : ""}`}
              onClick={() => setFilterTab(tab.id)}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {filteredAccounts.length === 0 ? (
        <div className={styles.emptyCard}>
          <p>No se encontraron usuarios con los filtros actuales.</p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className={`${styles.tableCard} ${styles.desktopOnly}`}>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Usuario</th>
                    <th>Tienda</th>
                    <th>Rol</th>
                    <th>Estado</th>
                    <th>Último ingreso</th>
                    <th style={{ textAlign: "right" }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAccounts.map((acc) => {
                    const isSelf = Boolean(currentAdminId && acc.id === currentAdminId);
                    return (
                      <tr key={acc.id} className={acc.isBlocked ? styles["row--blocked"] : ""}>
                        <td>
                          <div className={styles.userCell}>
                            <div className={styles.avatarMini}>
                              {acc.name.charAt(0).toUpperCase()}
                            </div>
                            <div className={styles.userDetails}>
                              <span className={styles.userName}>{acc.name}</span>
                              <span className={styles.userEmail}>{acc.email}</span>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div className={styles.tenantCell}>
                            <span className={styles.tenantName}>{acc.tenant.name}</span>
                            <div className={styles.tenantSub}>
                              {acc.tenant.slug && <span>/{acc.tenant.slug}</span>}
                              <span className={styles.planMiniBadge}>{acc.tenant.planLabel}</span>
                            </div>
                          </div>
                        </td>

                        <td>{getRoleBadge(acc.role)}</td>

                        <td>
                          {acc.isBlocked ? (
                            <span className={`${styles.statusPill} ${styles["statusPill--blocked"]}`}>
                              Bloqueado
                            </span>
                          ) : (
                            <span className={`${styles.statusPill} ${styles["statusPill--active"]}`}>
                              Activo
                            </span>
                          )}
                        </td>

                        <td>
                          <span className={styles.dateText}>
                            {acc.lastLoginAt ? formatDateTime(acc.lastLoginAt) : "Nunca"}
                          </span>
                        </td>

                        <td style={{ textAlign: "right" }}>
                          <div className={styles.actionsRow}>
                            <button
                              type="button"
                              className={styles.iconActionBtn}
                              title={
                                isSelf
                                  ? "No puedes bloquear tu propia cuenta"
                                  : acc.isBlocked
                                  ? "Desbloquear usuario"
                                  : "Bloquear usuario"
                              }
                              aria-label={acc.isBlocked ? `Desbloquear ${acc.email}` : `Bloquear ${acc.email}`}
                              disabled={isSelf}
                              onClick={() => setUserToBlock(acc)}
                            >
                              {acc.isBlocked ? <CheckCircle2 size={14} /> : <Ban size={14} />}
                            </button>

                            <button
                              type="button"
                              className={styles.iconActionBtn}
                              title="Restablecer contraseña"
                              aria-label={`Cambiar contraseña de ${acc.email}`}
                              onClick={() => {
                                setSelectedUser(acc);
                                setIsPasswordModalOpen(true);
                              }}
                            >
                              <KeyRound size={14} />
                            </button>

                            <button
                              type="button"
                              className={styles.iconActionBtn}
                              title="Editar usuario"
                              aria-label={`Editar ${acc.email}`}
                              onClick={() => {
                                setSelectedUser(acc);
                                setIsEditModalOpen(true);
                              }}
                            >
                              <Edit2 size={14} />
                            </button>

                            <button
                              type="button"
                              className={`${styles.iconActionBtn} ${styles["iconActionBtn--danger"]}`}
                              title={isSelf ? "No puedes eliminar tu propia cuenta" : "Eliminar usuario"}
                              aria-label={`Eliminar ${acc.email}`}
                              disabled={isSelf}
                              onClick={() => setUserToDelete(acc)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className={styles.mobileCardList}>
            {filteredAccounts.map((acc) => {
              const isSelf = Boolean(currentAdminId && acc.id === currentAdminId);
              return (
                <div key={acc.id} className={styles.mobileCard}>
                  <div className={styles.mobileCardTop}>
                    <div>
                      <div className={styles.userName}>{acc.name}</div>
                      <div className={styles.userEmail}>{acc.email}</div>
                    </div>
                    {acc.isBlocked ? (
                      <span className={`${styles.statusPill} ${styles["statusPill--blocked"]}`}>
                        Bloqueado
                      </span>
                    ) : (
                      <span className={`${styles.statusPill} ${styles["statusPill--active"]}`}>
                        Activo
                      </span>
                    )}
                  </div>

                  <div className={styles.mobileCardMeta}>
                    {getRoleBadge(acc.role)}
                    <span>{acc.tenant.name}</span>
                    <span className={styles.planMiniBadge}>{acc.tenant.planLabel}</span>
                  </div>

                  <div className={styles.mobileCardActions}>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isSelf}
                      icon={acc.isBlocked ? <CheckCircle2 size={13} /> : <Ban size={13} />}
                      onClick={() => setUserToBlock(acc)}
                    >
                      {acc.isBlocked ? "Desbloquear" : "Bloquear"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Edit2 size={13} />}
                      onClick={() => {
                        setSelectedUser(acc);
                        setIsEditModalOpen(true);
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={isSelf}
                      icon={<Trash2 size={13} />}
                      onClick={() => setUserToDelete(acc)}
                    >
                      Eliminar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <ChangePasswordModal
        user={selectedUser}
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        onSuccess={handleRefresh}
      />

      <EditUserModal
        user={selectedUser}
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSuccess={handleRefresh}
      />

      <CreateAccountModal
        tenants={tenants}
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={handleRefresh}
      />

      {/* Block / Unblock User Confirmation */}
      <ConfirmationModal
        isOpen={!!userToBlock}
        onClose={() => {
          if (!isTogglingBlock) setUserToBlock(null);
        }}
        onConfirm={handleConfirmToggleBlock}
        title={userToBlock?.isBlocked ? "Desbloquear usuario" : "Bloquear usuario"}
        variant={userToBlock?.isBlocked ? "primary" : "warning"}
        confirmText={userToBlock?.isBlocked ? "Desbloquear" : "Bloquear"}
        isLoading={isTogglingBlock}
        message={
          userToBlock?.isBlocked ? (
            <span>
              ¿Habilitar nuevamente el acceso para <strong>{userToBlock.name}</strong> (
              <code>{userToBlock.email}</code>)?
            </span>
          ) : (
            <span>
              ¿Bloquear a <strong>{userToBlock?.name}</strong> (<code>{userToBlock?.email}</code>)?
              Sus sesiones activas se cerrarán de inmediato y no podrá iniciar sesión.
            </span>
          )
        }
      />

      {/* Delete User with Typed Confirmation */}
      <ConfirmationModal
        isOpen={!!userToDelete}
        onClose={() => {
          if (!isDeletingUser) setUserToDelete(null);
        }}
        onConfirm={handleConfirmDeleteUser}
        title="Eliminar usuario"
        variant="danger"
        confirmText={
          userToDelete?.isSoleTenantUser ? "Eliminar usuario y tienda" : "Eliminar usuario"
        }
        isLoading={isDeletingUser}
        requiredConfirmText={userToDelete?.email}
        confirmInputLabel={
          <>
            Escribe el correo <code>{userToDelete?.email}</code> para confirmar
          </>
        }
        message={
          <span>
            Esta acción eliminará permanentemente la cuenta de{" "}
            <strong>{userToDelete?.name}</strong>.
            {userToDelete?.isSoleTenantUser && (
              <>
                {" "}
                Al ser el único usuario de <strong>{userToDelete.tenant.name}</strong>, también se
                eliminará la tienda <code>/{userToDelete.tenant.slug}</code> y su catálogo.
              </>
            )}
          </span>
        }
      />
    </div>
  );
}
