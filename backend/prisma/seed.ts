import { PrismaClient, Role, Jekel } from '@prisma/client'
import * as bcrypt from 'bcrypt'

const prisma = new PrismaClient()

// =====================================================================
// KONFIGURASI SIMULASI AWAL (bukan data resmi seluruh asrama Unand)
// Semua angka di bawah hanya untuk pengembangan/pengujian dan dapat
// diubah kapan saja oleh admin lewat halaman master data.
// =====================================================================
const SIM = {
  lantaiPerGedung: 4,
  blokPerLantai: ['A', 'B'],
  kamarPerBlok: 15,
  // Kapasitas default. RPX = 2 orang/kamar (data resmi yang diketahui).
  // Gedung lain: pembagian kapasitas 3 vs 4 belum diketahui pasti,
  // jadi default 4 dipakai untuk simulasi dan WAJIB disesuaikan admin.
  kapasitasDefault: 4,
  kapasitasRpx: 2,
}

const gedungsData = [
  { id: 'gedung-a', kode: 'A', nama: 'RPX', kategori: 'PUTRI', latitude: -0.9148, longitude: 100.4530, radiusPresensi: 150 },
  { id: 'gedung-b', kode: 'B', nama: 'Rusunawa', kategori: 'PUTRI', latitude: -0.9155, longitude: 100.4535, radiusPresensi: 150 },
  { id: 'gedung-c', kode: 'C', nama: 'PUPERA C (Putri)', kategori: 'PUTRI', latitude: -0.9162, longitude: 100.4540, radiusPresensi: 150 },
  { id: 'gedung-d', kode: 'D', nama: 'Menpera', kategori: 'PUTRI', latitude: -0.9168, longitude: 100.4532, radiusPresensi: 150 },
  { id: 'gedung-e', kode: 'E', nama: 'Roesma M. Sjaaf', kategori: 'PUTRI', latitude: -0.9172, longitude: 100.4545, radiusPresensi: 150 },
  { id: 'gedung-f', kode: 'F', nama: 'Orange', kategori: 'PUTRA', latitude: -0.9170, longitude: 100.4535, radiusPresensi: 200 },
  { id: 'gedung-g', kode: 'G', nama: 'Hijau', kategori: 'PUTRA', latitude: -0.9169, longitude: 100.4533, radiusPresensi: 200 },
  { id: 'gedung-h', kode: 'H', nama: 'PUPERA H (Putra)', kategori: 'PUTRA', latitude: -0.9175, longitude: 100.4548, radiusPresensi: 200 },
]

const usersData = [
  {
    nama: 'Dr. Hendra Wijaya, M.Kom',
    email: 'admin@unand.ac.id',
    nim: '123456',
    password: '', // diisi hash di bawah
    role: Role.ADMIN,
    jekel: Jekel.LAKI_LAKI,
    asal: 'Padang',
    nomor_kamar: null,
  },
  {
    nama: 'Rahmat Hidayat, S.T.',
    email: 'fasil@unand.ac.id',
    nim: '123457',
    password: '',
    role: Role.PENGURUS,
    jekel: Jekel.LAKI_LAKI,
    asal: 'Padang',
    nomor_kamar: null,
  },
  {
    nama: 'Mahasiswa Asrama',
    email: '2311522040@student.unand.ac.id',
    nim: '2311522040',
    password: '',
    role: Role.PENGHUNI,
    jekel: Jekel.LAKI_LAKI,
    asal: 'Padang',
    nomor_kamar: 'G-101',
  },
  {
    nama: 'Ahmad Fauzi',
    email: 'penghuni@unand.ac.id',
    nim: '2111012345',
    password: '',
    role: Role.PENGHUNI,
    jekel: Jekel.LAKI_LAKI,
    asal: 'Padang Panjang',
    nomor_kamar: 'G-102',
  },
  {
    nama: 'Siti Rahmawati',
    email: 'siti@unand.ac.id',
    nim: '2111012346',
    password: '',
    role: Role.PENGHUNI,
    jekel: Jekel.PEREMPUAN,
    asal: 'Bukittinggi',
    nomor_kamar: 'A-101',
  },
  {
    nama: 'Budi Pratama',
    email: 'budi@unand.ac.id',
    nim: '2111012347',
    password: '',
    role: Role.PENGHUNI,
    jekel: Jekel.LAKI_LAKI,
    asal: 'Payakumbuh',
    nomor_kamar: 'F-201',
  },
  {
    nama: 'Dinda Lestari',
    email: 'dinda@unand.ac.id',
    nim: '2111012348',
    password: '',
    role: Role.PENGHUNI,
    jekel: Jekel.PEREMPUAN,
    asal: 'Solok',
    nomor_kamar: 'C-302',
  },
]

