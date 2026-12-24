-- Sistem Pelaporan Projek (SPP) (harian, milestone, bulanan), Yayasan Ikhlas
-- Jalankan SEKALI dalam Supabase > SQL Editor pada projek yang baharu.
-- Semua sekatan akses dikuatkuasakan di sini, bukan pada skrin app.

create schema if not exists dalam;              -- fungsi dalaman, tidak didedahkan melalui API
grant usage on schema dalam to authenticated;

-- ---------- Jadual ----------
create table public.profil (
  id uuid primary key references auth.users on delete cascade,
  emel text not null,
  nama text not null default '',
  syarikat text not null default '',
  projek_mohon text not null default '',
  peranan_mohon text not null default 'kontraktor' check (peranan_mohon in ('kontraktor','penyelia')),
  peranan text check (peranan in ('kontraktor','penyelia','pemilik')),
  aktif boolean not null default false,
  tukar_kata boolean not null default false,
  dicipta timestamptz not null default now()
);
create table public.projek (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (length(trim(nama)) between 1 and 200),
  kontrak text not null default '',
  kontraktor text not null default '',
  butiran jsonb not null default '{}',          -- maklumat kontrak, skop, organisasi, jadual kerja, unjuran
  kunci boolean not null default false,         -- dikunci oleh penyelia: kontraktor tidak boleh mengubah butiran
  versi int not null default 1
);
create table public.akses (
  user_id uuid not null references public.profil on delete cascade,
  projek_id uuid not null references public.projek on delete cascade,
  primary key (user_id, projek_id)
);
create table public.laporan (
  id uuid primary key,
  projek_id uuid not null references public.projek on delete restrict,
  jenis text not null default 'harian' check (jenis in ('harian','milestone','bulanan')),
  tarikh date not null,
  rujukan text not null,                        -- harian: tarikh; bulanan: tahun-bulan; milestone: id milestone + tarikh
  status text not null default 'draf' check (status in ('draf','hantar','pulang','sah')),
  versi int not null default 1,
  data jsonb not null default '{}',
  ulasan text not null default '',
  fail_k jsonb not null default '[]',
  semak_nama text not null default '',
  semak_tarikh date,
  dicipta_oleh uuid references public.profil on delete set null,
  kemaskini timestamptz not null default now(),
  constraint laporan_berganda unique (projek_id, jenis, rujukan)
);
create table public.jejak (                     -- jejak audit: siapa buat apa, bila
  id bigint generated always as identity primary key,
  laporan_id uuid not null,
  projek_id uuid not null,
  masa timestamptz not null default now(),
  oleh uuid,
  nama text not null default '',
  tindakan text not null,
  ulasan text not null default ''
);
create index on public.laporan (tarikh);
create index on public.akses (projek_id);
create index on public.jejak (laporan_id);

-- ---------- Fungsi semakan akses ----------
create function dalam.peranan() returns text language sql stable security definer set search_path = '' as
$$ select peranan from public.profil where id = (select auth.uid()) and aktif $$;

