/**
 * E2E HTTP tests untuk lingkungan staging / QA yang sudah terisolasi.
 *
 * Tidak berjalan pada `npm test` tanpa variabel E2E_BASE_URL. Mutasi CMS dan
 * absensi juga dikunci dengan E2E_ALLOW_MUTATIONS=true karena keduanya menulis
 * data. Jangan arahkan mode mutasi ke produksi tanpa rencana pembersihan data
 * QA yang eksplisit.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

const baseUrl = process.env.E2E_BASE_URL?.replace(/\/$/, '');
const canRun = Boolean(baseUrl && process.env.E2E_ADMIN_EMAIL && process.env.E2E_ADMIN_PASSWORD && process.env.E2E_EMPLOYEE_EMAIL && process.env.E2E_EMPLOYEE_PASSWORD);
const allowMutations = process.env.E2E_ALLOW_MUTATIONS === 'true';
const allowPaymentMutations = process.env.E2E_ALLOW_PAYMENT_MUTATIONS === 'true';

class SessionClient {
  private readonly cookies = new Map<string, string>();

  async request(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (this.cookies.size) headers.set('cookie', [...this.cookies].map(([key, value]) => `${key}=${value}`).join('; '));
    const response = await fetch(`${baseUrl}${path}`, { ...init, headers, redirect: 'manual' });
    const setCookies = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : response.headers.get('set-cookie') ? [response.headers.get('set-cookie')!] : [];
    for (const cookie of setCookies) {
      const [pair] = cookie.split(';', 1);
      const index = pair.indexOf('=');
      if (index > 0) this.cookies.set(pair.slice(0, index), pair.slice(index + 1));
    }
    if (process.env.E2E_DEBUG === 'true') {
      console.log(`E2E ${init.method || 'GET'} ${path}: cookies=${[...this.cookies.keys()].join(',')}`);
    }
    return response;
  }

  async login(email: string, password: string) {
    const csrfResponse = await this.request('/api/auth/csrf');
    assert.equal(csrfResponse.status, 200, 'CSRF NextAuth harus tersedia');
    const csrf = await csrfResponse.json() as { csrfToken?: string };
    assert.ok(csrf.csrfToken, 'CSRF token harus tersedia');

    const form = new URLSearchParams({
      csrfToken: csrf.csrfToken,
      email,
      password,
      callbackUrl: `${baseUrl}/login`,
      json: 'true',
    });
    const callback = await this.request('/api/auth/callback/credentials', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'x-auth-return-redirect': '1',
      },
      body: form,
    });
    assert.equal(callback.status, 200, 'login kredensial harus diterima');
    const session = await this.request('/api/auth/session');
    assert.equal(session.status, 200, 'session login harus dapat dibaca');
    const body = await session.json() as { user?: { role?: string } };
    assert.ok(body.user?.role, 'session harus memuat role');
    return body.user.role;
  }
}

const admin = new SessionClient();
const employee = new SessionClient();

let loginPromise: Promise<void> | undefined;
function ensureSessions() {
  loginPromise ??= (async () => {
    const [adminRole, employeeRole] = await Promise.all([
      admin.login(process.env.E2E_ADMIN_EMAIL!, process.env.E2E_ADMIN_PASSWORD!),
      employee.login(process.env.E2E_EMPLOYEE_EMAIL!, process.env.E2E_EMPLOYEE_PASSWORD!),
    ]);
    assert.equal(adminRole, 'ADMIN');
    assert.equal(employeeRole, 'EMPLOYEE');
  })();
  return loginPromise;
}

test('E2E: API publik ulasan hanya mengembalikan APPROVED', { skip: !baseUrl }, async () => {
  const response = await fetch(`${baseUrl}/api/v1/reviews`);
  assert.equal(response.status, 200);
  const body = await response.json() as { success?: boolean; reviews?: Array<{ status: string }> };
  assert.equal(body.success, true);
  for (const review of body.reviews ?? []) {
    assert.equal(review.status, 'APPROVED');
  }
});

test('E2E: RBAC CMS menolak anonim dan karyawan, menerima admin', { skip: !canRun }, async () => {
  await ensureSessions();
  const anonymous = await fetch(`${baseUrl}/api/v1/admin/cms/pages/reviews/draft`);
  assert.equal(anonymous.status, 401);

  const employeeResponse = await employee.request('/api/v1/admin/cms/pages/reviews/draft');
  assert.equal(employeeResponse.status, 401);

  const adminResponse = await admin.request('/api/v1/admin/cms/pages/reviews/draft');
  assert.equal(adminResponse.status, 200);
  const body = await adminResponse.json() as { success?: boolean; page?: { key?: string } };
  assert.equal(body.success, true);
  assert.equal(body.page?.key, 'reviews');
});

test('E2E: regresi pembayaran menjaga proteksi admin dan tidak mengubah booking palsu', { skip: !canRun }, async () => {
  await ensureSessions();
  const anonymous = await fetch(`${baseUrl}/api/v1/bookings/E2E-NOT-A-BOOKING/confirm-payment`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ paymentMethod: 'TRANSFER' }),
  });
  assert.equal(anonymous.status, 401);

  const adminResponse = await admin.request('/api/v1/bookings/E2E-NOT-A-BOOKING/confirm-payment', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ paymentMethod: 'TRANSFER', note: 'E2E no-op' }),
  });
  assert.equal(adminResponse.status, 404, 'booking palsu tidak boleh membuat transaksi atau ledger');
});

test('E2E: publish lalu rollback draft CMS', { skip: !canRun || !allowMutations }, async () => {
  await ensureSessions();
  const key = process.env.E2E_CMS_PAGE_KEY || 'reviews';
  const beforeResponse = await admin.request(`/api/v1/admin/cms/pages/${key}/draft`);
  assert.equal(beforeResponse.status, 200);
  const beforeBody = await beforeResponse.json() as { page: { draft: unknown } };

  const publish = await admin.request(`/api/v1/admin/cms/pages/${key}/publish`, { method: 'POST' });
  assert.equal(publish.status, 200);
  const published = await publish.json() as { success?: boolean; page?: { published?: unknown } };
  assert.equal(published.success, true);
  assert.deepEqual(published.page?.published, beforeBody.page.draft);

  const publicPage = await fetch(`${baseUrl}/ulasan`);
  assert.equal(publicPage.status, 200);
  assert.match(await publicPage.text(), /ulasan/i);

  const revisionsResponse = await admin.request(`/api/v1/admin/cms/pages/${key}/draft`);
  const revisionsBody = await revisionsResponse.json() as { page: { revisions: Array<{ version: number }> } };
  const version = revisionsBody.page.revisions[0]?.version;
  assert.ok(Number.isInteger(version), 'publish harus membuat revision');

  const rollback = await admin.request(`/api/v1/admin/cms/pages/${key}/rollback`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version }),
  });
  assert.equal(rollback.status, 200);
  const rollbackBody = await rollback.json() as { success?: boolean; document?: unknown };
  assert.equal(rollbackBody.success, true);
  assert.deepEqual(rollbackBody.document, beforeBody.page.draft);
});

test('E2E: ulasan PENDING tidak tampil publik sampai APPROVED', { skip: !canRun || !allowMutations }, async () => {
  await ensureSessions();
  const marker = `E2E-${Date.now()}`;
  let reviewId: string | undefined;

  try {
    const submitted = await fetch(`${baseUrl}/api/v1/reviews`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        nama: 'QA E2E',
        rating: 5,
        komentar: `${marker} ulasan uji hanya boleh tampil setelah disetujui admin.`,
      }),
    });
    assert.equal(submitted.status, 201);
    const submittedBody = await submitted.json() as { review?: { id?: string; status?: string } };
    reviewId = submittedBody.review?.id;
    assert.ok(reviewId, 'ID ulasan baru harus dikembalikan');
    assert.equal(submittedBody.review?.status, 'PENDING');

    const before = await fetch(`${baseUrl}/api/v1/reviews`);
    assert.equal(before.status, 200);
    const beforeBody = await before.json() as { reviews?: Array<{ id: string; status: string }> };
    assert.ok(beforeBody.reviews?.every((review) => review.status === 'APPROVED'));
    assert.ok(!beforeBody.reviews?.some((review) => review.id === reviewId), 'ulasan PENDING tidak boleh tampil');

    const approved = await admin.request(`/api/v1/reviews/${reviewId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'APPROVED' }),
    });
    assert.equal(approved.status, 200);

    const after = await fetch(`${baseUrl}/api/v1/reviews`);
    assert.equal(after.status, 200);
    const afterBody = await after.json() as { reviews?: Array<{ id: string; status: string }> };
    assert.ok(afterBody.reviews?.every((review) => review.status === 'APPROVED'));
    assert.ok(afterBody.reviews?.some((review) => review.id === reviewId), 'ulasan APPROVED harus tampil');
  } finally {
    if (reviewId) {
      await admin.request(`/api/v1/reviews/${reviewId}`, { method: 'DELETE' });
    }
  }
});

test('E2E: clock-in dan clock-out akun QA', { skip: !canRun || !allowMutations }, async () => {
  await ensureSessions();
  // Jam perangkat penguji bisa berbeda dari server produksi; ambil waktu resmi
  // server supaya validasi anti-backdate tidak menolak permintaan yang sah.
  const timeResponse = await employee.request('/api/v1/hris/time');
  assert.equal(timeResponse.status, 200);
  const { serverTime } = await timeResponse.json() as { serverTime: string };
  const timestamp = serverTime;
  const clockIn = await employee.request('/api/v1/hris/clock-in', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ photoUrl: '/background.jpg', deviceTimestamp: timestamp }),
  });
  assert.equal(clockIn.status, 200);
  const clockInBody = await clockIn.json() as { success?: boolean };
  assert.equal(clockInBody.success, true);

  const clockOut = await employee.request('/api/v1/hris/clock-out', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ photoUrl: '/background.jpg', deviceTimestamp: timestamp }),
  });
  assert.equal(clockOut.status, 200);
  const clockOutBody = await clockOut.json() as { success?: boolean };
  assert.equal(clockOutBody.success, true);
});

test('E2E: DP, pelunasan, dan reversal pembayaran manual (staging saja)', {
  skip: !canRun || !allowMutations || !allowPaymentMutations,
}, async () => {
  await ensureSessions();
  const date = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  // Transaksi ledger dicatat pada waktu verifikasi (hari ini WIB), bukan tanggal booking.
  const paymentDate = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const suffix = String(Date.now()).slice(-7);
  const created = await admin.request('/api/v1/bookings/manual', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      field: 'B',
      date,
      startHour: 9,
      endHour: 11,
      customerName: 'QA E2E Payment',
      customerPhone: `0812${suffix}`,
      note: 'E2E payment mutation; aman dibersihkan di staging',
    }),
  });
  assert.equal(created.status, 201, 'booking manual QA harus dibuat');
  const createdBody = await created.json() as { success?: boolean; bookingCode?: string };
  assert.equal(createdBody.success, true);
  const bookingCode = createdBody.bookingCode;
  assert.ok(bookingCode, 'bookingCode harus dikembalikan');

  const first = await admin.request(`/api/v1/bookings/${encodeURIComponent(bookingCode)}/installments`);
  assert.equal(first.status, 200);
  const firstBody = await first.json() as {
    totalAmount: number;
    remainingAmount: number;
    installments: Array<{ id: string; kind: string; status: string; amount: number }>;
  };
  const dp = firstBody.installments.find((item) => item.kind === 'DP');
  const settlement = firstBody.installments.find((item) => item.kind === 'SETTLEMENT');
  assert.ok(dp, 'booking harus memiliki tahap DP');
  assert.ok(settlement, 'booking harus memiliki tahap pelunasan');
  assert.equal(firstBody.remainingAmount, firstBody.totalAmount);

  const dpPaid = await admin.request(`/api/v1/bookings/${encodeURIComponent(bookingCode)}/confirm-payment`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ paymentMethod: 'TRANSFER', paymentStage: 'DP', note: 'E2E DP' }),
  });
  assert.equal(dpPaid.status, 200);
  const dpBody = await dpPaid.json() as { success?: boolean; installment?: { kind?: string; status?: string } };
  assert.equal(dpBody.success, true);
  assert.equal(dpBody.installment?.kind, 'DP');
  assert.equal(dpBody.installment?.status, 'VERIFIED');

  const afterDp = await admin.request(`/api/v1/bookings/${encodeURIComponent(bookingCode)}/installments`);
  const afterDpBody = await afterDp.json() as {
    remainingAmount: number;
    installments: Array<{ id: string; kind: string; status: string }>;
  };
  assert.ok(afterDpBody.remainingAmount > 0, 'setelah DP masih ada sisa pelunasan');
  const settlementAfterDp = afterDpBody.installments.find((item) => item.kind === 'SETTLEMENT');
  assert.ok(settlementAfterDp);

  const settled = await admin.request(`/api/v1/bookings/${encodeURIComponent(bookingCode)}/confirm-payment`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ paymentMethod: 'TRANSFER', paymentStage: 'SETTLEMENT', note: 'E2E pelunasan' }),
  });
  assert.equal(settled.status, 200);
  const settledBody = await settled.json() as { success?: boolean; installment?: { kind?: string; status?: string } };
  assert.equal(settledBody.success, true);
  assert.equal(settledBody.installment?.kind, 'SETTLEMENT');
  assert.equal(settledBody.installment?.status, 'VERIFIED');

  const afterSettlement = await admin.request(`/api/v1/bookings/${encodeURIComponent(bookingCode)}/installments`);
  const afterSettlementBody = await afterSettlement.json() as {
    remainingAmount: number;
    installments: Array<{ id: string; kind: string; status: string }>;
  };
  assert.equal(afterSettlementBody.remainingAmount, 0, 'setelah pelunasan sisa harus nol');
  assert.ok(afterSettlementBody.installments.every((item) => item.status === 'VERIFIED'));

  const paidList = await admin.request(`/api/v1/bookings?scope=admin&date=${date}`);
  assert.equal(paidList.status, 200);
  const paidListBody = await paidList.json() as { bookings?: Array<{ bookingCode: string; status: string }> };
  assert.equal(paidListBody.bookings?.find((booking) => booking.bookingCode === bookingCode)?.status, 'PAID');

  const ledger = await admin.request(`/api/v1/analytics/transactions?date=${paymentDate}`);
  assert.equal(ledger.status, 200);
  const ledgerBody = await ledger.json() as { rows?: Array<{ Deskripsi: string; Nominal: number }> };
  assert.ok(
    ledgerBody.rows?.some((row) => row.Deskripsi.includes(bookingCode!) && row.Nominal > 0),
    'verifikasi DP/pelunasan harus membuat baris pemasukan ledger'
  );

  const voided = await admin.request(`/api/v1/bookings/${encodeURIComponent(bookingCode)}/installments`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      installmentId: settlementAfterDp!.id,
      action: 'VOID',
      note: 'E2E reversal pelunasan',
    }),
  });
  assert.equal(voided.status, 200);
  const voidedBody = await voided.json() as { success?: boolean };
  assert.equal(voidedBody.success, true);

  const afterVoid = await admin.request(`/api/v1/bookings/${encodeURIComponent(bookingCode)}/installments`);
  const afterVoidBody = await afterVoid.json() as {
    remainingAmount: number;
    installments: Array<{ id: string; kind: string; status: string }>;
  };
  assert.ok(afterVoidBody.remainingAmount > 0, 'reversal harus mengembalikan sisa pelunasan');
  assert.notEqual(
    afterVoidBody.installments.find((item) => item.kind === 'SETTLEMENT')?.status,
    'VERIFIED'
  );

  const reversal = await admin.request(`/api/v1/analytics/transactions?date=${paymentDate}`);
  const reversalBody = await reversal.json() as { rows?: Array<{ Deskripsi: string; Nominal: number }> };
  assert.ok(
    reversalBody.rows?.some((row) => row.Deskripsi.includes('Reversal') && row.Deskripsi.includes(bookingCode!) && row.Nominal < 0),
    'reversal harus membuat baris ledger negatif'
  );
});
