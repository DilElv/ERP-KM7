import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { buildKm7WaSystemPrompt } from './prompts/system';
import {
  cekSlotLapanganTool,
  cekTarifLapanganTool,
  buatBookingLapanganTool,
  createLaporPendapatanParkirTool,
  cekStatusPesananTool,
} from './tools/definitions';
import { runFallbackAgent } from './fallback';
import {
  countAiCallsForPhoneToday,
  getAiKeyCandidates,
  markAiKeyCooldown,
  markAiKeyInvalid,
  markAiKeySuccess,
  recordAiUsage,
  DEFAULT_COOLDOWN_MS,
} from '@/lib/ai-keys';
import { getAiSettings } from '@/lib/system-settings';

export interface AgentHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface WhatsAppMessagePayload {
  fromPhone: string;
  messageText: string;
  /** Riwayat percakapan terbaru (lama → baru), untuk menjaga konteks. */
  history?: AgentHistoryMessage[];
}

export interface AgentProcessResult {
  replyText: string;
  toolCallsExecuted: string[];
}

const DEFAULT_REPLY =
  'Maaf Kak, saya hanya bisa membantu layanan KM7 Minisoccer seperti booking, cek jadwal, tarif, fasilitas, lokasi, status booking, atau laporan parkir staf. Ada yang ingin dibantu terkait KM7? ⚽';

/**
 * Batas waktu total percobaan AI sebelum agent beralih ke jawaban rule-based.
 * Angka ini menjaga balasan WhatsApp tetap keluar di bawah ±10 detik, termasuk
 * saat model lambat, kena 503, atau gagal karena format function call.
 * Dapat diubah lewat env `WA_AI_BUDGET_MS` tanpa mengubah kode.
 */
const AI_REPLY_BUDGET_MS = Math.max(3_000, Number(process.env.WA_AI_BUDGET_MS ?? 9_000));
/** Sisa waktu minimum agar satu percobaan model masih layak dijalankan. */
const MIN_ATTEMPT_MS = 1_500;

/** Harga referensi per 1 juta token (USD). Free tier tetap tercatat 0. */
const MODEL_PRICES: Record<string, { input: number; output: number }> = {
  'gemini-3.8-flash': { input: 0.75, output: 3.75 },
  'gemini-3.6-flash': { input: 0.75, output: 3.75 },
  'gemini-3.5-flash-lite': { input: 0.3, output: 2.5 },
  'gemini-3.1-flash-lite': { input: 0.25, output: 1.5 },
  'gemini-2.5-flash': { input: 0.3, output: 2.5 },
};

function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const price = MODEL_PRICES[model];
  if (!price) return 0;
  return (inputTokens / 1_000_000) * price.input + (outputTokens / 1_000_000) * price.output;
}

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
  const status = errorStatus(error);
  if (status === 429) return true;
  const message = errorMessage(error).toLowerCase();
  return /quota|rate limit|resource_exhausted|too many requests|exceeded/.test(message);
}

function isAuthError(error: unknown): boolean {
  const status = errorStatus(error);
  if (status === 401 || status === 403) return true;
  const message = errorMessage(error).toLowerCase();
  return /api key not valid|invalid api key|permission_denied|unauthenticated/.test(message);
}

function cooldownMs(error: unknown): number {
  const message = errorMessage(error);
  const seconds = message.match(/"retryDelay"\s*:\s*"(\d+)s"/i) ?? message.match(/retry after\s+(\d+)/i);
  if (seconds) {
    const parsed = Number(seconds[1]) * 1000;
    return Math.min(Math.max(parsed, 60_000), 15 * 60 * 1000);
  }
  return DEFAULT_COOLDOWN_MS;
}

function errorCode(error: unknown): string {
  const status = errorStatus(error);
  if (status) return `HTTP_${status}`;
  return isQuotaError(error) ? 'QUOTA' : 'ERROR';
}

async function runRuleBased(
  payload: WhatsAppMessagePayload,
  reason: string
): Promise<AgentProcessResult> {
  const fallback = await runFallbackAgent(payload.messageText, payload.fromPhone, payload.history);

  await recordAiUsage({
    model: 'rule-based',
    phone: payload.fromPhone,
    status: 'FALLBACK',
    errorCode: reason,
  });

  if (fallback) {
    return {
      replyText: fallback.replyText,
      toolCallsExecuted: fallback.toolCalls,
    };
  }

  return { replyText: DEFAULT_REPLY, toolCallsExecuted: [] };
}

/**
 * Proses pesan WhatsApp masuk.
 *
 * Key pool Gemini dicoba berurutan (utama → 3 cadangan). Saat key kena 429,
 * key ditandai COOLDOWN dan request pindah ke key berikutnya. Bila semua key
 * dan model cadangan gagal, percakapan ditangani rule-based agar WhatsApp
 * tidak pernah berhenti membalas.
 */
