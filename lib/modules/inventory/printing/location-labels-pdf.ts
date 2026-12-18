import QRCode from "qrcode";
import { jsPDF } from "jspdf";

export type LocationLabelFormat = "thermal_100x50" | "thermal_50x25" | "a4_grid";

export interface PrintableLocationLabel {
  id: string;
  code: string;
  barcodeValue: string;
  name: string;
  locationType: string;
  warehouseCode: string;
  warehouseName: string;
}

export interface LabelLayoutMetrics {
  pageWidthMm: number;
  pageHeightMm: number;
  columns: number;
  rows: number;
  perPage: number;
  labelWidthMm: number;
  labelHeightMm: number;
  marginXMm: number;
  marginYMm: number;
  gapXMm: number;
  gapYMm: number;
}

export function getLabelLayoutMetrics(format: LocationLabelFormat): LabelLayoutMetrics {
  if (format === "thermal_100x50") {
    return {
      pageWidthMm: 100,
      pageHeightMm: 50,
      columns: 1,
      rows: 1,
      perPage: 1,
      labelWidthMm: 100,
      labelHeightMm: 50,
      marginXMm: 0,
      marginYMm: 0,
      gapXMm: 0,
      gapYMm: 0,
    };
  }
  if (format === "thermal_50x25") {
    return {
      pageWidthMm: 50,
      pageHeightMm: 25,
      columns: 1,
      rows: 1,
      perPage: 1,
      labelWidthMm: 50,
      labelHeightMm: 25,
      marginXMm: 0,
      marginYMm: 0,
      gapXMm: 0,
      gapYMm: 0,
    };
  }
  // A4 3x7 = 21 labels per sheet
  return {
    pageWidthMm: 210,
    pageHeightMm: 297,
    columns: 3,
    rows: 7,
    perPage: 21,
    labelWidthMm: 63,
    labelHeightMm: 38,
    marginXMm: 7.5,
    marginYMm: 11,
    gapXMm: 3,
    gapYMm: 2,
  };
}

export function chunkLabelsForPages<T>(items: T[], perPage: number): T[][] {
  if (perPage <= 0 || items.length === 0) return [];
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += perPage) {
    pages.push(items.slice(i, i + perPage));
  }
  return pages;
}

/**
 * Generates a printable PDF containing scannable QR codes and human-readable bin codes
 * for the selected storage locations.
 */
export async function generateLocationLabelsPdf(
  labels: PrintableLocationLabel[],
  format: LocationLabelFormat
): Promise<Blob> {
  if (labels.length === 0) {
    throw new Error("Selecciona al menos una ubicación para imprimir.");
  }

  const metrics = getLabelLayoutMetrics(format);
  const orientation = metrics.pageWidthMm > metrics.pageHeightMm ? "landscape" : "portrait";
  const doc = new jsPDF({
    orientation,
    unit: "mm",
    format: [metrics.pageWidthMm, metrics.pageHeightMm],
  });

  const qrImages = await Promise.all(
    labels.map((label) =>
      QRCode.toDataURL(label.barcodeValue, {
        width: 240,
        margin: 1,
        errorCorrectionLevel: "M",
      })
    )
  );

  const pages = chunkLabelsForPages(
    labels.map((label, idx) => ({ label, qrDataUrl: qrImages[idx] })),
    metrics.perPage
  );

  pages.forEach((pageItems, pageIdx) => {
    if (pageIdx > 0) {
      doc.addPage([metrics.pageWidthMm, metrics.pageHeightMm], orientation);
    }

    pageItems.forEach(({ label, qrDataUrl }, slotIdx) => {
      const col = slotIdx % metrics.columns;
      const row = Math.floor(slotIdx / metrics.columns);
      const x = metrics.marginXMm + col * (metrics.labelWidthMm + metrics.gapXMm);
      const y = metrics.marginYMm + row * (metrics.labelHeightMm + metrics.gapYMm);

      if (format === "a4_grid") {
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.2);
        doc.rect(x, y, metrics.labelWidthMm, metrics.labelHeightMm);
      }

      if (format === "thermal_100x50") {
        doc.addImage(qrDataUrl, "PNG", x + 4, y + 6, 38, 38);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(`${label.warehouseCode} · ${label.locationType}`, x + 46, y + 12);

        doc.setFontSize(22);
        doc.setTextColor(15, 23, 42);
        doc.text(label.code, x + 46, y + 24, { maxWidth: 50 });

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(51, 65, 85);
        doc.text(label.name, x + 46, y + 34, { maxWidth: 50 });
        doc.setFontSize(7);
        doc.text(label.barcodeValue, x + 46, y + 43, { maxWidth: 50 });
      } else if (format === "thermal_50x25") {
        doc.addImage(qrDataUrl, "PNG", x + 2, y + 2.5, 20, 20);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.5);
        doc.setTextColor(71, 85, 105);
        doc.text(label.warehouseCode, x + 24, y + 7);

        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(label.code, x + 24, y + 14, { maxWidth: 24 });

        doc.setFont("helvetica", "normal");
        doc.setFontSize(6);
        doc.text(label.locationType, x + 24, y + 20, { maxWidth: 24 });
      } else {
        // A4 grid 63x38mm
        doc.addImage(qrDataUrl, "PNG", x + 3, y + 5, 24, 24);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(71, 85, 105);
        doc.text(`${label.warehouseCode} · ${label.locationType}`, x + 29, y + 9, {
          maxWidth: 31,
        });

        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text(label.code, x + 29, y + 17, { maxWidth: 31 });

        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.5);
        doc.setTextColor(71, 85, 105);
        doc.text(label.name, x + 29, y + 24, { maxWidth: 31 });
        doc.setFontSize(5.5);
        doc.text(label.barcodeValue, x + 3, y + 34, { maxWidth: 57 });
      }
    });
  });

  return doc.output("blob");
}
