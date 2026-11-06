/**
 * Adapter Payment Gateway Xendit.
 *
 * FASE MOCK: bila `XENDIT_SECRET_KEY` belum diset, sebuah invoice tiruan
 * dikembalikan agar alur booking tetap bisa diuji end-to-end tanpa akun Xendit.
 * Bila key tersedia, invoice asli dibuat lewat REST API Xendit.
 */

export interface CreateInvoiceInput {
  externalId: string;
  amount: number;
  description: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
}

export interface InvoiceResult {
  invoiceId: string;
  paymentUrl: string;
  /** true jika hanya invoice tiruan (mode mock), false jika dari Xendit asli. */
  mock: boolean;
}

const XENDIT_INVOICES_URL = 'https://api.xendit.co/v2/invoices';

export class XenditService {
  private get secretKey(): string | undefined {
    return process.env.XENDIT_SECRET_KEY;
  }

  async createInvoice(input: CreateInvoiceInput): Promise<InvoiceResult> {
    if (!this.secretKey) {
      // Mode mock — URL tiruan yang menyerupai checkout Xendit.
      return {
        invoiceId: `mock_${input.externalId}`,
        paymentUrl: `https://checkout.xendit.co/web/${input.externalId.toLowerCase()}`,
        mock: true,
      };
    }

    const response = await fetch(XENDIT_INVOICES_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${this.secretKey}:`).toString('base64')}`,
      },
      body: JSON.stringify({
        external_id: input.externalId,
        amount: input.amount,
        description: input.description,
        payer_email: input.customerEmail,
        customer: {
          given_names: input.customerName,
          mobile_number: input.customerPhone,
        },
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Xendit gagal membuat invoice (${response.status}): ${detail}`);
    }

    const data = (await response.json()) as { id: string; invoice_url: string };
    return { invoiceId: data.id, paymentUrl: data.invoice_url, mock: false };
  }
}

export const xenditService = new XenditService();
