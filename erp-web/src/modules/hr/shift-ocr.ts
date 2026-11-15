/**
 * OCR bukti perubahan shift (screenshot WhatsApp) memakai provider AI existing.
 *
 * Modul ini hanya mengekstrak data dari gambar. Tidak ada keputusan jadwal,
 * tidak ada perubahan shift resmi, dan tidak ada klaim keaslian WhatsApp.
 */

import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import {
  DEFAULT_COOLDOWN_MS,
  getAiKeyCandidates,
  markAiKeyCooldown,
  markAiKeyInvalid,
  markAiKeySuccess,
  recordAiUsage,
} from '@/lib/ai-keys';
import { getAiSettings } from '@/lib/system-settings';
import { parseShiftEvidenceOcr, type ShiftOcrExtraction } from './shift-evidence';

export interface ShiftOcrResult {
  status: 'SUCCESS' | 'FAILED';
  model?: string;
  extracted?: ShiftOcrExtraction;
  error?: string;
  raw?: string;
}

const OCR_PROMPT = `Kamu adalah OCR untuk screenshot percakapan WhatsApp milik KM7 Minisoccer.

Baca gambar dengan teliti. Kembalikan HANYA satu objek JSON valid tanpa markdown, tanpa penjelasan tambahan.

Skema:
{
  "employeeName": string|null,
  "division": string|null,
  "date": "YYYY-MM-DD"|null,
  "dateText": string|null,
  "messageTime": "HH:mm"|null,
  "newStartTime": "HH:mm"|null,
  "newEndTime": "HH:mm"|null,
  "existingShiftCode": string|null,
  "isOff": boolean,
  "confidence": number,
  "notes": string|null
}

Aturan:
- employeeName: nama karyawan yang disebut/di-tag pada percakapan.
- division: divisi/jabatan yang terlihat (mis. Petugas Lapangan, Security).
- date: tanggal yang terlihat pada header/tanggal pesan, konversi ke YYYY-MM-DD. Jika hanya tanggal relatif ("besok", "hari ini") dan tidak ada tanggal absolut, isi null.
- dateText: teks tanggal asli dari gambar.
- messageTime: jam pesan WhatsApp yang terlihat, TERPISAH dari jam kerja. Format 24 jam.
- newStartTime/newEndTime: jam kerja baru yang diminta secara eksplisit. Jika pesan hanya berkata "lebih awal"/"digeser" tanpa jam, isi null. Jangan menebak.
- existingShiftCode: kode/label shift lama yang terlihat (P, S, So, M, OFF, Pagi, Siang, Sore, Malam).
- isOff: true hanya jika pesan menyatakan OFF/libur/tidak masuk.
- confidence: 0 sampai 1.
- Jangan mengarang data yang tidak terlihat.`;

function errorStatus(error: unknown): number | null {
  const anyError = error as {
    statusCode?: unknown;
    status?: unknown;
    cause?: { statusCode?: unknown; status?: unknown };
  };
  const value =
    anyError?.statusCode ?? anyError?.status ?? anyError?.cause?.statusCode ?? anyError?.cause?.status;
  return typeof value === 'number' ? value : null;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return 'Unknown error';
  }
}

function isQuotaError(error: unknown): boolean {
  if (errorStatus(error) === 429) return true;
  return /quota|rate limit|resource_exhausted|too many requests|exceeded/i.test(errorMessage(error));
}

function isAuthError(error: unknown): boolean {
  const status = errorStatus(error);
  if (status === 401 || status === 403) return true;
  return /api key not valid|invalid api key|permission_denied|unauthenticated/i.test(
    errorMessage(error)
  );
}

function cooldownMs(error: unknown): number {
  const match =
    errorMessage(error).match(/"retryDelay"\s*:\s*"(\d+)s"/i) ??
    errorMessage(error).match(/retry after\s+(\d+)/i);
  if (match) return Math.min(Math.max(Number(match[1]) * 1000, 60_000), 15 * 60 * 1000);
  return DEFAULT_COOLDOWN_MS;
}

/**
 * Jalankan OCR dengan failover key/model seperti agent WhatsApp.
 * Kegagalan tidak memblokir absensi; route tetap menyimpan bukti.
 */
export async function ocrShiftEvidence(
  image: Buffer,
  mime: string
): Promise<ShiftOcrResult> {
  const settings = await getAiSettings();
  if (!settings.enabled) {
    return { status: 'FAILED', error: 'Fitur AI sedang dinonaktifkan admin.' };
  }

  const candidates = await getAiKeyCandidates();
  if (candidates.length === 0) {
    return { status: 'FAILED', error: 'Belum ada API key AI yang tersedia.' };
  }

  const models = Array.from(
    new Set([settings.primaryModel, settings.fallbackModel].filter(Boolean))
  );
  let lastError = 'OCR tidak menghasilkan data yang dapat dibaca.';
  let lastRaw = '';

  for (const modelName of models) {
    for (const candidate of candidates) {
      const startedAt = Date.now();
      try {
        const provider = createGoogleGenerativeAI({ apiKey: candidate.apiKey });
        const result = await generateText({
          model: provider(modelName),
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: OCR_PROMPT },
                { type: 'image', image: image.toString('base64'), mimeType: mime },
              ] as any,
            },
          ],
          temperature: 0,
          maxTokens: 700,
          maxRetries: 0,
        });

        const raw = (result.text || '').trim();
        lastRaw = raw;
        const extracted = parseShiftEvidenceOcr(raw);
        const usage = result.usage;
        const inputTokens = usage?.promptTokens ?? 0;
        const outputTokens = usage?.completionTokens ?? 0;

        if (!extracted) {
          await recordAiUsage({
            model: modelName,
            keyId: candidate.id,
            keyLabel: candidate.label,
            inputTokens,
            outputTokens,
            totalTokens: usage?.totalTokens ?? inputTokens + outputTokens,
            latencyMs: Date.now() - startedAt,
            status: 'ERROR',
            errorCode: 'OCR_UNPARSEABLE',
          });
          lastError = 'Keluaran OCR tidak dapat dibaca. Coba unggah screenshot yang lebih jelas.';
          continue;
        }

        await recordAiUsage({
          model: modelName,
          keyId: candidate.id,
          keyLabel: candidate.label,
          inputTokens,
          outputTokens,
          totalTokens: usage?.totalTokens ?? inputTokens + outputTokens,
          latencyMs: Date.now() - startedAt,
          status: 'SUCCESS',
        });
        if (candidate.id) await markAiKeySuccess(candidate.id);

        return {
          status: 'SUCCESS',
          model: modelName,
          extracted,
          raw,
        };
      } catch (error) {
        const message = errorMessage(error);
        const quota = isQuotaError(error);
        const auth = isAuthError(error);

        await recordAiUsage({
          model: modelName,
          keyId: candidate.id,
          keyLabel: candidate.label,
          latencyMs: Date.now() - startedAt,
          status: quota ? 'RATE_LIMITED' : auth ? 'INVALID_KEY' : 'ERROR',
          errorCode: errorStatus(error) ? `HTTP_${errorStatus(error)}` : 'ERROR',
        });

        if (candidate.id) {
          if (quota) {
            await markAiKeyCooldown(candidate.id, new Date(Date.now() + cooldownMs(error)), message);
          } else if (auth) {
            await markAiKeyInvalid(candidate.id, message);
          }
        }

        lastError = message.slice(0, 300);
        if (quota) break;
      }
    }
  }

  return { status: 'FAILED', error: lastError, raw: lastRaw || undefined };
}
