-- Migration: struktur lokasi Gedung -> Lantai -> Blok -> Kamar + penempatan penghuni + cakupan fasil
-- Aman & non-destruktif: tidak ada tabel/data yang dihapus. Kolom "Kamar.lantai" (int lama)
-- dipertahankan sementara untuk backfill lalu di-drop setelah semua kamar tertaut ke Lantai.

-- AlterTable: Gedung (kolom baru, semua nullable/default -> aman untuk data lama)
ALTER TABLE "Gedung" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "kategori" TEXT,
ADD COLUMN     "kode" TEXT,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "radiusPresensi" INTEGER NOT NULL DEFAULT 150;

-- AlterTable: User (flag aktif/nonaktif akun)
ALTER TABLE "User" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable: Lantai
CREATE TABLE "Lantai" (
    "id" TEXT NOT NULL,
    "gedung_id" TEXT NOT NULL,
    "nomor" INTEGER NOT NULL,
    "nama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lantai_pkey" PRIMARY KEY ("id")
);

-- CreateTable: Blok
CREATE TABLE "Blok" (
    "id" TEXT NOT NULL,
    "lantai_id" TEXT NOT NULL,
    "kode" TEXT NOT NULL,
    "nama" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Blok_pkey" PRIMARY KEY ("id")
);

-- CreateTable: PenempatanKamar (riwayat penempatan penghuni)
CREATE TABLE "PenempatanKamar" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "kamar_no_kamar" TEXT NOT NULL,
    "mulai_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "selesai_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "keterangan" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PenempatanKamar_pkey" PRIMARY KEY ("id")
);

-- CreateTable: CakupanGedung (penugasan fasil ke gedung, many-to-many)
CREATE TABLE "CakupanGedung" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "gedung_id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CakupanGedung_pkey" PRIMARY KEY ("id")
);

-- AlterTable: Kamar - tambah kolom baru; lantai_id dibuat NULLABLE dulu untuk backfill
ALTER TABLE "Kamar" ADD COLUMN     "blok_id" TEXT,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "kapasitas" INTEGER NOT NULL DEFAULT 4,
ADD COLUMN     "lantai_id" TEXT,
ADD COLUMN     "nama" TEXT;

-- Backfill: buat baris Lantai untuk setiap kombinasi (gedung_id, lantai) yang sudah ada di Kamar
INSERT INTO "Lantai" ("id", "gedung_id", "nomor", "nama", "updatedAt")
SELECT gen_random_uuid()::text, k."gedung_id", k."lantai", NULL, CURRENT_TIMESTAMP
FROM "Kamar" k
GROUP BY k."gedung_id", k."lantai";

-- Backfill: tautkan setiap Kamar ke Lantai yang sesuai
UPDATE "Kamar" k
SET "lantai_id" = l."id"
FROM "Lantai" l
WHERE l."gedung_id" = k."gedung_id" AND l."nomor" = k."lantai";

-- Setelah backfill: kunci lantai_id NOT NULL dan hapus kolom lantai int lama
ALTER TABLE "Kamar" ALTER COLUMN "lantai_id" SET NOT NULL;
ALTER TABLE "Kamar" DROP COLUMN "lantai";

-- CreateIndex
CREATE UNIQUE INDEX "Lantai_gedung_id_nomor_key" ON "Lantai"("gedung_id", "nomor");

-- CreateIndex
CREATE UNIQUE INDEX "Blok_lantai_id_kode_key" ON "Blok"("lantai_id", "kode");

-- CreateIndex
CREATE INDEX "PenempatanKamar_user_id_is_active_idx" ON "PenempatanKamar"("user_id", "is_active");

-- CreateIndex
CREATE INDEX "PenempatanKamar_kamar_no_kamar_idx" ON "PenempatanKamar"("kamar_no_kamar");

-- CreateIndex
CREATE INDEX "CakupanGedung_gedung_id_idx" ON "CakupanGedung"("gedung_id");

-- CreateIndex
CREATE UNIQUE INDEX "CakupanGedung_user_id_gedung_id_key" ON "CakupanGedung"("user_id", "gedung_id");

-- CreateIndex
CREATE UNIQUE INDEX "Gedung_kode_key" ON "Gedung"("kode");

-- CreateIndex
CREATE INDEX "Kamar_gedung_id_idx" ON "Kamar"("gedung_id");

-- CreateIndex
CREATE INDEX "Kamar_lantai_id_idx" ON "Kamar"("lantai_id");

-- Partial unique index: satu user hanya boleh punya SATU penempatan kamar aktif.
-- (Dikelola via SQL mentah karena Prisma tidak mendukung partial unique index.)
CREATE UNIQUE INDEX "PenempatanKamar_one_active_per_user"
    ON "PenempatanKamar"("user_id")
    WHERE "is_active" = true;

-- AddForeignKey
ALTER TABLE "Lantai" ADD CONSTRAINT "Lantai_gedung_id_fkey" FOREIGN KEY ("gedung_id") REFERENCES "Gedung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Blok" ADD CONSTRAINT "Blok_lantai_id_fkey" FOREIGN KEY ("lantai_id") REFERENCES "Lantai"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kamar" ADD CONSTRAINT "Kamar_lantai_id_fkey" FOREIGN KEY ("lantai_id") REFERENCES "Lantai"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kamar" ADD CONSTRAINT "Kamar_blok_id_fkey" FOREIGN KEY ("blok_id") REFERENCES "Blok"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PenempatanKamar" ADD CONSTRAINT "PenempatanKamar_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PenempatanKamar" ADD CONSTRAINT "PenempatanKamar_kamar_no_kamar_fkey" FOREIGN KEY ("kamar_no_kamar") REFERENCES "Kamar"("no_kamar") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CakupanGedung" ADD CONSTRAINT "CakupanGedung_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CakupanGedung" ADD CONSTRAINT "CakupanGedung_gedung_id_fkey" FOREIGN KEY ("gedung_id") REFERENCES "Gedung"("id") ON DELETE CASCADE ON UPDATE CASCADE;
