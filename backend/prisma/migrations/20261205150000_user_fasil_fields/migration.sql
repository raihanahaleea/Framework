-- Field profil untuk fasilitator/pengurus: ID pengguna internal, jabatan, foto.
-- (no_hp & username sudah ditambahkan oleh migrasi 20261205140000_user_username_no_hp)
-- Semua nullable -> non-destruktif.
ALTER TABLE "User" ADD COLUMN "user_code" TEXT;
ALTER TABLE "User" ADD COLUMN "jabatan" TEXT;
ALTER TABLE "User" ADD COLUMN "foto" TEXT;

CREATE UNIQUE INDEX "User_user_code_key" ON "User"("user_code");
