-- Full Dynamic CMS foundation — additive and backward compatible.
-- DO NOT run automatically in production. Follow docs/CMS_ROLLOUT_SAFETY.md.

CREATE TYPE "CmsPageStatus" AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TABLE "cms_pages" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "key" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "draft" JSONB NOT NULL,
  "published" JSONB,
  "status" "CmsPageStatus" NOT NULL DEFAULT 'DRAFT',
  "publishedAt" TIMESTAMP(3),
  "publishedBy" TEXT,
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cms_pages_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cms_pages_key_key" ON "cms_pages"("key");
CREATE INDEX "cms_pages_status_updatedAt_idx" ON "cms_pages"("status", "updatedAt");

CREATE TABLE "cms_revisions" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "pageId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "snapshot" JSONB NOT NULL,
  "note" TEXT,
  "publishedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cms_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cms_revisions_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "cms_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "cms_revisions_pageId_version_key" ON "cms_revisions"("pageId", "version");
CREATE INDEX "cms_revisions_pageId_createdAt_idx" ON "cms_revisions"("pageId", "createdAt");

CREATE TABLE "cms_media_assets" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "url" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'local',
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "title" TEXT,
  "altText" TEXT,
  "caption" TEXT,
  "folder" TEXT NOT NULL DEFAULT 'landing',
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cms_media_assets_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cms_media_assets_url_key" ON "cms_media_assets"("url");
CREATE INDEX "cms_media_assets_folder_createdAt_idx" ON "cms_media_assets"("folder", "createdAt");

CREATE TABLE "cms_navigation_items" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "location" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "href" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cms_navigation_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "cms_navigation_items_location_isActive_sortOrder_idx" ON "cms_navigation_items"("location", "isActive", "sortOrder");

-- Production convention: application role owns only additive CMS objects.
ALTER TYPE "CmsPageStatus" OWNER TO km7_app;
ALTER TABLE "cms_pages" OWNER TO km7_app;
ALTER TABLE "cms_revisions" OWNER TO km7_app;
ALTER TABLE "cms_media_assets" OWNER TO km7_app;
ALTER TABLE "cms_navigation_items" OWNER TO km7_app;