export async function processWhatsAppMessage(
  payload: WhatsAppMessagePayload
): Promise<AgentProcessResult> {
  const lastAssistant = payload.history?.filter((message) => message.role === 'assistant').at(-1)?.content ?? '';
  const cashClarification = /laporan pendapatan ini dp atau pelunasan|sebutkan nama tim|sebutkan nominal laporan|shift pagi.*06/i.test(lastAssistant);
  if (cashClarification || /(parkir|kas|pengeluaran|pendapatan|pelunasan|setoran|\btim\s+[a-z0-9-]+\b.*\bdp\b|\bdp\b.*\btim\s+[a-z0-9-]+\b)/i.test(payload.messageText)) {
    return runRuleBased(payload, 'FINANCE_FLOW');
  }

  const tools = {
    cek_slot_lapangan: cekSlotLapanganTool,
    cek_tarif_lapangan: cekTarifLapanganTool,
    buat_booking_lapangan: buatBookingLapanganTool,
    // Nomor pengirim diikat dari sesi, bukan dari argumen LLM.
    lapor_pendapatan_parkir: createLaporPendapatanParkirTool(payload.fromPhone),
    cek_status_pesanan: cekStatusPesananTool,
  };

  const settings = await getAiSettings();
  if (!settings.enabled) {
    return runRuleBased(payload, 'AI_DISABLED');
  }

  const usedToday = await countAiCallsForPhoneToday(payload.fromPhone);
  if (usedToday >= settings.dailyLimitPerPhone) {
    return runRuleBased(payload, 'SESSION_LIMIT');
  }

  const candidates = await getAiKeyCandidates();
  if (candidates.length === 0) {
    return runRuleBased(payload, 'NO_KEY');
  }

  const history = (payload.history ?? [])
    .filter((m) => m.content?.trim())
    .slice(-8)
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 1_200),
    }));

  const models = Array.from(
    new Set([settings.primaryModel, settings.fallbackModel].filter(Boolean))
  );

  const replyStartedAt = Date.now();
  const deadline = replyStartedAt + AI_REPLY_BUDGET_MS;
  let budgetExceeded = false;

  attempts: for (const modelName of models) {
    for (const candidate of candidates) {
      const remaining = deadline - Date.now();
      if (remaining < MIN_ATTEMPT_MS) {
        budgetExceeded = true;
        break attempts;
      }

      const startedAt = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), remaining);
      try {
        const provider = createGoogleGenerativeAI({ apiKey: candidate.apiKey });
        const result = await generateText({
          model: provider(modelName),
          system: buildKm7WaSystemPrompt(),
          messages: [
            ...history,
            {
              role: 'user' as const,
              content: `[Nomor Pengirim: ${payload.fromPhone}]\n${payload.messageText}`,
            },
          ],
          tools,
          maxSteps: 5,
          temperature: 0.7,
          maxTokens: 600,
          // Jangan biarkan SDK mengulang lama saat kuota habis; failover harus cepat.
          maxRetries: 0,
          // Batas waktu per percobaan mengikuti sisa anggaran balasan.
          abortSignal: controller.signal,
        });

        const latencyMs = Date.now() - startedAt;
        const usage = result.usage;
        const inputTokens = usage?.promptTokens ?? 0;
        const outputTokens = usage?.completionTokens ?? 0;
        const totalTokens = usage?.totalTokens ?? inputTokens + outputTokens;

        const replyText = (result.text || '').trim();
        if (!replyText) {
          await recordAiUsage({
            model: modelName,
            keyId: candidate.id,
            keyLabel: candidate.label,
            phone: payload.fromPhone,
            inputTokens,
            outputTokens,
            totalTokens,
            latencyMs,
            status: 'ERROR',
            errorCode: 'EMPTY_REPLY',
          });
          continue;
        }

        await recordAiUsage({
          model: modelName,
          keyId: candidate.id,
          keyLabel: candidate.label,
          phone: payload.fromPhone,
          inputTokens,
          outputTokens,
          totalTokens,
          estimatedCostUsd: estimateCostUsd(modelName, inputTokens, outputTokens),
          latencyMs,
          status: 'SUCCESS',
        });

        if (candidate.id) await markAiKeySuccess(candidate.id);

        return {
          replyText,
          toolCallsExecuted: (result.toolCalls || []).map((t) => t.toolName),
        };
      } catch (error) {
        const message = errorMessage(error);
        const latencyMs = Date.now() - startedAt;
        const aborted = controller.signal.aborted;
        const quota = !aborted && isQuotaError(error);
        const auth = !aborted && isAuthError(error);

        await recordAiUsage({
          model: modelName,
          keyId: candidate.id,
          keyLabel: candidate.label,
          phone: payload.fromPhone,
          latencyMs,
          status: aborted ? 'ERROR' : quota ? 'RATE_LIMITED' : auth ? 'INVALID_KEY' : 'ERROR',
          errorCode: aborted ? 'TIMEOUT' : errorCode(error),
        });

        // Batas waktu habis: jangan tandai key bermasalah, langsung jawab
        // dengan rule-based agar pelanggan tidak menunggu lebih lama.
        if (aborted) {
          budgetExceeded = true;
          console.warn(
            `[WA Agent] ${modelName} via ${candidate.label} melewati batas ${AI_REPLY_BUDGET_MS}ms; beralih ke jawaban rule-based.`
          );
          break attempts;
        }

        if (candidate.id) {
          if (quota) {
            await markAiKeyCooldown(candidate.id, new Date(Date.now() + cooldownMs(error)), message);
          } else if (auth) {
            await markAiKeyInvalid(candidate.id, message);
          }
        }

        console.warn(
          `[WA Agent] ${modelName} via ${candidate.label} gagal${
            quota ? ' (kuota/429)' : auth ? ' (key invalid)' : ''
          }, mencoba key/model berikutnya:`,
          message
        );

        // Kuota biasanya menempel ke project Google, bukan per key. Langsung
        // pindah ke model cadangan agar pengguna tidak menunggu percobaan key lain.
        if (quota) break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  const fallback = await runRuleBased(payload, budgetExceeded ? 'BUDGET_EXCEEDED' : 'ALL_KEYS_FAILED');
  console.info(
    `[WA Agent] balas rule-based (${budgetExceeded ? 'batas waktu' : 'semua key gagal'}) dalam ${
      Date.now() - replyStartedAt
    }ms.`
  );
  return fallback;
}
