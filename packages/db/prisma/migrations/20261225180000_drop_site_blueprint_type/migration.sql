-- AlterTable: drop Site.blueprintType (issue #445).
-- Contract step of expand/contract (docs/runbook.md §10). The column was
-- always "solo-artist" and nothing read it. Since PR #477 the field has been
-- @ignore, so the deployed client neither selects nor inserts it.
-- Rollback: re-add it with
--   ALTER TABLE "Site" ADD COLUMN "blueprintType" TEXT NOT NULL DEFAULT 'solo-artist';
-- which brings every existing row back as 'solo-artist'. Do that before any
-- Netlify instant rollback to a deploy from before #477.
ALTER TABLE "Site" DROP COLUMN "blueprintType";
