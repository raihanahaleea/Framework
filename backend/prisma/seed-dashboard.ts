// prisma/seed-dashboard.ts
// Mengisi data presensi & pengajuan izin contoh ke PostgreSQL agar
// dashboard Admin/Fasil/Penghuni menampilkan statistik nyata dari database.
// Idempotent: tidak membuat duplikat dan tidak menghapus data lama.
import { PrismaClient, Role, StatusPresensi, StatusIzin } from '@prisma/client'

const prisma = new PrismaClient()

// Foto bukti yang sudah ada di server (hanya path referensi, file tidak disalin)
const FOTO_BUKTI = '/uploads/presensi/demo/demo-1796189611388-4ea2320b-fa1a-4e09-8fa2-179bd8829bd0.jpg'

// Tanggal hari ini versi WIB (UTC+7)
function wibToday() {
  const now = new Date()
  const wibMs = now.getTime() + (now.getTimezoneOffset() + 7 * 60) * 60000
  return new Date(wibMs)
}

// Hash deterministik sederhana agar status sama setiap seed dijalankan ulang
function hashStr(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

async function main() {
  const wib = wibToday()
  const todayUTC = new Date(Date.UTC(wib.getFullYear(), wib.getMonth(), wib.getDate()))

  // Ambil semua penghuni aktif yang punya penempatan kamar
  const penghuni = await prisma.user.findMany({
    where: { role: Role.PENGHUNI, isActive: true, nomor_kamar: { not: null } },
    select: { id: true, nama: true, nomor_kamar: true },
  })
  console.log(`Ditemukan ${penghuni.length} penghuni aktif untuk seed dashboard`)

  const SESI = [
    { jenis: 'SUBUH', jamWIB: 5, menitWIB: 30, lokasi: 'Masjid Nurul Ilmi Universitas Andalas' },
    { jenis: 'MALAM', jamWIB: 21, menitWIB: 15, lokasi: 'Asrama Universitas Andalas' },
  ] as const

  let createdPresensi = 0
  let skippedPresensi = 0

  // 7 hari ke belakang (hari ini s/d 6 hari lalu), WIB
  for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
    const dayWIB = new Date(Date.UTC(wib.getFullYear(), wib.getMonth(), wib.getDate() - dayOffset))
    const tanggal = new Date(Date.UTC(dayWIB.getUTCFullYear(), dayWIB.getUTCMonth(), dayWIB.getUTCDate()))

    for (const p of penghuni) {
      for (const sesi of SESI) {
        // Lewati jika hari ini dan sesi tersebut sudah lewat? Tidak — tetap isi
        // semua hari agar tren 7 hari lengkap. Dedup berdasarkan user+tanggal+sesi.
        const exists = await prisma.presensi.findFirst({
          where: {
            user_id: p.id,
            tanggal,
            jenis_presensi: sesi.jenis,
          },
          select: { id: true },
        })
        if (exists) {
          skippedPresensi++
          continue
        }

        // Status deterministik: ~78% HADIR, ~12% IZIN, ~10% ALPA
        const roll = hashStr(`${p.id}|${tanggal.toISOString()}|${sesi.jenis}`) % 100
        let status: StatusPresensi
        let keterangan = `[${sesi.jenis}] [Lokasi: ${sesi.lokasi}]`
        if (roll < 78) {
          status = StatusPresensi.HADIR
        } else if (roll < 90) {
          status = StatusPresensi.IZIN
          keterangan += ' [Izin dinas]'
        } else {
          status = StatusPresensi.ALPA
          keterangan += ' [Tidak hadir]'
        }

        // Waktu check-in: jam sesi WIB -> UTC (kurangi 7 jam)
        const waktuUTC = new Date(
          Date.UTC(
            dayWIB.getUTCFullYear(),
            dayWIB.getUTCMonth(),
            dayWIB.getUTCDate(),
            sesi.jamWIB - 7,
            sesi.menitWIB,
            0,
          ),
        )

        await prisma.presensi.create({
          data: {
            user_id: p.id,
            tanggal,
            waktu: waktuUTC,
            lat: -0.9169,
            long: 100.4533,
            jarak_meter: 20 + (roll % 60),
            status,
            foto_wajah: FOTO_BUKTI,
            keterangan: `${keterangan} [Seed Dashboard]`,
            jenis_presensi: sesi.jenis,
            lokasi: sesi.lokasi,
            is_demo: false,
            face_verified: status === StatusPresensi.HADIR,
            liveness_passed: status === StatusPresensi.HADIR,
          },
        })
        createdPresensi++
      }
    }
  }
  console.log(`Presensi: ${createdPresensi} dibuat, ${skippedPresensi} sudah ada (dilewati)`)

  // Pengajuan izin MENUNGGU contoh: 1 untuk penghuni gedung putri, 1 untuk gedung putra
  // Ditandai dengan keterangan 'Seed dashboard' agar mudah diidentifikasi & tidak duplikat.
  const targetIzin = await prisma.user.findMany({
    where: {
      role: Role.PENGHUNI,
      isActive: true,
      nomor_kamar: { not: null },
      kamar: { gedung: { kategori: { in: ['PUTRI', 'PUTRA'] } } },
    },
    select: {
      id: true,
      kamar: { select: { gedung: { select: { id: true, kategori: true } } } },
    },
    take: 50,
  })

  const perKategori = new Map<string, string>()
  for (const u of targetIzin) {
    const kat = u.kamar?.gedung?.kategori
    if (kat && !perKategori.has(kat)) perKategori.set(kat, u.id)
  }

  let createdIzin = 0
  for (const [kategori, userId] of perKategori) {
    const marker = `Seed dashboard - ${kategori}`
    const exists = await prisma.pengajuanIzin.findFirst({
      where: { user_id: userId, keterangan: marker },
      select: { id: true },
    })
    if (exists) continue

    await prisma.pengajuanIzin.create({
      data: {
        user_id: userId,
        jenis_izin: 'Pulang Kampung',
        tanggal_mulai: new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate() + 1)),
        tanggal_selesai: new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate() + 3)),
        alasan: 'Keperluan keluarga mendesak (data contoh seed dashboard).',
        keterangan: marker,
        status: StatusIzin.MENUNGGU,
      },
    })
    createdIzin++
  }
  console.log(`PengajuanIzin MENUNGGU: ${createdIzin} dibuat`)
  console.log('Seed dashboard selesai.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
