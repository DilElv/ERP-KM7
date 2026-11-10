import { prisma } from '@/lib/prisma';
import { unstable_noStore as noStore } from 'next/cache';
import { globalCmsSchema } from './global';

export async function getGlobalCms(kind: 'draft' | 'published' = 'published') {
  noStore();
  const setting = await prisma.systemSetting.findUnique({ where: { key: `cms_global_${kind}` } });
  if (!setting) return null;
  try { return globalCmsSchema.parse(JSON.parse(setting.value)); } catch { return null; }
}
