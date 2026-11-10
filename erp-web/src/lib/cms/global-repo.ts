import { prisma } from '@/lib/prisma';
import { unstable_noStore as noStore } from 'next/cache';
import { globalCmsSchema, type GlobalCms } from './global';

const REVISION_KEY = 'cms_global_revisions';
const REVISION_LIMIT = 20;

export interface GlobalCmsRevision {
  version: number;
  savedAt: string;
  actor: string;
  document: GlobalCms;
}

export async function getGlobalCms(kind: 'draft' | 'published' = 'published') {
  noStore();
  const setting = await prisma.systemSetting.findUnique({ where: { key: `cms_global_${kind}` } });
  if (!setting) return null;
  try { return globalCmsSchema.parse(JSON.parse(setting.value)); } catch { return null; }
}

export async function getGlobalCmsRevisions(): Promise<GlobalCmsRevision[]> {
  noStore();
  const setting = await prisma.systemSetting.findUnique({ where: { key: REVISION_KEY } });
  if (!setting) return [];
  try {
    const raw = JSON.parse(setting.value);
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item) => {
      const parsed = globalCmsSchema.safeParse(item?.document);
      return parsed.success && typeof item.version === 'number'
        ? [{ version: item.version, savedAt: String(item.savedAt ?? ''), actor: String(item.actor ?? ''), document: parsed.data }]
        : [];
    }).slice(0, REVISION_LIMIT);
  } catch { return []; }
}

/** Snapshot the previous draft before overwriting it. Additive, no schema change. */
export async function pushGlobalCmsRevision(document: GlobalCms | null, actor: string): Promise<void> {
  if (!document) return;
  const revisions = await getGlobalCmsRevisions();
  const next: GlobalCmsRevision[] = [
    { version: Date.now(), savedAt: new Date().toISOString(), actor: actor.slice(0, 120), document },
    ...revisions,
  ].slice(0, REVISION_LIMIT);
  const value = JSON.stringify(next);
  await prisma.systemSetting.upsert({
    where: { key: REVISION_KEY },
    create: { key: REVISION_KEY, value },
    update: { value },
  });
}

export async function restoreGlobalCmsRevision(version: number, actor = 'Admin'): Promise<GlobalCms | null> {
  const revision = (await getGlobalCmsRevisions()).find((item) => item.version === version);
  if (!revision) return null;
  // Jangan kehilangan draft yang sedang aktif: simpan sebagai revision dulu.
  await pushGlobalCmsRevision(await getGlobalCms('draft'), actor);
  const value = JSON.stringify(revision.document);
  await prisma.systemSetting.upsert({
    where: { key: 'cms_global_draft' },
    create: { key: 'cms_global_draft', value },
    update: { value },
  });
  return revision.document;
}
