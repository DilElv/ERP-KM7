/**
 * Manajemen pool API key Gemini.
 *
 * Aturan:
 *  - Maksimal 4 key: 1 utama (priority 0) + 3 cadangan.
 *  - Key disimpan terenkripsi dan hanya 4 karakter akhir yang ditampilkan.
 *  - Saat kuota habis (429), key masuk COOLDOWN lalu sistem memakai key
 *    berikutnya. Saat semua key tidak tersedia, agent memakai rule-based.
 */

import { prisma } from '@/lib/prisma';
import { decryptSecret, encryptSecret, keyLast4 } from '@/lib/ai-crypto';

export const MAX_AI_KEYS = 4;
export const DEFAULT_COOLDOWN_MS = 10 * 60 * 1000;

export interface AiKeyView {
  id: string;
  label: string;
  projectLabel: string | null;
  maskedKey: string;
  status: string;
  priority: number;
  cooldownUntil: string | null;
  failureCount: number;
  lastUsedAt: string | null;
  lastTestedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface AiKeyCandidate {
  id: string | null;
  label: string;
  apiKey: string;
  source: 'database' | 'environment';
}

function toView(row: {
  id: string;
  label: string;
  projectLabel: string | null;
  keyLast4: string;
  status: string;
  priority: number;
  cooldownUntil: Date | null;
  failureCount: number;
  lastUsedAt: Date | null;
  lastTestedAt: Date | null;
  lastError: string | null;
  createdAt: Date;
}): AiKeyView {
  return {
    id: row.id,
    label: row.label,
    projectLabel: row.projectLabel,
    maskedKey: `••••••••${row.keyLast4}`,
    status: row.status,
    priority: row.priority,
    cooldownUntil: row.cooldownUntil?.toISOString() ?? null,
    failureCount: row.failureCount,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    lastTestedAt: row.lastTestedAt?.toISOString() ?? null,
    lastError: row.lastError,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Kembalikan key yang cooldown-nya sudah lewat menjadi ACTIVE. */
async function releaseExpiredCooldowns(): Promise<void> {
  await prisma.aiProviderKey.updateMany({
    where: {
      status: 'COOLDOWN',
      cooldownUntil: { lte: new Date() },
    },
    data: { status: 'ACTIVE', cooldownUntil: null },
  });
}

export async function listAiKeys(): Promise<AiKeyView[]> {
  await releaseExpiredCooldowns();
  const rows = await prisma.aiProviderKey.findMany({
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
  });
  return rows.map(toView);
}

export async function isAiKeyPoolFull(): Promise<boolean> {
  const count = await prisma.aiProviderKey.count();
  return count >= MAX_AI_KEYS;
}

export async function createAiKey(input: {
  label: string;
  projectLabel?: string | null;
  apiKey: string;
  createdById?: string | null;
}): Promise<AiKeyView> {
  const apiKey = input.apiKey.trim();
  if (apiKey.length < 20) {
    throw new Error('API key terlalu pendek. Tempel key lengkap dari Google AI Studio.');
  }

  const count = await prisma.aiProviderKey.count();
  if (count >= MAX_AI_KEYS) {
    throw new Error(`Maksimal ${MAX_AI_KEYS} API key (1 utama + 3 cadangan).`);
  }

  const maxPriority = await prisma.aiProviderKey.aggregate({ _max: { priority: true } });
  const priority = count === 0 ? 0 : Math.max(1, (maxPriority._max.priority ?? 0) + 1);

  const row = await prisma.aiProviderKey.create({
    data: {
      label: input.label.trim() || `Gemini Key ${count + 1}`,
      projectLabel: input.projectLabel?.trim() || null,
      encryptedKey: encryptSecret(apiKey),
      keyLast4: keyLast4(apiKey),
      status: 'ACTIVE',
      priority,
      createdById: input.createdById ?? null,
    },
  });

  return toView(row);
}

export async function updateAiKeyAction(
  id: string,
  action: 'activate' | 'disable' | 'make_primary'
): Promise<AiKeyView | null> {
  const existing = await prisma.aiProviderKey.findUnique({ where: { id } });
  if (!existing) return null;

  if (action === 'activate') {
    const row = await prisma.aiProviderKey.update({
      where: { id },
      data: {
        status: 'ACTIVE',
        cooldownUntil: null,
        failureCount: 0,
        lastError: null,
      },
    });
    return toView(row);
  }

  if (action === 'disable') {
    const row = await prisma.aiProviderKey.update({
      where: { id },
      data: { status: 'DISABLED', cooldownUntil: null },
    });
    return toView(row);
  }

  // Jadikan key utama: priority 0, key lain digeser ke belakang.
  const row = await prisma.$transaction(async (tx) => {
    await tx.aiProviderKey.updateMany({
      where: { id: { not: id }, priority: { gte: 0 } },
      data: { priority: { increment: 1 } },
    });
    return tx.aiProviderKey.update({
      where: { id },
      data: { priority: 0, status: 'ACTIVE', cooldownUntil: null, lastError: null },
    });
  });

  return toView(row);
}

export async function deleteAiKey(id: string): Promise<boolean> {
  const result = await prisma.aiProviderKey.deleteMany({ where: { id } });
  if (result.count === 0) return false;

  // Pastikan selalu ada key utama setelah penghapusan.
  const primary = await prisma.aiProviderKey.findFirst({ where: { priority: 0 } });
  if (!primary) {
    const next = await prisma.aiProviderKey.findFirst({
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
    if (next) {
      await prisma.aiProviderKey.update({ where: { id: next.id }, data: { priority: 0 } });
    }
  }

  return true;
}

export async function getAiKeyRaw(
  id: string
): Promise<{ id: string; label: string; apiKey: string; status: string } | null> {
  const row = await prisma.aiProviderKey.findUnique({ where: { id } });
  if (!row) return null;
  try {
    return {
      id: row.id,
      label: row.label,
      apiKey: decryptSecret(row.encryptedKey),
      status: row.status,
    };
  } catch {
    return null;
  }
}

/**
 * Kandidat key untuk satu request, urut prioritas. Key COOLDOWN yang sudah
 * lewat waktunya otomatis diaktifkan kembali. Bila database kosong, pakai
 * `GOOGLE_GENERATIVE_AI_API_KEY` dari environment sebagai fallback.
 */
export async function getAiKeyCandidates(): Promise<AiKeyCandidate[]> {
  await releaseExpiredCooldowns();

  const rows = await prisma.aiProviderKey.findMany({
    where: { status: { in: ['ACTIVE', 'COOLDOWN'] } },
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
  });

  const now = Date.now();
  const candidates: AiKeyCandidate[] = [];

  for (const row of rows) {
    if (row.status === 'COOLDOWN' && row.cooldownUntil && row.cooldownUntil.getTime() > now) {
      continue;
    }
    try {
      candidates.push({
        id: row.id,
        label: row.label,
        apiKey: decryptSecret(row.encryptedKey),
        source: 'database',
      });
    } catch (err) {
      console.error('[ai-keys] gagal mendekripsi key', row.id, err);
      await prisma.aiProviderKey.update({
        where: { id: row.id },
        data: {
          status: 'INVALID',
          lastError: 'Gagal mendekripsi key. Periksa AI_KEY_ENCRYPTION_SECRET.',
        },
      });
    }
  }

  if (candidates.length === 0) {
    const envKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
    if (envKey) {
      candidates.push({
        id: null,
        label: 'Environment',
        apiKey: envKey,
        source: 'environment',
      });
    }
  }

  return candidates;
}

export async function markAiKeyCooldown(
  id: string,
  until: Date,
  message: string
): Promise<void> {
  await prisma.aiProviderKey.update({
    where: { id },
    data: {
      status: 'COOLDOWN',
      cooldownUntil: until,
      failureCount: { increment: 1 },
      lastError: message.slice(0, 500),
    },
  });
}

export async function markAiKeyInvalid(id: string, message: string): Promise<void> {
  await prisma.aiProviderKey.update({
    where: { id },
    data: {
      status: 'INVALID',
      cooldownUntil: null,
      failureCount: { increment: 1 },
      lastError: message.slice(0, 500),
    },
  });
}

export async function markAiKeySuccess(id: string): Promise<void> {
  await prisma.aiProviderKey.update({
    where: { id },
    data: {
      status: 'ACTIVE',
      cooldownUntil: null,
      failureCount: 0,
      lastError: null,
      lastUsedAt: new Date(),
    },
  });
}

export async function markAiKeyTestResult(
  id: string,
  ok: boolean,
  message: string | null
): Promise<void> {
  await prisma.aiProviderKey.update({
    where: { id },
    data: {
      lastTestedAt: new Date(),
      lastError: message?.slice(0, 500) ?? null,
      ...(ok ? {} : { status: 'INVALID', cooldownUntil: null }),
    },
  });
}

export interface AiUsageInput {
  model: string;
  keyId?: string | null;
  keyLabel?: string | null;
  phone?: string | null;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number;
  latencyMs?: number;
  status: 'SUCCESS' | 'RATE_LIMITED' | 'INVALID_KEY' | 'ERROR' | 'FALLBACK';
  errorCode?: string | null;
}

export async function recordAiUsage(input: AiUsageInput): Promise<void> {
  try {
    await prisma.aiUsageLog.create({
      data: {
        provider: 'google',
        model: input.model,
        keyId: input.keyId ?? null,
        keyLabel: input.keyLabel ?? null,
        phone: input.phone ?? null,
        inputTokens: input.inputTokens ?? 0,
        outputTokens: input.outputTokens ?? 0,
        totalTokens: input.totalTokens ?? 0,
        estimatedCostUsd: input.estimatedCostUsd ?? 0,
        latencyMs: input.latencyMs ?? null,
        status: input.status,
        errorCode: input.errorCode?.slice(0, 200) ?? null,
      },
    });
  } catch (err) {
    console.error('[ai-usage] gagal mencatat pemakaian:', err);
  }
}

/** Awal hari menurut WIB, dikembalikan sebagai Date UTC. */
export function startOfTodayWib(date: Date = new Date()): Date {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wib = new Date(date.getTime() + wibOffsetMs);
  wib.setUTCHours(0, 0, 0, 0);
  return new Date(wib.getTime() - wibOffsetMs);
}

export async function countAiCallsForPhoneToday(phone: string): Promise<number> {
  return prisma.aiUsageLog.count({
    where: {
      phone,
      status: 'SUCCESS',
      createdAt: { gte: startOfTodayWib() },
    },
  });
}

export interface AiUsageSummary {
  totals: {
    requests: number;
    success: number;
    fallback: number;
    errors: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
  };
  today: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  byDay: Array<{ date: string; requests: number; totalTokens: number; fallback: number }>;
  recent: Array<{
    id: string;
    model: string;
    keyLabel: string | null;
    phone: string | null;
    totalTokens: number;
    status: string;
    createdAt: string;
  }>;
}

export async function getAiUsageSummary(days = 7): Promise<AiUsageSummary> {
  const safeDays = Math.min(Math.max(Math.trunc(days), 1), 30);
  const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const todayStart = startOfTodayWib();

  const [logs, recent] = await Promise.all([
    prisma.aiUsageLog.findMany({
      where: { createdAt: { gte: since } },
      select: {
        totalTokens: true,
        inputTokens: true,
        outputTokens: true,
        estimatedCostUsd: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.aiUsageLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        model: true,
        keyLabel: true,
        phone: true,
        totalTokens: true,
        status: true,
        createdAt: true,
      },
    }),
  ]);

  const totals = {
    requests: logs.length,
    success: 0,
    fallback: 0,
    errors: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
  };

  const today = {
    requests: 0,
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  };

  const byDayMap = new Map<string, { requests: number; totalTokens: number; fallback: number }>();

  for (const log of logs) {
    totals.inputTokens += log.inputTokens;
    totals.outputTokens += log.outputTokens;
    totals.totalTokens += log.totalTokens;
    totals.estimatedCostUsd += log.estimatedCostUsd;
    if (log.status === 'SUCCESS') totals.success += 1;
    else if (log.status === 'FALLBACK') totals.fallback += 1;
    else totals.errors += 1;

    if (log.createdAt >= todayStart) {
      today.requests += 1;
      today.inputTokens += log.inputTokens;
      today.outputTokens += log.outputTokens;
      today.totalTokens += log.totalTokens;
    }

    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
    }).format(log.createdAt);
    const bucket = byDayMap.get(day) ?? { requests: 0, totalTokens: 0, fallback: 0 };
    bucket.requests += 1;
    bucket.totalTokens += log.totalTokens;
    if (log.status === 'FALLBACK') bucket.fallback += 1;
    byDayMap.set(day, bucket);
  }

  return {
    totals,
    today,
    byDay: Array.from(byDayMap.entries())
      .map(([date, value]) => ({ date, ...value }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    recent: recent.map((row) => ({
      id: row.id,
      model: row.model,
      keyLabel: row.keyLabel,
      phone: row.phone,
      totalTokens: row.totalTokens,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}
