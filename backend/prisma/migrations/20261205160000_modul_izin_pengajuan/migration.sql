-- CreateEnum
CREATE TYPE "StatusIzin" AS ENUM ('MENUNGGU', 'DISETUJUI', 'DITOLAK');

-- CreateTable
CREATE TABLE "PengajuanIzin" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "jenis_izin" TEXT NOT NULL,
    "tanggal_mulai" DATE NOT NULL,
    "tanggal_selesai" DATE NOT NULL,
    "alasan" TEXT NOT NULL,
    "keterangan" TEXT,
    "status" "StatusIzin" NOT NULL DEFAULT 'MENUNGGU',
    "catatan_fasil" TEXT,
    "diproses_oleh" TEXT,
    "waktu_keputusan" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PengajuanIzin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LampiranIzin" (
    "id" TEXT NOT NULL,
    "pengajuan_izin_id" TEXT NOT NULL,
    "nama_asli" TEXT NOT NULL,
    "nama_file" TEXT NOT NULL,
    "mime_type" TEXT,
    "ukuran_file" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LampiranIzin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PengajuanIzin_user_id_status_idx" ON "PengajuanIzin"("user_id", "status");

-- CreateIndex
CREATE INDEX "PengajuanIzin_status_createdAt_idx" ON "PengajuanIzin"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LampiranIzin_pengajuan_izin_id_idx" ON "LampiranIzin"("pengajuan_izin_id");

-- AddForeignKey
ALTER TABLE "PengajuanIzin" ADD CONSTRAINT "PengajuanIzin_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PengajuanIzin" ADD CONSTRAINT "PengajuanIzin_diproses_oleh_fkey" FOREIGN KEY ("diproses_oleh") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LampiranIzin" ADD CONSTRAINT "LampiranIzin_pengajuan_izin_id_fkey" FOREIGN KEY ("pengajuan_izin_id") REFERENCES "PengajuanIzin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

