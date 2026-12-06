-- User.nim/asal/jekel dibuat nullable agar akun non-mahasiswa (fasil/pengurus,
-- admin) tidak wajib mengisi data kemahasiswaan. NULL tetap unique-safe di Postgres.
ALTER TABLE "User" ALTER COLUMN "nim" DROP NOT NULL;
ALTER TABLE "User" ALTER COLUMN "asal" DROP NOT NULL;
ALTER TABLE "User" ALTER COLUMN "jekel" DROP NOT NULL;
