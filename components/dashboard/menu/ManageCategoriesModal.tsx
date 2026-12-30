import React, { useMemo, useState, useTransition } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { Input } from "@/components/ui/Input";
import { Pencil, Trash2, X, Plus, Loader2, Check, CornerDownRight } from "lucide-react";
import styles from "./ManageCategoriesModal.module.css";
import { toast } from "sonner";

interface Category {
  id: string;
  name: string;
  parentId?: string | null;
}

interface Props {
  isOpen: boolean;
  categories: Category[];
  onClose: () => void;
  onAddCategory: (
    name: string,
    parentId?: string | null
  ) => Promise<{ success: boolean; message?: string }>;
  onUpdateCategory: (id: string, name: string) => Promise<{ success: boolean; message?: string }>;
  onDeleteCategory: (id: string) => Promise<{ success: boolean; message?: string }>;
}

export function ManageCategoriesModal({
  isOpen,
  categories,
  onClose,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
}: Props) {
  const [newCatName, setNewCatName] = useState("");
  const [addingSubForId, setAddingSubForId] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const [isPending, startTransition] = useTransition();

  const rootCategories = useMemo(
    () => categories.filter((c) => !c.parentId),
    [categories]
  );

  const subCategoriesByParent = useMemo(() => {
    const map = new Map<string, Category[]>();
    for (const c of categories) {
      if (c.parentId) {
        const list = map.get(c.parentId) ?? [];
        list.push(c);
        map.set(c.parentId, list);
      }
    }
    return map;
  }, [categories]);

  if (!isOpen) return null;

  const handleAddRoot = () => {
    if (!newCatName.trim()) return;
    startTransition(async () => {
      const res = await onAddCategory(newCatName.trim(), null);
      if (res.success) {
        toast.success(res.message);
        setNewCatName("");
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleAddSub = (parentId: string) => {
    if (!newSubName.trim()) return;
    startTransition(async () => {
      const res = await onAddCategory(newSubName.trim(), parentId);
      if (res.success) {
        toast.success(res.message);
        setNewSubName("");
        setAddingSubForId(null);
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleUpdate = (id: string) => {
    if (!editName.trim()) return;
    startTransition(async () => {
      const res = await onUpdateCategory(id, editName.trim());
      if (res.success) {
        toast.success(res.message);
        setEditingId(null);
      } else {
        toast.error(res.message);
      }
    });
  };

  const handleDelete = (id: string) => {
    startTransition(async () => {
      const res = await onDeleteCategory(id);
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <>
    <Modal isOpen={isOpen} onClose={onClose} title="Categorías y subcategorías">
      <div className={styles.container}>
        <div className={styles.addSection}>
          <Input
            placeholder="Nueva categoría principal (ej. Ropa)..."
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            disabled={isPending}
            onKeyDown={(e) => e.key === "Enter" && handleAddRoot()}
          />
          <Button onClick={handleAddRoot} disabled={isPending || !newCatName.trim()}>
            {isPending ? <Loader2 size={16} className={styles.spin} /> : <Plus size={16} />}
            Agregar
          </Button>
        </div>

        <div className={styles.list}>
          {rootCategories.length === 0 ? (
            <p className={styles.empty}>No hay categorías creadas.</p>
          ) : (
            rootCategories.map((cat) => {
              const subs = subCategoriesByParent.get(cat.id) ?? [];
              return (
                <div key={cat.id} className={styles.row}>
                  {editingId === cat.id ? (
                    <div className={styles.editMode}>
                      <Input
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        disabled={isPending}
                        onKeyDown={(e) => e.key === "Enter" && handleUpdate(cat.id)}
                      />
                      <div className={styles.actions}>
                        <button
                          className={styles.iconBtn}
                          onClick={() => handleUpdate(cat.id)}
                          disabled={isPending}
                          title="Guardar"
                          type="button"
                        >
                          <Check size={16} color="#10b981" />
                        </button>
                        <button
                          className={styles.iconBtn}
                          onClick={() => setEditingId(null)}
                          disabled={isPending}
                          title="Cancelar"
                          type="button"
                        >
                          <X size={16} color="#64748b" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className={styles.viewMode}>
                      <span className={styles.name}>{cat.name}</span>
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.addSubBtn}
                          onClick={() => {
                            setAddingSubForId((prev) => (prev === cat.id ? null : cat.id));
                            setNewSubName("");
                          }}
                          disabled={isPending}
                        >
                          <Plus size={13} /> Subcategoría
                        </button>
                        <button
                          className={styles.iconBtn}
                          onClick={() => {
                            setEditingId(cat.id);
                            setEditName(cat.name);
                          }}
                          disabled={isPending}
                          title="Editar"
                          type="button"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          className={styles.iconBtn}
                          onClick={() => setToDelete(cat)}
                          aria-label={`Eliminar ${cat.name}`}
                          disabled={isPending}
                          title="Eliminar"
                          type="button"
                        >
                          <Trash2 size={15} color="#ef4444" />
                        </button>
                      </div>
                    </div>
                  )}

                  {subs.length > 0 && (
                    <div className={styles.subList}>
                      {subs.map((sub) => (
                        <div key={sub.id} className={styles.subRow}>
                          {editingId === sub.id ? (
                            <div className={styles.editMode}>
                              <Input
                                autoFocus
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                disabled={isPending}
                                onKeyDown={(e) => e.key === "Enter" && handleUpdate(sub.id)}
                              />
                              <div className={styles.actions}>
                                <button
                                  className={styles.iconBtn}
                                  onClick={() => handleUpdate(sub.id)}
                                  disabled={isPending}
                                  type="button"
                                >
                                  <Check size={15} color="#10b981" />
                                </button>
                                <button
                                  className={styles.iconBtn}
                                  onClick={() => setEditingId(null)}
                                  disabled={isPending}
                                  type="button"
                                >
                                  <X size={15} color="#64748b" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className={styles.viewMode}>
                              <span
                                className={styles.name}
                                style={{ fontSize: 13.5, display: "inline-flex", alignItems: "center", gap: 6 }}
                              >
                                <CornerDownRight size={13} color="#64748b" />
                                {sub.name}
                              </span>
                              <div className={styles.actions}>
                                <button
                                  className={styles.iconBtn}
                                  onClick={() => {
                                    setEditingId(sub.id);
                                    setEditName(sub.name);
                                  }}
                                  disabled={isPending}
                                  type="button"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  className={styles.iconBtn}
                                  onClick={() => setToDelete(sub)}
                                  aria-label={`Eliminar ${sub.name}`}
                                  disabled={isPending}
                                  type="button"
                                >
                                  <Trash2 size={14} color="#ef4444" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {addingSubForId === cat.id && (
                    <div className={styles.addSubBox}>
                      <Input
                        autoFocus
                        placeholder={`Nueva subcategoría en ${cat.name}...`}
                        value={newSubName}
                        onChange={(e) => setNewSubName(e.target.value)}
                        disabled={isPending}
                        onKeyDown={(e) => e.key === "Enter" && handleAddSub(cat.id)}
                      />
                      <Button
                        size="sm"
                        onClick={() => handleAddSub(cat.id)}
                        disabled={isPending || !newSubName.trim()}
                      >
                        Agregar
                      </Button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
      <ConfirmationModal
        isOpen={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) handleDelete(toDelete.id);
          setToDelete(null);
        }}
        title={toDelete?.parentId ? "¿Eliminar esta subcategoría?" : "¿Eliminar esta categoría?"}
        message={
          toDelete?.parentId
            ? `«${toDelete.name}» se eliminará y sus productos saldrán de tu tienda. Los productos no se borran: siguen en Productos.`
            : `«${toDelete?.name ?? ""}» y sus subcategorías se eliminarán y sus productos saldrán de tu tienda. Los productos no se borran: siguen en Productos.`
        }
        confirmText="Eliminar"
        variant="danger"
      />
    </>
  );
}