create function dalam.ada_projek(p uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select case dalam.peranan() when 'pemilik' then true when 'kontraktor' then e when 'penyelia' then e else false end
   from (select exists (select 1 from public.akses where user_id = (select auth.uid()) and projek_id = p) e) x $$;

-- Boleh lihat / ubah fail? Laluan fail: <id laporan>/<bahagian>/<nama>
create function dalam.fail_boleh(p_nama text, p_ubah boolean) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare b text[] := string_to_array(p_nama, '/'); l public.laporan; r text := dalam.peranan();
begin
  if array_length(b,1) <> 3 or b[1] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  select * into l from public.laporan where id = b[1]::uuid;
  if not found or not dalam.ada_projek(l.projek_id) then return false; end if;
  if not p_ubah then return true; end if;
  if b[2] = 'K' then return r in ('penyelia','pemilik') and l.status = 'hantar'; end if;
  return b[2] ~ '^[A-J]$' and r in ('kontraktor','pemilik') and l.status in ('draf','pulang');
end $$;

create function dalam.catat(l public.laporan, t text, u text) returns void language sql security definer set search_path = '' as
$$ insert into public.jejak (laporan_id, projek_id, oleh, nama, tindakan, ulasan)
   values (l.id, l.projek_id, (select auth.uid()), coalesce((select nama from public.profil where id = (select auth.uid())),''), t, u) $$;

-- ---------- Pendaftaran: setiap akaun baharu bermula TANPA akses ----------
create function dalam.akaun_baharu() returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  insert into public.profil (id, emel, nama, syarikat, projek_mohon, peranan_mohon)
  values (new.id, coalesce(new.email,''), left(coalesce(m->>'nama',''),120), left(coalesce(m->>'syarikat',''),160), left(coalesce(m->>'projek',''),200),
          case when m->>'peranan' = 'penyelia' then 'penyelia' else 'kontraktor' end);
  return new;
end $$;
create trigger akaun_baharu after insert on auth.users for each row execute function dalam.akaun_baharu();

-- ---------- Row Level Security ----------
alter table public.profil enable row level security;
alter table public.projek enable row level security;
alter table public.akses enable row level security;
alter table public.laporan enable row level security;
alter table public.jejak enable row level security;

create policy lihat on public.profil for select to authenticated using (id = (select auth.uid()) or (select dalam.peranan()) = 'pemilik');
create policy lihat on public.akses for select to authenticated using (user_id = (select auth.uid()) or (select dalam.peranan()) = 'pemilik');
create policy lihat on public.projek for select to authenticated using (dalam.ada_projek(id));
create policy tambah on public.projek for insert to authenticated with check ((select dalam.peranan()) = 'pemilik');
create policy ubah on public.projek for update to authenticated using ((select dalam.peranan()) = 'pemilik') with check ((select dalam.peranan()) = 'pemilik');
create policy padam on public.projek for delete to authenticated using ((select dalam.peranan()) = 'pemilik');
create policy lihat on public.laporan for select to authenticated using (dalam.ada_projek(projek_id));
create policy lihat on public.jejak for select to authenticated using (dalam.ada_projek(projek_id));

revoke all on public.profil, public.projek, public.akses, public.laporan, public.jejak from anon, authenticated;
grant select on public.profil, public.projek, public.akses, public.laporan, public.jejak to authenticated;
grant insert (nama, kontrak, kontraktor), update (nama, kontrak, kontraktor), delete on public.projek to authenticated;

-- ---------- Tindakan kontraktor ----------
create function dalam.rujukan(p_jenis text, p_tarikh date, p_data jsonb) returns text language sql immutable set search_path = '' as
$$ select case p_jenis when 'harian' then p_tarikh::text when 'bulanan' then to_char(p_tarikh,'YYYY-MM') else coalesce(p_data->>'ms','') || ' ' || p_tarikh::text end $$;

create function public.simpan_laporan(p_id uuid, p_jenis text, p_projek uuid, p_tarikh date, p_data jsonb, p_versi int, p_hantar boolean)
returns public.laporan language plpgsql security definer set search_path = '' as $$
declare l public.laporan; r text := dalam.peranan();
begin
  if r is null or r not in ('kontraktor','pemilik') or not dalam.ada_projek(p_projek) then raise exception 'TIADA_AKSES'; end if;
  if length(p_data::text) > 400000 then raise exception 'TERLALU_BESAR'; end if;
  select * into l from public.laporan where id = p_id for update;
  if not found then
    insert into public.laporan (id, jenis, projek_id, tarikh, rujukan, data, status, dicipta_oleh)
    values (p_id, p_jenis, p_projek, p_tarikh, dalam.rujukan(p_jenis, p_tarikh, p_data), p_data, case when p_hantar then 'hantar' else 'draf' end, (select auth.uid())) returning * into l;
    perform dalam.catat(l, case when p_hantar then 'Dihantar' else 'Draf dicipta' end, '');
    return l;
  end if;
  if not dalam.ada_projek(l.projek_id) then raise exception 'TIADA_AKSES'; end if;
  if l.status not in ('draf','pulang') then raise exception 'DIKUNCI'; end if;
  if l.versi <> p_versi then raise exception 'BERUBAH'; end if;
  update public.laporan set projek_id = p_projek, tarikh = p_tarikh, rujukan = dalam.rujukan(jenis, p_tarikh, p_data), data = p_data, versi = versi + 1, kemaskini = now(),
    status = case when p_hantar then 'hantar' else status end where id = p_id returning * into l;
  if p_hantar then perform dalam.catat(l, 'Dihantar', ''); end if;
  return l;
end $$;

-- Butiran projek: kontraktor boleh isi sehingga dikunci; penyelia dan pemilik boleh ubah bila-bila masa
create function public.simpan_butiran(p_projek uuid, p_butiran jsonb, p_versi int) returns public.projek language plpgsql security definer set search_path = '' as $$
declare j public.projek;
begin
  select * into j from public.projek where id = p_projek for update;
  if not found or not dalam.ada_projek(p_projek) then raise exception 'TIADA_AKSES'; end if;
  if dalam.peranan() = 'kontraktor' and j.kunci then raise exception 'BUTIRAN_KUNCI'; end if;
  if j.versi <> p_versi then raise exception 'BERUBAH'; end if;
  if length(p_butiran::text) > 400000 then raise exception 'TERLALU_BESAR'; end if;
  update public.projek set butiran = p_butiran, versi = versi + 1 where id = p_projek returning * into j; return j;
end $$;
create function public.kunci_butiran(p_projek uuid, p_kunci boolean, p_versi int) returns public.projek language plpgsql security definer set search_path = '' as $$
declare j public.projek;
begin
  if not dalam.ada_projek(p_projek) or dalam.peranan() not in ('penyelia','pemilik') then raise exception 'TIADA_AKSES'; end if;
  select * into j from public.projek where id = p_projek for update;
  if j.versi <> p_versi then raise exception 'BERUBAH'; end if;
  update public.projek set kunci = p_kunci, versi = versi + 1 where id = p_projek returning * into j; return j;
end $$;

create function public.tarik_laporan(p_id uuid) returns public.laporan language plpgsql security definer set search_path = '' as $$
declare l public.laporan;
begin
  select * into l from public.laporan where id = p_id for update;
  if not found or not dalam.ada_projek(l.projek_id) or dalam.peranan() not in ('kontraktor','pemilik') then raise exception 'TIADA_AKSES'; end if;
  if l.status <> 'hantar' then raise exception 'BERUBAH'; end if;
  update public.laporan set status = 'draf', versi = versi + 1, kemaskini = now() where id = p_id returning * into l;
  perform dalam.catat(l, 'Ditarik balik', ''); return l;
end $$;

create function public.padam_laporan(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare l public.laporan;
begin
  select * into l from public.laporan where id = p_id for update;
  if not found or not dalam.ada_projek(l.projek_id) or dalam.peranan() not in ('kontraktor','pemilik') then raise exception 'TIADA_AKSES'; end if;
  if l.status not in ('draf','pulang') then raise exception 'DIKUNCI'; end if;
  perform dalam.catat(l, 'Dipadam', ''); delete from public.laporan where id = p_id;
end $$;

-- ---------- Tindakan penyelia ----------
create function public.semak_laporan(p_id uuid, p_versi int, p_keputusan text, p_ulasan text, p_fail jsonb)
returns public.laporan language plpgsql security definer set search_path = '' as $$
declare l public.laporan;
begin
  select * into l from public.laporan where id = p_id for update;
  if not found or not dalam.ada_projek(l.projek_id) or dalam.peranan() not in ('penyelia','pemilik') then raise exception 'TIADA_AKSES'; end if;
  if l.versi <> p_versi then raise exception 'BERUBAH'; end if;
  if p_keputusan is null or not (p_keputusan = 'sah' and l.status = 'hantar' or p_keputusan = 'pulang' and l.status in ('hantar','sah')) then raise exception 'BERUBAH'; end if;
  if p_keputusan = 'pulang' and coalesce(trim(p_ulasan),'') = '' then raise exception 'PERLU_ULASAN'; end if;
  update public.laporan set status = p_keputusan, ulasan = left(coalesce(p_ulasan,''),5000), fail_k = coalesce(p_fail,'[]'), versi = versi + 1, kemaskini = now(),
    semak_nama = (select nama from public.profil where id = (select auth.uid())), semak_tarikh = (now() at time zone 'Asia/Kuala_Lumpur')::date
    where id = p_id returning * into l;
  perform dalam.catat(l, case when p_keputusan = 'sah' then 'Disahkan' else 'Dipulangkan' end, l.ulasan); return l;
end $$;

-- ---------- Tindakan pemilik ----------
create function public.tetap_pengguna(p_user uuid, p_nama text, p_syarikat text, p_peranan text, p_projek uuid[], p_aktif boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare lain text;
begin
  if dalam.peranan() is distinct from 'pemilik' then raise exception 'TIADA_AKSES'; end if;
  if p_peranan is null or p_peranan not in ('kontraktor','penyelia') or exists (select 1 from public.profil where id = p_user and peranan = 'pemilik') then raise exception 'TIADA_AKSES'; end if;
  if p_peranan = 'kontraktor' and p_aktif then   -- satu projek, satu syarikat kontraktor
    select j.nama || ' (' || q.syarikat || ')' into lain from public.akses a join public.profil q on q.id = a.user_id join public.projek j on j.id = a.projek_id
      where a.projek_id = any(p_projek) and q.id <> p_user and q.aktif and q.peranan = 'kontraktor' and lower(trim(q.syarikat)) <> lower(trim(p_syarikat)) limit 1;
    if lain is not null then raise exception 'SYARIKAT_LAIN:%', lain; end if;
  end if;
  update public.profil set nama = left(trim(p_nama),120), syarikat = left(trim(p_syarikat),160), peranan = p_peranan, aktif = p_aktif where id = p_user;
  delete from public.akses where user_id = p_user;
  insert into public.akses select p_user, x from unnest(p_projek) x on conflict do nothing;
end $$;

create function public.tolak_pengguna(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if dalam.peranan() is distinct from 'pemilik' then raise exception 'TIADA_AKSES'; end if;
  delete from auth.users where id = p_user and exists (select 1 from public.profil where id = p_user and peranan is null);
end $$;

-- Kata laluan sementara; pengguna dipaksa menukarnya selepas log masuk
create function public.kata_laluan_sementara(p_user uuid, p_kata text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if dalam.peranan() is distinct from 'pemilik' or exists (select 1 from public.profil where id = p_user and peranan = 'pemilik') then raise exception 'TIADA_AKSES'; end if;
  if length(coalesce(p_kata,'')) < 10 then raise exception 'KATA_PENDEK'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_kata, extensions.gen_salt('bf', 10)), updated_at = now() where id = p_user;
  delete from auth.sessions where user_id = p_user;
  update public.profil set tukar_kata = true where id = p_user;
end $$;

create function public.kata_laluan_ditukar() returns void language sql security definer set search_path = '' as
$$ update public.profil set tukar_kata = false where id = (select auth.uid()) $$;

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema dalam from public, anon;
grant execute on function dalam.peranan(), dalam.ada_projek(uuid), dalam.fail_boleh(text, boolean) to authenticated;
grant execute on function public.simpan_laporan(uuid,text,uuid,date,jsonb,int,boolean), public.simpan_butiran(uuid,jsonb,int), public.kunci_butiran(uuid,boolean,int), public.tarik_laporan(uuid), public.padam_laporan(uuid),
  public.semak_laporan(uuid,int,text,text,jsonb), public.tetap_pengguna(uuid,text,text,text,uuid[],boolean), public.tolak_pengguna(uuid),
  public.kata_laluan_sementara(uuid,text), public.kata_laluan_ditukar() to authenticated;

-- ---------- Storan lampiran (peribadi) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('lampiran','lampiran',false,20971520,
  array['image/jpeg','image/png','image/webp','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);
create policy lampiran_lihat on storage.objects for select to authenticated using (bucket_id = 'lampiran' and dalam.fail_boleh(name, false));
create policy lampiran_tambah on storage.objects for insert to authenticated with check (bucket_id = 'lampiran' and dalam.fail_boleh(name, true));
create policy lampiran_padam on storage.objects for delete to authenticated using (bucket_id = 'lampiran' and dalam.fail_boleh(name, true));
