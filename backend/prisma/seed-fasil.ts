import { PrismaClient, Role, Jekel } from '@prisma/client'
import * as bcrypt from 'bcrypt'

const prisma = new PrismaClient()

// =====================================================================
// SEED 16 FASILITATOR (2 per gedung) — data fiktif untuk pengembangan.
// Idempotent: aman dijalankan berulang kali (upsert by email).
// =====================================================================

interface FasilSpec {
  nama: string
  nim: string
  jekel: Jekel
  asal: string
  noHp: string
}

const GEDUNG_FASIL: { gedungId: string; kode: string; nama: string; fasil: [FasilSpec, FasilSpec] }[] = [
  {
    gedungId: 'gedung-a', kode: 'A', nama: 'RPX',
    fasil: [
      { nama: 'Dewi Anggraini', nim: '202201021000101', jekel: Jekel.PEREMPUAN, asal: 'Padang', noHp: '081234560001' },
      { nama: 'Putri Amelia', nim: '202202031000102', jekel: Jekel.PEREMPUAN, asal: 'Bukittinggi', noHp: '081234560002' },
    ],
  },
  {
    gedungId: 'gedung-b', kode: 'B', nama: 'Rusunawa',
    fasil: [
      { nama: 'Sari Wulandari', nim: '202203011000103', jekel: Jekel.PEREMPUAN, asal: 'Payakumbuh', noHp: '081234560003' },
      { nama: 'Nadia Safitri', nim: '202204022000104', jekel: Jekel.PEREMPUAN, asal: 'Padang Panjang', noHp: '081234560004' },
    ],
  },
  {
    gedungId: 'gedung-c', kode: 'C', nama: 'PUPERA C (Putri)',
    fasil: [
      { nama: 'Rina Kartika', nim: '202205031000105', jekel: Jekel.PEREMPUAN, asal: 'Solok', noHp: '081234560005' },
      { nama: 'Yulianti Sari', nim: '202206012000106', jekel: Jekel.PEREMPUAN, asal: 'Sawahlunto', noHp: '081234560006' },
    ],
  },
  {
    gedungId: 'gedung-d', kode: 'D', nama: 'Menpera',
    fasil: [
      { nama: 'Fitri Handayani', nim: '202207021000107', jekel: Jekel.PEREMPUAN, asal: 'Padang', noHp: '081234560007' },
      { nama: 'Ayu Lestari', nim: '202208011000108', jekel: Jekel.PEREMPUAN, asal: 'Pariaman', noHp: '081234560008' },
    ],
  },
  {
    gedungId: 'gedung-e', kode: 'E', nama: 'Roesma M. Sjaaf',
    fasil: [
      { nama: 'Hana Puspita', nim: '202209031000109', jekel: Jekel.PEREMPUAN, asal: 'Bukittinggi', noHp: '081234560009' },
      { nama: 'Melati Nurhaliza', nim: '202201012000110', jekel: Jekel.PEREMPUAN, asal: 'Payakumbuh', noHp: '081234560010' },
    ],
  },
  {
    gedungId: 'gedung-f', kode: 'F', nama: 'Orange',
    fasil: [
      { nama: 'Andi Pratama', nim: '202202021000111', jekel: Jekel.LAKI_LAKI, asal: 'Padang', noHp: '081234560011' },
      { nama: 'Rizky Ramadhan', nim: '202203031000112', jekel: Jekel.LAKI_LAKI, asal: 'Padang Panjang', noHp: '081234560012' },
    ],
  },
  {
    gedungId: 'gedung-g', kode: 'G', nama: 'Hijau',
    fasil: [
      { nama: 'Fajar Nugroho', nim: '202204011000113', jekel: Jekel.LAKI_LAKI, asal: 'Solok', noHp: '081234560013' },
      { nama: 'Dedi Kurniawan', nim: '202205021000114', jekel: Jekel.LAKI_LAKI, asal: 'Sawahlunto', noHp: '081234560014' },
    ],
  },
  {
    gedungId: 'gedung-h', kode: 'H', nama: 'PUPERA H (Putra)',
    fasil: [
      { nama: 'Bambang Setiawan', nim: '202206031000115', jekel: Jekel.LAKI_LAKI, asal: 'Padang', noHp: '081234560015' },
      { nama: 'Eko Wijaya', nim: '202207011000116', jekel: Jekel.LAKI_LAKI, asal: 'Pariaman', noHp: '081234560016' },
    ],
  },
]

const DEFAULT_PASSWORD = 'fasil123'
const JABATAN = 'Fasilitator Asrama'

