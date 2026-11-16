/**
 * Pengaturan layanan yang dapat diubah Admin dari dashboard.
 *
 * Nilai disimpan di tabel `system_settings`. Bila tabel/belum ada nilai,
 * layanan dianggap MATI agar aman (tidak ada auto-reply atau sinkronisasi
 * yang berjalan tanpa persetujuan Admin).
 */

import { prisma } from '@/lib/prisma';

export const SETTING_WA_BOT_ENABLED = 'wa_bot_enabled';
export const SETTING_SHEETS_SYNC_ENABLED = 'sheets_sync_enabled';
export const SETTING_AI_ENABLED = 'ai_enabled';
export const SETTING_AI_DAILY_LIMIT_PER_PHONE = 'ai_daily_limit_per_phone';
export const SETTING_AI_PRIMARY_MODEL = 'ai_primary_model';
export const SETTING_AI_FALLBACK_MODEL = 'ai_fallback_model';
export const SETTING_CASH_CLOSE_DAY = 'cash_close_day';
export const SETTING_CASH_CLOSE_HOUR = 'cash_close_hour';
export const SETTING_CASH_CLOSE_MINUTE = 'cash_close_minute';

export interface CashCloseSettings {
  day: number;
  hour: number;
  minute: number;
}

export async function getCashCloseSettings(): Promise<CashCloseSettings> {
  const [day, hour, minute] = await Promise.all([
    readCashCloseNumber(SETTING_CASH_CLOSE_DAY, 28, 1, 28),
    readCashCloseNumber(SETTING_CASH_CLOSE_HOUR, 23, 0, 23),
    readCashCloseNumber(SETTING_CASH_CLOSE_MINUTE, 59, 0, 59),
  ]);
  return { day, hour, minute };
}

async function readCashCloseNumber(key: string, fallback: number, min: number, max: number): Promise<number> {
  const raw = await readString(key, String(fallback));
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

export const DEFAULT_AI_PRIMARY_MODEL =
  process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
export const DEFAULT_AI_FALLBACK_MODEL =
  process.env.GEMINI_FALLBACK_MODEL?.trim() || 'gemini-3.1-flash-lite';
export const DEFAULT_AI_DAILY_LIMIT_PER_PHONE = 30;

export interface ServiceSettings {
  waBotEnabled: boolean;
  sheetsSyncEnabled: boolean;
}

const DEFAULTS: ServiceSettings = {
  waBotEnabled: false,
  sheetsSyncEnabled: false,
};

async function readBoolean(key: string, fallback: boolean): Promise<boolean> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key } });
    if (!row) return fallback;
    return row.value === 'true' || row.value === '1';
  } catch (err) {
    console.error(`[settings] gagal membaca ${key}:`, err);
    return fallback;
  }
}

export async function getServiceSettings(): Promise<ServiceSettings> {
  const [waBotEnabled, sheetsSyncEnabled] = await Promise.all([
    readBoolean(SETTING_WA_BOT_ENABLED, DEFAULTS.waBotEnabled),
    readBoolean(SETTING_SHEETS_SYNC_ENABLED, DEFAULTS.sheetsSyncEnabled),
  ]);
  return { waBotEnabled, sheetsSyncEnabled };
}

export async function setServiceSetting(key: string, enabled: boolean): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key },
    create: { key, value: enabled ? 'true' : 'false' },
    update: { value: enabled ? 'true' : 'false' },
  });
}

export async function isWaBotEnabled(): Promise<boolean> {
  return readBoolean(SETTING_WA_BOT_ENABLED, DEFAULTS.waBotEnabled);
}

export async function isSheetsSyncEnabled(): Promise<boolean> {
  return readBoolean(SETTING_SHEETS_SYNC_ENABLED, DEFAULTS.sheetsSyncEnabled);
}

async function readString(key: string, fallback: string): Promise<string> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key } });
    return row?.value?.trim() || fallback;
  } catch (err) {
    console.error(`[settings] gagal membaca ${key}:`, err);
    return fallback;
  }
}

async function readNumber(key: string, fallback: number): Promise<number> {
  const raw = await readString(key, String(fallback));
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export interface AiSettings {
  enabled: boolean;
  dailyLimitPerPhone: number;
  primaryModel: string;
  fallbackModel: string;
}

const AI_DEFAULTS: AiSettings = {
  enabled: true,
  dailyLimitPerPhone: DEFAULT_AI_DAILY_LIMIT_PER_PHONE,
  primaryModel: DEFAULT_AI_PRIMARY_MODEL,
  fallbackModel: DEFAULT_AI_FALLBACK_MODEL,
};

export async function getAiSettings(): Promise<AiSettings> {
  const [enabled, dailyLimitPerPhone, primaryModel, fallbackModel] = await Promise.all([
    readBoolean(SETTING_AI_ENABLED, AI_DEFAULTS.enabled),
    readNumber(SETTING_AI_DAILY_LIMIT_PER_PHONE, AI_DEFAULTS.dailyLimitPerPhone),
    readString(SETTING_AI_PRIMARY_MODEL, AI_DEFAULTS.primaryModel),
    readString(SETTING_AI_FALLBACK_MODEL, AI_DEFAULTS.fallbackModel),
  ]);

  return { enabled, dailyLimitPerPhone, primaryModel, fallbackModel };
}

export async function setSettingValue(key: string, value: string): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
}

export async function setAiSetting(
  key: string,
  value: string | number | boolean
): Promise<void> {
  await setSettingValue(key, String(value));
}
