-- Jalankan selepas anda mendaftar akaun anda sendiri di laman web.
-- Gantikan emel di bawah dengan emel anda.
update public.profil set peranan = 'pemilik', aktif = true where lower(emel) = lower('EMEL-ANDA@CONTOH.COM');
select nama, emel, peranan, aktif from public.profil where peranan = 'pemilik';
