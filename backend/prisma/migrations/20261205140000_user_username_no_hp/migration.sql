-- Migrasi ini sudah tercatat sebagai applied di _prisma_migrations
-- (kolom username & no_hp sudah ada di database). File ini direkonstruksi
-- agar folder migration sinkron dengan state database aktual.
ALTER TABLE "User" ADD COLUMN "username" TEXT;
ALTER TABLE "User" ADD COLUMN "no_hp" TEXT;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
