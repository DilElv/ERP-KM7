/**
 * Helper respons unduhan berkas (CSV/Excel/PDF).
 */

/** Bangun `Response` bertipe unduhan (attachment) dari Buffer. */
export function fileResponse(data: Buffer, contentType: string, filename: string): Response {
  return new Response(new Uint8Array(data), {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}

export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const PDF_MIME = 'application/pdf';
