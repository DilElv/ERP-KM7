/**
 * Pembuat berkas PDF sederhana (tabel) untuk laporan KM7.
 * Dipakai di sisi server (route handler) — jangan diimpor dari client.
 */

import PDFDocument from 'pdfkit';

export interface PdfColumn {
  header: string;
  width: number;
  align?: 'left' | 'right';
}

export interface PdfTableSpec {
  title: string;
  subtitle?: string;
  columns: PdfColumn[];
  rows: string[][];
  /** Baris total opsional (ditampilkan tebal di bawah tabel). */
  totalLabel?: string;
  totalValue?: string;
  footerNote?: string;
}

const MARGIN = 40;
const ROW_PADDING = 4;
const FONT_SIZE = 9;

/** Bangun PDF berisi satu tabel dengan header, baris, dan opsional baris total. */
export function buildTablePdf(spec: PdfTableSpec): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: MARGIN, layout: 'landscape' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - MARGIN * 2;
    const totalColsWidth = spec.columns.reduce((a, c) => a + c.width, 0);
    const scale = totalColsWidth > pageWidth ? pageWidth / totalColsWidth : 1;
    const cols = spec.columns.map((c) => ({ ...c, width: c.width * scale }));

    const drawHeaderText = () => {
      doc.font('Helvetica-Bold').fontSize(14).fillColor('#111111').text(spec.title, MARGIN, MARGIN);
      if (spec.subtitle) {
        doc.font('Helvetica').fontSize(9).fillColor('#666666').text(spec.subtitle, MARGIN, MARGIN + 20);
      }
      doc.fillColor('#000000');
    };

    const drawTableHeader = (y: number) => {
      let x = MARGIN;
      doc.font('Helvetica-Bold').fontSize(FONT_SIZE).fillColor('#111111');
      doc.rect(MARGIN, y - ROW_PADDING, pageWidth, FONT_SIZE + ROW_PADDING * 2).fill('#EDF3ED');
      doc.fillColor('#111111');
      for (const c of cols) {
        doc.text(c.header, x + 2, y, { width: c.width - 4, align: c.align ?? 'left' });
        x += c.width;
      }
      return y + FONT_SIZE + ROW_PADDING * 2;
    };

    drawHeaderText();
    let y = drawTableHeader(MARGIN + 42);

    doc.font('Helvetica').fontSize(FONT_SIZE).fillColor('#222222');
    const bottom = doc.page.height - MARGIN - 24;

    for (const row of spec.rows) {
      if (y > bottom) {
        doc.addPage();
        y = drawTableHeader(MARGIN);
        doc.font('Helvetica').fontSize(FONT_SIZE).fillColor('#222222');
      }
      let x = MARGIN;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        doc.text(String(row[i] ?? ''), x + 2, y, { width: c.width - 4, align: c.align ?? 'left' });
        x += c.width;
      }
      y += FONT_SIZE + ROW_PADDING * 2;
    }

    if (spec.totalLabel) {
      doc.moveTo(MARGIN, y).lineTo(MARGIN + pageWidth, y).strokeColor('#BBBBBB').stroke();
      y += ROW_PADDING;
      doc.font('Helvetica-Bold').fontSize(FONT_SIZE + 1).fillColor('#111111');
      doc.text(spec.totalLabel, MARGIN, y, { width: pageWidth - 120 });
      if (spec.totalValue) {
        doc.text(spec.totalValue, MARGIN + pageWidth - 160, y, { width: 160, align: 'right' });
      }
      y += FONT_SIZE + ROW_PADDING * 2;
    }

    if (spec.footerNote) {
      doc.font('Helvetica').fontSize(8).fillColor('#888888');
      doc.text(spec.footerNote, MARGIN, doc.page.height - MARGIN - 12, { width: pageWidth });
    }

    doc.end();
  });
}

/** Format angka rupiah. */
export function formatIdr(value: number): string {
  return `Rp ${value.toLocaleString('id-ID')}`;
}
