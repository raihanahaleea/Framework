-- AlterTable
ALTER TABLE "User" ADD COLUMN     "face_registered" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "face_registered_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Presensi" ADD COLUMN     "face_verified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "face_distance" DOUBLE PRECISION,
ADD COLUMN     "liveness_passed" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "FaceTemplate" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "embedding_encrypted" TEXT NOT NULL,
    "embedding_dim" INTEGER NOT NULL DEFAULT 128,
    "model_version" TEXT NOT NULL DEFAULT 'face-api-128d-v1',
    "quality_score" DOUBLE PRECISION,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "registration_type" TEXT NOT NULL DEFAULT 'INITIAL',
    "liveness_passed" BOOLEAN NOT NULL DEFAULT true,
    "liveness_method" TEXT,
    "registered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deactivated_at" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FaceTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaceVerificationLog" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "face_template_id" TEXT,
    "presensi_id" TEXT,
    "action_type" TEXT NOT NULL,
    "matched" BOOLEAN NOT NULL,
    "distance" DOUBLE PRECISION,
    "similarity" DOUBLE PRECISION,
    "threshold" DOUBLE PRECISION NOT NULL DEFAULT 0.52,
    "liveness_passed" BOOLEAN NOT NULL DEFAULT false,
    "liveness_score" DOUBLE PRECISION,
    "liveness_detail" JSONB,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "ip_address" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaceVerificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FaceTemplate_user_id_is_active_idx" ON "FaceTemplate"("user_id", "is_active");

-- Enforce maximum 1 active face template per user
CREATE UNIQUE INDEX "FaceTemplate_one_active_per_user" ON "FaceTemplate"("user_id") WHERE ("is_active" = true);

-- CreateIndex
CREATE INDEX "FaceVerificationLog_user_id_createdAt_idx" ON "FaceVerificationLog"("user_id", "createdAt");

-- AddForeignKey
ALTER TABLE "FaceTemplate" ADD CONSTRAINT "FaceTemplate_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceVerificationLog" ADD CONSTRAINT "FaceVerificationLog_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceVerificationLog" ADD CONSTRAINT "FaceVerificationLog_face_template_id_fkey" FOREIGN KEY ("face_template_id") REFERENCES "FaceTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceVerificationLog" ADD CONSTRAINT "FaceVerificationLog_presensi_id_fkey" FOREIGN KEY ("presensi_id") REFERENCES "Presensi"("id") ON DELETE SET NULL ON UPDATE CASCADE;