async function main() {
  const hashedPassword = await bcrypt.hash('123456', 10)

  // 1. Gedung: upsert berdasarkan id tetap (gedung-a s/d gedung-h)
  for (const g of gedungsData) {
    await prisma.gedung.upsert({
      where: { id: g.id },
      update: {
        nama: g.nama,
        kode: g.kode,
        kategori: g.kategori,
        latitude: g.latitude,
        longitude: g.longitude,
        radiusPresensi: g.radiusPresensi,
        isActive: true,
      },
      create: { ...g, isActive: true },
    })
  }
  console.log(`Upserted ${gedungsData.length} gedungs`)

  // 2. Lantai & Blok & Kamar simulasi per gedung
  let lantaiCount = 0
  let blokCount = 0
  let kamarCount = 0

  for (const g of gedungsData) {
    const kapasitas = g.id === 'gedung-a' ? SIM.kapasitasRpx : SIM.kapasitasDefault

    for (let l = 1; l <= SIM.lantaiPerGedung; l++) {
      const lantai = await prisma.lantai.upsert({
        where: { gedung_id_nomor: { gedung_id: g.id, nomor: l } },
        update: {},
        create: { gedung_id: g.id, nomor: l, nama: `Lantai ${l}` },
      })
      lantaiCount++

      for (const kodeBlok of SIM.blokPerLantai) {
        const blok = await prisma.blok.upsert({
          where: { lantai_id_kode: { lantai_id: lantai.id, kode: kodeBlok } },
          update: {},
          create: { lantai_id: lantai.id, kode: kodeBlok, nama: `Blok ${kodeBlok}` },
        })
        blokCount++

        for (let n = 1; n <= SIM.kamarPerBlok; n++) {
          const noKamar = `${g.kode}-L${l}-${kodeBlok}${String(n).padStart(2, '0')}`
          await prisma.kamar.upsert({
            where: { no_kamar: noKamar },
            update: {},
            create: {
              no_kamar: noKamar,
              nama: `Kamar ${noKamar}`,
              kapasitas,
              isActive: true,
              gedung_id: g.id,
              lantai_id: lantai.id,
              blok_id: blok.id,
            },
          })
          kamarCount++
        }
      }
    }
  }
  console.log(`Simulation structure: ${lantaiCount} lantai, ${blokCount} blok, ${kamarCount} kamar`)

  // 3. Rapikan kamar lama (data pra-struktur): nama, status, kapasitas RPX
  await prisma.kamar.updateMany({
    where: { gedung_id: 'gedung-a' },
    data: { kapasitas: SIM.kapasitasRpx, isActive: true },
  })
  await prisma.kamar.updateMany({
    where: { gedung_id: { not: 'gedung-a' } },
    data: { isActive: true },
  })

  // 4. User
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        nama: u.nama,
        nim: u.nim,
        password: hashedPassword,
        role: u.role,
        jekel: u.jekel,
        asal: u.asal,
        nomor_kamar: u.nomor_kamar,
        isActive: true,
      },
      create: { ...u, password: hashedPassword, isActive: true },
    })

    // Sinkronkan penempatan aktif agar konsisten dengan nomor_kamar
    const active = await prisma.penempatanKamar.findFirst({
      where: { user_id: user.id, is_active: true },
    })
    if (u.nomor_kamar) {
      if (!active || active.kamar_no_kamar !== u.nomor_kamar) {
        if (active) {
          await prisma.penempatanKamar.update({
            where: { id: active.id },
            data: { is_active: false, selesai_at: new Date() },
          })
        }
        await prisma.penempatanKamar.create({
          data: {
            user_id: user.id,
            kamar_no_kamar: u.nomor_kamar,
            is_active: true,
            keterangan: 'Penempatan awal (seed)',
          },
        })
      }
    } else if (active) {
      await prisma.penempatanKamar.update({
        where: { id: active.id },
        data: { is_active: false, selesai_at: new Date() },
      })
      await prisma.user.update({ where: { id: user.id }, data: { nomor_kamar: null } })
    }
  }
  console.log(`Upserted ${usersData.length} users`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