async function main() {
  const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORD, 10)
  let seq = 0
  const created: any[] = []

  // Migrasikan email lama *@example.com -> *@unand.ac.id (jika ada dari seed versi sebelumnya)
  for (const g of GEDUNG_FASIL) {
    for (let i = 0; i < g.fasil.length; i++) {
      const oldEmail = `fasil.${g.kode.toLowerCase()}${i + 1}@example.com`
      const newEmail = `fasil.${g.kode.toLowerCase()}${i + 1}@unand.ac.id`
      const existsNew = await prisma.user.findUnique({ where: { email: newEmail } })
      if (!existsNew) {
        await prisma.user.updateMany({ where: { email: oldEmail }, data: { email: newEmail } })
      }
    }
  }

  for (const g of GEDUNG_FASIL) {
    const gedung = await prisma.gedung.findUnique({ where: { id: g.gedungId } })
    if (!gedung) {
      console.warn(`Gedung ${g.gedungId} tidak ditemukan, skip`)
      continue
    }

    // Kamar tugas: Lantai 1, Blok A, nomor 1 -> mis. "A-L1-A01"
    const noKamar = `${g.kode}-L1-A01`
    const kamar = await prisma.kamar.findUnique({ where: { no_kamar: noKamar } })
    if (!kamar) {
      console.warn(`Kamar ${noKamar} tidak ditemukan untuk ${gedung.nama}, fasil tidak ditempatkan`)
    } else if (!kamar.isActive) {
      console.warn(`Kamar ${noKamar} nonaktif untuk ${gedung.nama}`)
    }

    for (let i = 0; i < g.fasil.length; i++) {
      seq++
      const f = g.fasil[i]
      const email = `fasil.${g.kode.toLowerCase()}${i + 1}@unand.ac.id`
      const username = `fasil.${g.kode.toLowerCase()}${i + 1}`
      const userCode = `UNAND-ASR-${String(seq).padStart(4, '0')}`

      // Cek user_code belum dipakai akun lain
      const codeOwner = await prisma.user.findUnique({ where: { user_code: userCode } })
      const finalCode = codeOwner && codeOwner.email !== email ? null : userCode

      const user = await prisma.user.upsert({
        where: { email },
        update: {
          nama: f.nama,
          nim: f.nim,
          no_hp: f.noHp,
          username,
          user_code: finalCode,
          jabatan: JABATAN,
          jekel: f.jekel,
          asal: f.asal,
          role: Role.PENGURUS,
          isActive: true,
        },
        create: {
          nama: f.nama,
          nim: f.nim,
          email,
          username,
          user_code: finalCode,
          password: hashedPassword,
          role: Role.PENGURUS,
          jekel: f.jekel,
          asal: f.asal,
          no_hp: f.noHp,
          jabatan: JABATAN,
          isActive: true,
          nomor_kamar: kamar && kamar.isActive ? noKamar : null,
        },
      })

      // CakupanGedung (penugasan gedung)
      await prisma.cakupanGedung.upsert({
        where: { user_id_gedung_id: { user_id: user.id, gedung_id: g.gedungId } },
        update: {},
        create: { user_id: user.id, gedung_id: g.gedungId },
      })

      // PenempatanKamar aktif + sinkron user.nomor_kamar
      if (kamar && kamar.isActive) {
        const penghuniCount = await prisma.user.count({ where: { nomor_kamar: noKamar } })
        const alreadyInside = user.nomor_kamar === noKamar ? 1 : 0
        if (penghuniCount - alreadyInside < kamar.kapasitas) {
          const active = await prisma.penempatanKamar.findFirst({
            where: { user_id: user.id, is_active: true },
          })
          if (active && active.kamar_no_kamar !== noKamar) {
            await prisma.penempatanKamar.update({
              where: { id: active.id },
              data: { is_active: false, selesai_at: new Date() },
            })
          }
          if (!active || active.kamar_no_kamar !== noKamar) {
            await prisma.penempatanKamar.create({
              data: {
                user_id: user.id,
                kamar_no_kamar: noKamar,
                is_active: true,
                keterangan: 'Penempatan fasil (seed)',
              },
            })
          }
          if (user.nomor_kamar !== noKamar) {
            await prisma.user.update({ where: { id: user.id }, data: { nomor_kamar: noKamar } })
          }
        } else {
          console.warn(`${user.email}: kamar ${noKamar} penuh (${penghuniCount}/${kamar.kapasitas}), penempatan dilewati`)
        }
      }

      created.push({
        nama: user.nama,
        email: user.email,
        username: user.username,
        user_code: user.user_code,
        gedung: gedung.nama,
        kamar: user.nomor_kamar,
      })
    }
  }

  console.log(`\n=== ${created.length} fasilitator berhasil diproses ===`)
  created.forEach((c) =>
    console.log(`${c.user_code} | ${c.email} | ${c.nama} | ${c.gedung} | ${c.kamar}`),
  )
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
