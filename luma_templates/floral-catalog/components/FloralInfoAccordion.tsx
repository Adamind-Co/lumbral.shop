"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ProductDetailsConfig, ProductRecommendationBlock } from "@/lib/types/product";
import { groupInfoBlocks } from "../utils/floral-mapping";
import styles from "./FloralCatalogProductDetail.module.css";

interface FloralInfoAccordionProps {
  details?: ProductDetailsConfig | null;
}

interface AccordionSection {
  key: string;
  title: string;
  blocks: ProductRecommendationBlock[];
}

/**
 * Desplegables de información del arreglo (Qué incluye, Cuidados, Entrega y bloques propios).
 * No renderiza nada si no hay información cargada.
 */
export function FloralInfoAccordion({ details }: FloralInfoAccordionProps) {
  const grouped = groupInfoBlocks(details);

  const sections: AccordionSection[] = [];
  if (grouped.includes.length > 0) {
    sections.push({ key: "includes", title: "Qué incluye", blocks: grouped.includes });
  }
  if (grouped.care.length > 0) {
    sections.push({ key: "care", title: "Cuidados", blocks: grouped.care });
  }
  if (grouped.delivery.length > 0) {
    sections.push({ key: "delivery", title: "Entrega", blocks: grouped.delivery });
  }
  for (const otherBlock of grouped.other) {
    sections.push({
      key: otherBlock.id,
      title: otherBlock.title,
      blocks: [otherBlock],
    });
  }

  const [openKeys, setOpenKeys] = useState<Record<string, boolean>>({});

  if (sections.length === 0) return null;

  const toggleSection = (key: string) => {
    setOpenKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className={styles.accordionSection} aria-label="Detalles del arreglo">
      {sections.map((section) => {
        const isOpen = Boolean(openKeys[section.key]);
        return (
          <div key={section.key} className={styles.accordionItem}>
            <button
              type="button"
              className={styles.accordionTrigger}
              aria-expanded={isOpen}
              onClick={() => toggleSection(section.key)}
            >
              <span className={styles.accordionTitle}>{section.title}</span>
              <ChevronDown
                size={18}
                strokeWidth={1.5}
                aria-hidden="true"
                className={isOpen ? styles.accordionIconOpen : styles.accordionIcon}
              />
            </button>

            {isOpen && (
              <div className={styles.accordionContent}>
                {section.blocks.map((block) => (
                  <div key={block.id} className={styles.accordionBlock}>
                    {section.blocks.length > 1 && block.title && (
                      <p className={styles.accordionSubheading}>{block.title}</p>
                    )}
                    {block.content && (
                      <p className={styles.accordionText}>{block.content}</p>
                    )}

                    {block.columns &&
                      block.columns.length > 0 &&
                      block.rows &&
                      block.rows.length > 0 && (
                        <div className={styles.tableWrap}>
                          <table className={styles.infoTable}>
                            <thead>
                              <tr>
                                <th>Referencia</th>
                                {block.columns.map((col, idx) => (
                                  <th key={idx}>{col}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {block.rows.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  <td>
                                    <strong>{row.label}</strong>
                                  </td>
                                  {block.columns!.map((_, cIdx) => (
                                    <td key={cIdx}>{row.values[cIdx] ?? "—"}</td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                    {block.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={block.imageUrl}
                        alt={block.title || section.title}
                        className={styles.accordionImage}
                        loading="lazy"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
