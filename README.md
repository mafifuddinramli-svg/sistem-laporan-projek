# Sistem Pelaporan Projek (SPP): panduan pemasangan

Laporan harian, milestone dan bulanan untuk projek Yayasan Ikhlas, dengan slide PowerPoint automatik.

Laman ini ialah fail statik (HTML dan JavaScript). Log masuk, data dan fail disimpan dalam projek **Supabase** milik anda.

## 1. Sediakan pangkalan data

1. Daftar di https://supabase.com dan cipta satu projek **baharu**. Pilih rantau Singapura.
2. Buka **SQL Editor**, tampal keseluruhan `pangkalan-data/01-persediaan.sql`, kemudian tekan **Run**. Jalankan sekali sahaja.
3. Buka tetapan **Authentication** untuk log masuk e-mel (Email):
   - Biarkan pendaftaran pengguna baharu **dihidupkan**.
   - **Matikan** "Confirm email". Kelulusan oleh pemilik menggantikan langkah ini.
   - Tetapkan panjang minimum kata laluan kepada **10**.

Jika "Confirm email" mahu dihidupkan, sediakan SMTP sendiri dahulu. E-mel terbina dalam Supabase hanya sampai kepada ahli pasukan projek Supabase.

## 2. Sambungkan laman

Buka `konfigurasi.js` dan isi:

- `url`: Project URL.
- `kunci`: **publishable key** (`sb_publishable_...`), daripada Settings > API Keys.

Publishable key memang selamat berada dalam laman awam. **Jangan sekali-kali** letak secret key atau service_role key di sini.

## 3. Terbitkan laman

Muat naik semua fail ini ke hosting HTTPS, contohnya GitHub Pages: repositori > Settings > Pages > Deploy from a branch > `main` / root.

## 4. Jadikan akaun anda pemilik

1. Buka laman anda, pilih **Penyelia**, kemudian **Daftar di sini**.
2. Dalam SQL Editor, jalankan `pangkalan-data/02-jadikan-pemilik.sql` dengan e-mel anda.
3. Muat semula laman. Butang **Akses & projek** akan muncul.

## 5. Mula guna

1. **Akses & projek**: tambah projek.
2. Kongsi pautan laman. Setiap kontraktor dan penyelia mendaftar dengan e-mel dan kata laluan sendiri.
3. Semak nama syarikat, pilih peranan dan projek, kemudian tekan **Luluskan**.
4. **Butiran projek**: kontraktor mengisi maklumat kontrak, skop, organisasi, jadual kerja, milestone dan unjuran bulanan. Jadual boleh ditampal daripada Excel.
5. Penyelia menyemak butiran, kemudian menekan **Kunci butiran**.
6. Kontraktor mengisi laporan harian dalam lima langkah dan menghantarnya. Setiap kali **Seterusnya** ditekan, draf disimpan. Penyelia memulangkan atau mengesahkannya.

## Siapa boleh melihat apa

| | Kontraktor | Penyelia | Pemilik |
| --- | --- | --- | --- |
| Projek dan laporan | Projek yang ditetapkan sahaja | Projek yang ditetapkan sahaja | Semua |
| Isi laporan | Ya | Tidak | Ya |
| Pulangkan atau sahkan | Tidak | Ya | Ya |
| Lulus akaun | Tidak | Tidak | Ya |

- Satu projek hanya boleh diberi kepada satu syarikat kontraktor. Sistem menolak syarikat kedua.
- Sekatan dikuatkuasakan dalam pangkalan data (Row Level Security), bukan pada skrin sahaja.
- Nama syarikat mesti dieja sama bagi semua kakitangan kontraktor yang sama. Pemilik boleh membetulkannya semasa meluluskan akaun.

## Pengiraan laporan bulanan

- Jadual terkumpul = jumlah unjuran dari bulan pertama hingga bulan laporan.
- Varian = sebenar tolak jadual. Nilai negatif bermaksud di belakang jadual.
- Hari lewat setiap skop = tarikh siap sebenar tolak tarikh siap jadual. Jika belum siap, tarikh laporan digunakan.
- Garis "sebenar" pada carta kewangan menggunakan nilai CPM. Jika CPM kosong, nilai interim digunakan.
- Butiran projek dibekukan bersama laporan yang dihantar, jadi slide lama tidak berubah apabila butiran dipinda kemudian.

## Penyelenggaraan

- **Lupa kata laluan:** pemilik menekan **Kata laluan sementara**. Pengguna dipaksa menukarnya selepas log masuk.
- **Kakitangan berhenti:** tekan **Tamatkan akses**. Laporan lama kekal.
- **Sandaran:** muat turun laporan penting sebagai PDF dan slide. Pelan percuma Supabase tidak sesuai untuk rekod kontrak sebenar kerana projek dijeda selepas seminggu tanpa aktiviti.

## Semakan sebelum digunakan

Cipta dua akaun kontraktor dan dua projek ujian. Pastikan kontraktor A tidak nampak projek, laporan atau gambar kontraktor B.

## Jenama

`logo.png` dan `ikon.png` ialah logo Yayasan Ikhlas, digunakan pada laman, PDF dan slide. Warna ditetapkan di bahagian atas `gaya.css` dan `slaid.js`. Huruf Poppins disimpan dalam `vendor/`.
