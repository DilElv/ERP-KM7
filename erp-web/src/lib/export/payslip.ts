import PDFDocument from 'pdfkit';

export interface PayslipData {
  company: string;
  period: string;
  employeeName: string;
  position: string;
  employeePhone: string;
  status: string;
  paidAt: string | null;
  baseSalary: number;
  allowance: number;
  deduction: number;
  bpjsKesehatan: number;
  bpjsKetenagakerjaan: number;
  taxPph21: number;
  workDays: number;
  netAmount: number;
  note: string | null;
  ledgerCode: string;
}

const rupiah = (value: number) => `Rp ${value.toLocaleString('id-ID')}`;

/** Slip gaji PDF A4 portrait sederhana (server-only). */
export function buildPayslipPdf(data: PayslipData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 96;

    doc.fillColor('#0A1A2F').fontSize(18).font('Helvetica-Bold').text(data.company);
    doc.moveDown(0.2);
    doc.fillColor('#5C6B7F').fontSize(10).font('Helvetica').text('Slip Gaji Karyawan');
    doc.moveDown(1);

    doc.fillColor('#0A1A2F').fontSize(13).font('Helvetica-Bold').text(`Periode ${data.period}`);
    doc.moveDown(0.6);

    const info: Array<[string, string]> = [
      ['Nama', data.employeeName],
      ['Posisi', data.position],
      ['No. WhatsApp', data.employeePhone],
      ['Status', data.status === 'PAID' ? 'Dibayar' : 'Belum dibayar'],
      ['Tanggal bayar', data.paidAt ? new Date(data.paidAt).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'],
      ['Hari kerja', String(data.workDays || '-')],
      ['Buku kas', data.ledgerCode === 'KAS_PARKIR' ? 'Kas Parkir' : 'Kas Lapangan'],
    ];
    for (const [label, value] of info) {
      doc.fontSize(10).font('Helvetica').fillColor('#5C6B7F').text(`${label}: `, { continued: true });
      doc.font('Helvetica-Bold').fillColor('#0A1A2F').text(value);
    }

    doc.moveDown(1);
    const rows: Array<[string, number]> = [
      ['Gaji pokok', data.baseSalary],
      ['Tunjangan', data.allowance],
      ['Potongan lain', -data.deduction],
      ['BPJS Kesehatan', -data.bpjsKesehatan],
      ['BPJS Ketenagakerjaan', -data.bpjsKetenagakerjaan],
      ['PPh 21', -data.taxPph21],
    ];

    const tableTop = doc.y;
    const labelWidth = pageWidth - 160;
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#0A1A2F');
    doc.text('Komponen', 48, tableTop);
    doc.text('Nominal', 48 + labelWidth, tableTop, { width: 160, align: 'right' });
    doc.moveTo(48, tableTop + 16).lineTo(48 + pageWidth, tableTop + 16).strokeColor('#DCE5EE').stroke();

    let y = tableTop + 24;
    for (const [label, amount] of rows) {
      if (amount === 0) continue;
      doc.fontSize(10).font('Helvetica').fillColor('#3E4F63');
      doc.text(label, 48, y, { width: labelWidth });
      doc.fillColor(amount < 0 ? '#B42318' : '#0A1A2F').text(rupiah(Math.abs(amount)), 48 + labelWidth, y, {
        width: 160,
        align: 'right',
      });
      y += 20;
    }

    doc.moveTo(48, y + 4).lineTo(48 + pageWidth, y + 4).strokeColor('#DCE5EE').stroke();
    y += 16;
    doc.fontSize(12).font('Helvetica-Bold').fillColor('#0A1A2F');
    doc.text('Gaji bersih', 48, y, { width: labelWidth });
    doc.fillColor('#0B8A66').text(rupiah(data.netAmount), 48 + labelWidth, y, { width: 160, align: 'right' });

    if (data.note) {
      y += 36;
      doc.fontSize(9).font('Helvetica').fillColor('#5C6B7F').text(`Catatan: ${data.note}`, 48, y, {
        width: pageWidth,
      });
    }

    doc.fontSize(8).fillColor('#9AA8B8').text(
      `Dibuat otomatis oleh KM7 ERP pada ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB.`,
      48,
      doc.page.height - 70,
      { width: pageWidth, align: 'center' }
    );

    doc.end();
  });
}
