-- AlterTable
ALTER TABLE "Presensi" ADD COLUMN     "demo_session_id" TEXT,
ADD COLUMN     "is_demo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_simulated_gps" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_simulated_time" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "simulated_time" TEXT;

-- CreateTable
CREATE TABLE "DemoSession" (
    "id" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "activated_by_id" TEXT NOT NULL,
    "deactivated_by_id" TEXT,
    "activated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deactivated_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "duration_minutes" INTEGER NOT NULL DEFAULT 60,
    "jenis_presensi" TEXT NOT NULL DEFAULT 'SUBUH',
    "simulated_time" TEXT NOT NULL DEFAULT '05:15',
    "simulated_lat" DOUBLE PRECISION NOT NULL,
    "simulated_long" DOUBLE PRECISION NOT NULL,
    "coordinate_scenario" TEXT NOT NULL DEFAULT 'INSIDE_RADIUS',
    "allow_penghuni" BOOLEAN NOT NULL DEFAULT true,
    "allow_fasil" BOOLEAN NOT NULL DEFAULT true,
    "end_reason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemoAttempt" (
    "id" TEXT NOT NULL,
    "demo_session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "presensi_id" TEXT,
    "jenis_presensi" TEXT NOT NULL,
    "target_lokasi" TEXT NOT NULL,
    "simulated_lat" DOUBLE PRECISION NOT NULL,
    "simulated_long" DOUBLE PRECISION NOT NULL,
    "simulated_time" TEXT NOT NULL,
    "distance_meters" DOUBLE PRECISION NOT NULL,
    "max_radius_meters" INTEGER NOT NULL,
    "gps_valid" BOOLEAN NOT NULL,
    "time_valid" BOOLEAN NOT NULL,
    "photo_valid" BOOLEAN NOT NULL,
    "foto_wajah" TEXT,
    "final_status" TEXT NOT NULL,
    "rejection_reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DemoAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "details" JSONB,
    "ip_address" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Presensi" ADD CONSTRAINT "Presensi_demo_session_id_fkey" FOREIGN KEY ("demo_session_id") REFERENCES "DemoSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoSession" ADD CONSTRAINT "DemoSession_activated_by_id_fkey" FOREIGN KEY ("activated_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoSession" ADD CONSTRAINT "DemoSession_deactivated_by_id_fkey" FOREIGN KEY ("deactivated_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoAttempt" ADD CONSTRAINT "DemoAttempt_demo_session_id_fkey" FOREIGN KEY ("demo_session_id") REFERENCES "DemoSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoAttempt" ADD CONSTRAINT "DemoAttempt_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoAttempt" ADD CONSTRAINT "DemoAttempt_presensi_id_fkey" FOREIGN KEY ("presensi_id") REFERENCES "Presensi"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
