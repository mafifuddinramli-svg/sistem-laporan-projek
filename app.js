'use strict';
/* Sistem Pelaporan Projek (SPP): log masuk, akses, laporan harian dan aliran semakan */
const $=s=>document.querySelector(s),app=$('#app');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const HARI=['Ahad','Isnin','Selasa','Rabu','Khamis','Jumaat','Sabtu'],BLN=['Januari','Februari','Mac','April','Mei','Jun','Julai','Ogos','September','Oktober','November','Disember'];
const BOLEH='image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,.xls,.xlsx',JENIS={pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
const CU={C:'Cerah',H:'Hujan',G:'Gerimis',M:'Mendung / kilat'},ST={draf:'Draf',hantar:'Menunggu semakan',pulang:'Perlu dibetulkan',sah:'Disahkan'};
const TX=[['F','kerja','Kerja-kerja yang dilaksanakan & lokasi'],['G','gendala','Kerja-kerja yang tergendala & sebab-sebab'],['H','arahan','Arahan yang diterima'],['I','pelawat','Pelawat (nama, jawatan, organisasi & tujuan)'],['J','ujian','Ujian yang diperlukan'],['K','ulasan','Ulasan penyelia tapak bina']];
const SEC={A:'Cuaca',B:'Keadaan tapak bina',C:'Tenaga kerja',D:'Loji & peralatan',E:'Bahan-bahan yang diterima',...Object.fromEntries(TX.map(t=>[t[0],t[2]]))};
const p2=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()),today=()=>iso(new Date());
const pd=s=>{const a=String(s||'').split('-').map(Number);return new Date(a[0]||2000,(a[1]||1)-1,a[2]||1)};
const fmt=s=>s?pd(s).getDate()+' '+BLN[pd(s).getMonth()]+' '+pd(s).getFullYear():'';
const uid=()=>crypto.randomUUID();
const jam=h=>((h+11)%12+1)+(h<12?' pagi':h<13?' tgh':h<19?' ptg':' mlm');
const num=v=>Math.max(0,parseInt(v,10)||0),orang=t=>num(t.m)+num(t.c)+num(t.i)+num(t.l),jum=r=>(r.tenaga||[]).reduce((a,t)=>a+orang(t),0);
const hujan=r=>[...(r.w||'')].filter(c=>c=='H'||c=='G').length,nfail=r=>Object.values(r.fail||{}).reduce((a,f)=>a+f.length,0);

const K=window.KONFIGURASI||{},sedia=/^https?:\/\//.test(K.url||'')&&!/GANTI/.test(K.url+K.kunci);
const sb=sedia?supabase.createClient(K.url,K.kunci):null;
const PR={kontraktor:'Kontraktor',penyelia:'Penyelia Projek Yayasan Ikhlas'};
let tab='harian',V='senarai',R=null,L=[],P=[],AKU=null,US=[],JJ=[],dirty=0,mth=today().slice(0,7),prj='',brush='C',loaded=false,busy=0,saving=false,buang=[],skrin='masuk',pintu='kontraktor',paparan='penyelia',ralat='',langkah=1,sebabGagal='',URLS={},muatKe=0;

/* ---------- Data ---------- */
const RM={TIADA_AKSES:'Anda tiada akses untuk tindakan ini.',DIKUNCI:'Laporan ini sudah dihantar atau disahkan, jadi tidak boleh diubah.',BUTIRAN_KUNCI:'Butiran projek telah dikunci oleh Yayasan Ikhlas.',BERUBAH:'Laporan ini telah berubah sejak anda membukanya. Buka semula laporan untuk melihat versi terkini.',PERLU_ULASAN:'Tulis ulasan supaya kontraktor tahu apa yang perlu dibetulkan.',TERLALU_BESAR:'Teks laporan terlalu panjang.',KATA_PENDEK:'Kata laluan perlu sekurang-kurangnya 10 aksara.',laporan_berganda:'Sudah ada laporan jenis ini bagi projek dan tarikh atau bulan yang sama.',violates_foreign:'Projek ini sudah ada laporan, jadi tidak boleh dipadam.','violates foreign key':'Projek ini sudah ada laporan, jadi tidak boleh dipadam.'};
const terang=e=>{const m=String(e?.message||e||'');if(m.startsWith('SYARIKAT_LAIN:'))return'Projek ini sudah diberi kepada syarikat kontraktor lain: '+m.slice(14)+'. Satu projek untuk satu syarikat sahaja.';for(const k in RM)if(m.includes(k))return RM[k];return/fetch|network/i.test(m)?'Tiada sambungan internet. Cuba lagi.':'Tindakan tidak berjaya. Cuba lagi.'};
const ok=async q=>{const{data,error}=await q;if(error)throw error;return data},rpc=(f,a)=>ok(sb.rpc(f,a));
const pem=()=>AKU?.peranan==='pemilik',role=()=>!AKU?.aktif?'':pem()?paparan:AKU.peranan;
const edit=()=>R.jenis==='butiran'?role()==='penyelia'||role()==='kontraktor'&&!R.kunci:role()==='kontraktor'&&(R.status==='draf'||R.status==='pulang'),tinjau=()=>role()==='penyelia'&&R.status==='hantar';
const ubahR=x=>({...x.data,kemas:x.kemaskini,jenis:x.jenis,id:x.id,versi:x.versi,status:x.status,projekId:x.projek_id,tarikh:x.tarikh,ulasan:x.status==='hantar'?'':x.ulasan,ulasanLama:x.ulasan,fail:{...(x.data.fail||{}),K:x.status==='hantar'?[]:x.fail_k||[]},semakNama:x.semak_nama,sah:x.status==='sah'?x.semak_nama:'',tsah:x.status==='sah'?x.semak_tarikh:''});
async function muat(){
  if(!role())return;const n=++muatKe,[y,m]=mth.split('-').map(Number),hujung=mth+'-'+p2(new Date(y,m,0).getDate());
  try{
    const[a,b,c,d]=await Promise.all([ok(sb.from('projek').select('*').order('nama')),ok(sb.from('laporan').select('*').eq('jenis','harian').gte('tarikh',mth+'-01').lte('tarikh',hujung).limit(1000)),ok(sb.from('laporan').select('*').eq('status',role()==='penyelia'?'hantar':'pulang').order('tarikh').limit(200)),prj?ok(sb.from('laporan').select('*').eq('projek_id',prj).neq('jenis','harian').limit(500)):[]]);
    if(n!==muatKe)return;P=a;const u={};for(const r of[...b,...c,...d])u[r.id]=r;L=Object.values(u).map(ubahR);loaded=true;
    if(V==='senarai')render();
  }catch(e){if(n===muatKe){loaded=true;note(terang(e))}}
}
async function muatPengguna(){const[a,b]=await Promise.all([ok(sb.from('profil').select('*').order('dicipta',{ascending:false})),ok(sb.from('akses').select('*'))]);US=a.map(u=>({...u,projek:b.filter(x=>x.user_id===u.id).map(x=>x.projek_id)}))}
async function muatFail(){if(!R)return;const id=R.id,ps=Object.values(R.fail).flat().map(f=>f.id).filter(p=>!URLS[p]);if(ps.length){try{for(const x of await ok(sb.storage.from('lampiran').createSignedUrls(ps,3600)))if(x.signedUrl)URLS[x.path]=x.signedUrl}catch{}}if(R?.id===id)document.querySelectorAll('[data-f]').forEach(x=>{const u=URLS[x.dataset.f];if(u)x.tagName==='IMG'?x.src=u:x.href=u})}
const baru=t=>({id:uid(),jenis:'harian',versi:0,status:'draf',projekId:'',projek:'',kontrak:'',kontraktor:'',tarikh:t||today(),w:'-'.repeat(24),keadaan:'',tenaga:[{n:'',m:'',c:'',i:'',l:''}],loji:[{n:'',k:''}],bahan:[{n:'',k:''}],kerja:'',gendala:'',arahan:'',pelawat:'',ujian:'',ulasan:'',fail:{},sedia:'',tsedia:'',sah:'',tsah:''});
const keep=()=>{if(role()!=='kontraktor')return;const kd='lh-draf-'+AKU.id;try{dirty?localStorage.setItem(kd,JSON.stringify({R,buang})):localStorage.removeItem(kd)}catch{}};
const touch=()=>{dirty++;keep();stat()};
const ask=(t,bs)=>new Promise(r=>{const d=$('#dlg');$('#dlgt').innerHTML=`<p style="margin:0">${esc(t)}</p>`;$('#dlgb').innerHTML=bs.map((b,i)=>`<button value="${i}" class="${b[1]||''}">${esc(b[0])}</button>`).join('');$('#dlgb').onclick=e=>{const b=e.target.closest('button');if(b){d.close();r(+b.value)}};d.oncancel=()=>r(-1);d.showModal()});
const note=(t,bs='')=>{const n=$('#note');n.hidden=!t;n.firstElementChild.innerHTML=t?`<span>${esc(t)}</span>${bs}`:''};


/* ---------- Log masuk ---------- */
const kata=(id,l,ac)=>`<label>${l}<span class="pw"><input type="password" id="${id}" autocomplete="${ac}" required minlength="${ac==='current-password'?1:10}"><button type="button" data-lihat="${id}">Lihat</button></span></label>`;
const KELUAR='<button data-a="akaun">Akaun</button><button data-a="logkeluar">Log keluar</button>';
function login(){
  $('#nav').innerHTML='';const d=skrin==='daftar';
  app.innerHTML=`<div class="log"><div class="art"><div><h1>Sistem Pelaporan Projek (SPP)</h1><p class="yi">Yayasan Ikhlas</p><p>Laporan harian, milestone dan bulanan daripada tapak hingga ke bilik mesyuarat.</p></div>
  <svg viewBox="0 0 640 400" role="img" aria-label="Ilustrasi projek Yayasan Ikhlas: air bumi, solar, surau dan sekolah" preserveAspectRatio="xMidYMax slice"><circle cx="252" cy="112" r="30" fill="#d5daf0"/><path d="M0 238Q110 168 235 222T450 206T640 196V320H0z" fill="#243371"/><path d="M0 318H640V400H0z" fill="#0a1138"/><path d="M0 376Q80 366 160 376T320 376T480 376T640 376V400H0z" fill="#5f8fd0"/><g fill="none" stroke="#fff" stroke-width="6"><path d="M42 318L54 196M126 318L114 196M48 258H120"/><path stroke-width="3.5" d="M46 272L117 232M122 272L51 232M44 314L121 262M124 314L47 262"/></g><path d="M36 128h96v66q0 6-6 6H42q-6 0-6-6z" fill="#fff"/><path d="M36 158h96v36q0 6-6 6H42q-6 0-6-6z" fill="#5f8fd0"/><path d="M30 128L84 100L138 128z" fill="#d52027"/><path d="M84 200V388" stroke="#d5daf0" stroke-width="7"/><path d="M84 292H146V304" fill="none" stroke="#d5daf0" stroke-width="6"/><path d="M146 306q7 9 0 12q-7-3 0-12z" fill="#8fbaf0"/><g stroke="#d5daf0" stroke-width="6"><path d="M196 318V276M236 318V276M276 318V276M306 318V276"/></g><path d="M186 226H316V280H186z" fill="#fff"/><path d="M174 228L208 176H296L328 228z" fill="#d52027"/><path d="M206 216L225 184H288L303 216z" fill="#111c55" stroke="#fff" stroke-width="3"/><path d="M246 184L238 216M267 184L270 216M215 200H296" stroke="#8fa0e0" stroke-width="2"/><g fill="#aab4e0"><path d="M200 242h22v18h-22zM282 242h22v18h-22z"/></g><path d="M240 240h26v40h-26z" fill="#243371"/><path d="M253 280V318M243 292h20M243 305h20" stroke="#d5daf0" stroke-width="4"/><path d="M356 236H456V318H356z" fill="#fff"/><path d="M348 228H464V238H348z" fill="#d5daf0"/><path d="M372 228C366 190 398 182 406 164C414 182 446 190 440 228z" fill="#d52027"/><path d="M406 166V148" stroke="#fff" stroke-width="3"/><path d="M411 134a9 9 0 1 0 3 13a7 7 0 1 1-3-13z" fill="#fff"/><path d="M340 190h14v128h-14z" fill="#fff"/><path d="M336 190h22v7h-22z" fill="#d5daf0"/><path d="M339 190Q340 176 347 168Q354 176 355 190z" fill="#d52027"/><g fill="#aab4e0"><path d="M366 286v-20q0-12 10-16q10 4 10 16v20zM426 286v-20q0-12 10-16q10 4 10 16v20z"/></g><path d="M393 318v-40q0-16 13-22q13 6 13 22v40z" fill="#243371"/><path d="M484 214H620V318H484z" fill="#fff"/><path d="M474 216L492 192H612L630 216z" fill="#d52027"/><path d="M484 262H620V270H484z" fill="#d5daf0"/><g fill="#aab4e0"><path d="M494 228h17v22h-17z"/><path d="M519 228h17v22h-17z"/><path d="M544 228h17v22h-17z"/><path d="M569 228h17v22h-17z"/><path d="M594 228h17v22h-17z"/><path d="M494 280h17v20h-17z"/><path d="M519 280h17v20h-17z"/><path d="M569 280h17v20h-17z"/><path d="M594 280h17v20h-17z"/></g><path d="M543 278h20v40h-20z" fill="#243371"/><g fill="#fff" font-family="Poppins,sans-serif" font-size="17" font-weight="600" text-anchor="middle"><text x="112" y="349" text-anchor="start" id="x1">Air bumi</text><text x="251" y="349">Solar</text><text x="401" y="349">Surau</text><text x="552" y="349">Sekolah</text></g></svg></div>
  <div class="in"><div class="logo"><img src="logo.png" alt="Yayasan Ikhlas, Peduli dan Prihatin"></div><h2>${d?'Daftar akaun baharu':'Log masuk'}</h2><div class="tabs">${Object.keys(PR).map(k=>`<button type="button" data-pintu="${k}" aria-pressed="${k===pintu}">${k==='kontraktor'?'Kontraktor':'Penyelia'}</button>`).join('')}</div>
  ${sedia?'':'<p class="err">Laman ini belum disambungkan kepada pangkalan data. Isi konfigurasi.js mengikut PANDUAN.md.</p>'}
  <form id="${d?'fdaftar':'fmasuk'}">${d?'<label>Nama penuh<input id="dn" autocomplete="name" required maxlength="120"></label><label>'+(pintu==='kontraktor'?'Nama syarikat':'Jabatan')+'<input id="ds" autocomplete="organization" required maxlength="160"></label><label>Projek yang terlibat<input id="dj" maxlength="200"></label>':''}
  <label>E-mel<input type="email" id="em" autocomplete="username" required></label>${kata('kl',d?'Kata laluan (sekurang-kurangnya 10 aksara)':'Kata laluan',d?'new-password':'current-password')}
  <p class="err" role="alert" id="ral">${esc(ralat)}</p><button class="p" ${sedia?'':'disabled'}>${d?'Daftar':'Log masuk sebagai '+(pintu==='kontraktor'?'kontraktor':'penyelia')}</button></form>
  <button class="link" data-a="${d?'kemasuk':'kedaftar'}">${d?'Sudah ada akaun? Log masuk':'Belum ada akaun? Daftar di sini'}</button>
  ${d?'<small>Akaun baharu perlu diluluskan oleh Yayasan Ikhlas sebelum boleh digunakan.</small>':'<small>Terlupa kata laluan? Hubungi pentadbir Yayasan Ikhlas untuk kata laluan sementara.</small>'}</div></div>`;
}
function tunggu(){$('#nav').innerHTML='<button data-a="logkeluar">Log keluar</button>';app.innerHTML=`<div class="box"><h2>${AKU.peranan?'Akses anda telah ditamatkan':'Pendaftaran anda sedang menunggu kelulusan'}</h2><p>${AKU.peranan?'Hubungi Yayasan Ikhlas jika ini satu kesilapan.':'Yayasan Ikhlas akan meluluskan akaun dan menetapkan projek anda.'}</p><p>${esc(AKU.nama)}, ${esc(AKU.syarikat)}<br>${esc(AKU.emel)}</p>${AKU.peranan?'':'<div><button class="p" data-a="semaksemula">Semak semula status</button></div>'}</div>`}
function akaun(){$('#nav').innerHTML=(AKU.tukar_kata?'':'<button data-a="back">Kembali</button>')+'<button data-a="logkeluar">Log keluar</button>';
  app.innerHTML=`<div class="box"><h2>${AKU.tukar_kata?'Tetapkan kata laluan baharu':'Akaun saya'}</h2><p>${AKU.tukar_kata?'Anda menggunakan kata laluan sementara. Tukar sebelum meneruskan.':esc(AKU.nama)+', '+esc(AKU.syarikat)+'<br>'+esc(AKU.emel)}</p><form id="fkata">${kata('k1','Kata laluan baharu (sekurang-kurangnya 10 aksara)','new-password')}${kata('k2','Ulang kata laluan baharu','new-password')}<p class="err" role="alert" id="ral"></p><div><button class="p">Tukar kata laluan</button></div></form></div>`}
const kotak=u=>`<div class="full"><b>Projek yang boleh diakses</b><div class="pj">${P.map(p=>`<label><input type="checkbox" data-pj="${esc(u.id)}" value="${esc(p.id)}" ${u.projek.includes(p.id)?'checked':''}>${esc(p.nama)}</label>`).join('')||'<span>Tambah projek dahulu.</span>'}</div></div>`;
const kad=(u,b)=>`<div class="card"><label>Nama<input id="n-${esc(u.id)}" value="${esc(u.nama)}"></label><label>Syarikat / jabatan<input id="s-${esc(u.id)}" value="${esc(u.syarikat)}"></label><label>Peranan<select id="r-${esc(u.id)}">${Object.keys(PR).map(k=>`<option value="${k}" ${k===(u.peranan||u.peranan_mohon)?'selected':''}>${PR[k]}</option>`).join('')}</select></label><div><small>${esc(u.emel)}<br>${u.peranan?(u.aktif?'Aktif':'Akses ditamatkan'):'Projek dimohon: '+esc(u.projek_mohon||'tidak dinyatakan')}</small></div>${kotak(u)}<div class="row full">${b}</div></div>`;
function akses(){
  const bh=US.filter(u=>!u.peranan),ad=US.filter(u=>u.peranan&&u.peranan!=='pemilik');$('#nav').innerHTML='<button data-a="back">Kembali</button><button data-a="logkeluar">Log keluar</button>';
  app.innerHTML=`<section style="border:0"><h2>Pendaftaran baharu (${bh.length})</h2>${bh.map(u=>kad(u,`<button class="p" data-lulus="${esc(u.id)}">Luluskan</button><button class="bad" data-tolak="${esc(u.id)}">Tolak</button>`)).join('')||'<p>Tiada pendaftaran baharu. Kongsi pautan laman ini supaya kontraktor dan penyelia boleh mendaftar.</p>'}</section>
  <section><h2>Projek</h2>${P.map(p=>`<div class="card"><div><b>${esc(p.nama)}</b><br><small>${esc([p.kontrak,p.kontraktor].filter(Boolean).join(', '))}</small></div><div class="row"><button data-pe="${esc(p.id)}">Ubah</button><button class="bad" data-px="${esc(p.id)}">Padam</button></div></div>`).join('')}
  <div class="card"><input type="hidden" id="pid"><label class="full">Nama projek<input id="pn" maxlength="200"></label><label>No. kontrak<input id="pk"></label><label>Kontraktor<input id="pc"></label><div class="full"><button class="p" data-a="projek" id="pb">Tambah projek</button></div></div></section>
  <section><h2>Pengguna</h2>${ad.map(u=>kad(u,`<button data-lulus="${esc(u.id)}">${u.aktif?'Simpan perubahan':'Aktifkan semula'}</button><button data-sementara="${esc(u.id)}">Kata laluan sementara</button>${u.aktif?`<button class="bad" data-tamat="${esc(u.id)}">Tamatkan akses</button>`:''}`)).join('')||'<p>Belum ada pengguna diluluskan.</p>'}</section>`;
}

/* ---------- Senarai ---------- */
const mine=()=>L.filter(r=>r.jenis==='harian'&&(!prj||r.projekId===prj)&&String(r.tarikh).startsWith(mth)).sort((a,b)=>a.tarikh<b.tarikh?1:-1);
function senarai(){
  const ps=P,[y,m]=mth.split('-').map(Number),n=new Date(y,m,0).getDate(),off=(new Date(y,m-1,1).getDay()+6)%7,rs=mine();
  let c=['Isn','Sel','Rab','Kha','Jum','Sab','Aha'].map(d=>`<span>${d}</span>`).join('')+'<i></i>'.repeat(off);
  for(let d=1;d<=n;d++){const t=mth+'-'+p2(d),x=rs.filter(r=>r.tarikh===t),r=x[0],s=r&&ST[r.status]?r.status:'';
    c+=`<button data-day="${t}" class="${s} ${t===today()?'now':''}" aria-label="${fmt(t)}: ${r?x.length+' laporan':'tiada laporan'}"><b>${d}</b>${r?`<small>${x.length>1?x.length+' laporan':ST[s]+(hujan(r)?', hujan '+hujan(r)+' j':'')}</small>`:''}</button>`}
  const baris=r=>`<button class="li" data-open="${esc(r.id)}"><b>${pd(r.tarikh).getDate()} ${BLN[pd(r.tarikh).getMonth()].slice(0,3)}, ${HARI[pd(r.tarikh).getDay()].slice(0,3)}</b><span>${esc(r.projek)}</span><em class="${r.status==='pulang'?'pulang':''}">${ST[r.status]||''}</em><small>${jum(r)} pekerja, ${hujan(r)} jam hujan, ${nfail(r)} lampiran</small></button>`;
  app.innerHTML=tabs()+perlu()+tiada()+`<div class="tools"><div class="mth"><button data-a="prev" aria-label="Bulan sebelum">&lt;</button><b>${BLN[m-1]} ${y}</b><button data-a="next" aria-label="Bulan berikut">&gt;</button></div>
  <label>Projek<select id="prj"><option value="">Semua projek</option>${ps.map(p=>`<option value="${esc(p.id)}" ${p.id===prj?'selected':''}>${esc(p.nama)}</option>`).join('')}</select></label></div>
  <div class="cal">${c}</div>
  <div class="sum"><span><b>${new Set(rs.map(r=>r.tarikh)).size}</b>hari dilaporkan</span><span><b>${rs.reduce((a,r)=>a+hujan(r),0)}</b>jam hujan / gerimis</span><span><b>${rs.length?Math.round(rs.reduce((a,r)=>a+jum(r),0)/rs.length):0}</b>purata pekerja</span><span><b>${rs.filter(r=>r.status!=='sah').length}</b>belum disahkan</span></div>
  <div class="row" style="justify-content:space-between;margin-bottom:8px"><h2>Laporan bulan ini</h2>${rs.length?'<button data-a="csv">Muat turun CSV</button>':''}</div>
  ${rs.map(baris).join('')||`<p>${loaded?'Belum ada laporan bagi bulan ini.'+(role()==='kontraktor'?' Tekan satu tarikh pada kalendar untuk mula mengisi.':''):'Memuatkan laporan…'}</p>`}`;

}

function navUtama(){
  const nm=US.filter(u=>!u.peranan).length;
  $('#nav').innerHTML=(pem()?`<select id="as" aria-label="Lihat sebagai"><option value="penyelia">Sebagai penyelia</option><option value="kontraktor" ${paparan==='kontraktor'?'selected':''}>Sebagai kontraktor</option></select><button data-a="akses">Akses & projek${nm?' ('+nm+')':''}</button>`:'')+(role()==='kontraktor'&&tab==='harian'?'<button class="p" data-a="new">Laporan baharu</button>':'')+KELUAR;
}

/* ---------- Borang ---------- */
function lamp(k){const fs=R.fail[k]||[],b=k==='K'?tinjau():edit();
  return `<div class="fs">${fs.map((f,i)=>`<div class="f"><a data-f="${esc(f.id)}" ${URLS[f.id]?`href="${esc(URLS[f.id])}"`:''} target="_blank" rel="noopener">${/^image/.test(f.type)?`<img data-f="${esc(f.id)}" crossorigin="anonymous" ${URLS[f.id]?`src="${esc(URLS[f.id])}"`:''} alt="${esc(f.kap||f.nama)}">`:esc(f.nama)}</a><input id="k-${k}-${i}" data-p="fail.${k}.${i}.kap" value="${esc(f.kap)}" placeholder="Keterangan" aria-label="Keterangan ${esc(f.nama)}"><button type="button" class="hid" data-rm="${k}.${i}" aria-label="Buang ${esc(f.nama)}">X</button></div>`).join('')}</div>
  ${b?`<label class="up hid">Lampirkan gambar / dokumen<input type="file" id="u-${k}" data-up="${k}" multiple accept="${BOLEH}"></label>`:''}`}
const att=k=>`<div class="att" id="att-${k}">${lamp(k)}</div>`;
const sec=(k,b)=>`<section><h2><b>${k}</b>${esc(SEC[k])}</h2>${b}${att(k)}</section>`;
function jadual(k){const inp=(i,f,l,x='')=>`<input id="${k}-${i}-${f}" data-p="${k}.${i}.${f}" value="${esc(R[k][i][f])}" aria-label="${l} baris ${i+1}" ${x}>`,del=i=>`<td class="z"><button type="button" class="hid" data-del="${k}.${i}" aria-label="Buang baris ${i+1}">X</button></td>`;
  const h=k==='tenaga'?'<th>Tred / subkontrak</th>'+['Melayu','Cina','India','Lain-lain'].map(x=>`<th class="n"><abbr title="${x}">${x[0]}</abbr></th>`).join('')+'<th class="j">J</th><th></th>':k==='loji'?'<th>Jenis loji / peralatan</th><th>Kualiti</th><th></th>':'<th>Jenis bahan</th><th>Kuantiti / no. D.O.</th><th></th>';
  const b=R[k].map((r,i)=>'<tr><td>'+inp(i,'n','Butiran')+'</td>'+(k==='tenaga'?['m','c','i','l'].map(f=>`<td class="n">${inp(i,f,{m:'Melayu',c:'Cina',i:'India',l:'Lain-lain'}[f],'inputmode="numeric"')}</td>`).join('')+`<td class="j" id="j${i}">${orang(r)||''}</td>`:`<td>${inp(i,'k',k==='loji'?'Kualiti':'Kuantiti atau no. D.O.')}</td>`)+del(i)+'</tr>').join('');
  return `<table class="t"><thead><tr>${h}</tr></thead><tbody>${b}</tbody>${k==='tenaga'?`<tfoot><tr><td colspan="5">Jumlah tenaga kerja</td><td class="j" id="jj">${jum(R)}</td><td></td></tr></tfoot>`:''}</table><button type="button" class="hid" data-add="${k}" style="margin-top:8px">Tambah baris</button>`}
function dail(s){const o=130,r=92,pt=(a,q)=>[o+q*Math.sin(a*Math.PI/180),o-q*Math.cos(a*Math.PI/180)].map(v=>v.toFixed(1)).join(' ');let g='';
  for(let i=0;i<12;i++){const h=(s+i)%24,a=(h%12)*30,c=R.w[h]in CU?R.w[h]:'0';g+=`<path data-h="${h}" class="c${c}" d="M${o} ${o}L${pt(a,r)}A${r} ${r} 0 0 1 ${pt(a+30,r)}Z" tabindex="0" role="button" aria-label="${lab(h)}"/><text x="${pt(a,101).split(' ')[0]}" y="${+pt(a,103).split(' ')[1]+4}" text-anchor="${a%180?a<180?'start':'end':'middle'}">${jam(h)}</text>`}
  return `<svg viewBox="-10 14 280 232">${g}</svg>`}
const lab=h=>`${jam(h)} hingga ${jam((h+1)%24)}: ${CU[R.w[h]]||'belum diisi'}`;
const med=(p,l,x='',c='')=>`<label class="${c}">${l}<input id="${p}" data-p="${p}" value="${esc(R[p])}" ${x}></label>`;
function borang(){if(R.jenis==='harian')borangHarian();else{const f={butiran:isiButiran,milestone:isiMilestone,bulanan:isiBulanan}[R.jenis];app.innerHTML=rangka((edit()||R.jenis==='butiran'?`<h2 class="lt">${R.jenis==='butiran'?'Butiran projek: '+esc(R.projek):'Laporan '+JN[R.jenis].toLowerCase()+(R.jenis==='bulanan'?' '+blp(R.tarikh):'')}</h2>`:'')+`<fieldset id="fs" ${edit()?'':'disabled'}>${f()}</fieldset>`);kira();if(R.jenis==='bulanan')harianBulan()}
  $('#nav').innerHTML='<button data-a="back">Tutup</button>';stat();if(R.jenis!=='butiran'){muatFail();jejak()}
}
/* Borang harian: lima langkah semasa mengisi, satu halaman semasa menyemak. Medan dan huruf bahagian A-K kekal sama. */
const LK=['Cuaca dan tapak','Pekerja dan loji','Kerja dan gambar','Bahan dan pelawat','Semak dan hantar'];
const teksSec=k=>{const[,f,l]=TX.find(t=>t[0]===k);return sec(k,`<textarea id="${f}" data-p="${f}" aria-label="${l}" style="margin-top:10px">${esc(R[f])}</textarea>`)};
function borangHarian(){
  const ed=edit(),pp=P,kos=(l,k)=>`<label>${l}<input id="${k}" value="${esc(R[k])}" readonly></label>`,lk=(n,h)=>`<div class="lk" data-l="${n}" ${ed&&n!==langkah?'hidden':''}>${h}</div>`;
  const atas=`<div class="top"><label class="x2">Projek<select id="projekId" data-p="projekId"><option value="">Pilih projek</option>${pp.map(p=>`<option value="${esc(p.id)}" ${p.id===R.projekId?'selected':''}>${esc(p.nama)}</option>`).join('')}${R.projekId&&!pp.some(p=>p.id===R.projekId)?`<option value="${esc(R.projekId)}" selected>${esc(R.projek)}</option>`:''}</select></label>${kos('No. kontrak','kontrak')}${kos('Kontraktor','kontraktor')}<label class="x2">Tarikh <span id="hari">(${HARI[pd(R.tarikh).getDay()]})</span><input type="date" id="tarikh" data-p="tarikh" value="${esc(R.tarikh)}"></label></div>`;
  const cuacaB=`<div class="sky"><h2>A. Cuaca</h2>${ed?`<p>Pilih cuaca, kemudian tekan petak jam. Tekan sekali lagi untuk memadam.</p>
  <div class="brush">${Object.keys(CU).map(k=>`<button type="button" data-b="${k}" aria-pressed="${k===brush}"><svg viewBox="0 0 26 26" aria-hidden="true"><rect width="26" height="26" class="c${k}"/></svg>${CU[k]}</button>`).join('')}</div>`:''}
  <div class="dials"><figure>${dail(6)}<figcaption>Siang, 6 pagi – 6 petang</figcaption></figure><figure>${dail(18)}<figcaption>Malam, 6 petang – 6 pagi</figcaption></figure></div>
  <div class="row" style="margin-top:12px"><button type="button" class="hid" data-a="isi">Isi 8 pagi – 5 petang</button><button type="button" class="hid" data-a="padam">Padam semua</button><b id="jh">Hujan / gerimis: ${hujan(R)} jam</b></div>${att('A')}</div>`;
  const isi=lk(1,atas+cuacaB+sec('B',`<div class="row" style="margin-top:10px">${['Kering','Basah'].map(k=>`<button type="button" data-k="${k}" aria-pressed="${R.keadaan===k}" class="${R.keadaan===k?'p':''}">${k}</button>`).join('')}</div>`))
   +lk(2,`<button type="button" class="hid" data-a="salin" style="margin-bottom:16px">Salin pekerja & loji terdahulu</button><div class="cols"><div>${sec('C',`<div id="tb-tenaga">${jadual('tenaga')}</div>`)}</div><div>${sec('D',`<div id="tb-loji">${jadual('loji')}</div>`)}</div></div>`)
   +lk(3,teksSec('F')+teksSec('G'))
   +lk(4,`<div class="cols"><div>${sec('E',`<div id="tb-bahan">${jadual('bahan')}</div>`)}${teksSec('H')}</div><div>${teksSec('I')}${teksSec('J')}</div></div>`)
   +lk(5,(ed?'<ul class="rs" id="rs"></ul>':'')+`<section><h2>Disediakan oleh (kontraktor)</h2><div class="two">${med('sedia','Nama')}${med('tsedia','Tarikh','type="date"')}</div></section>`);
  const kepalaL=ed?`<div class="lkh" id="lkh"></div><h2 class="lt" id="lt" tabindex="-1"></h2>`:`<div class="ks"><div>Hujan / gerimis<b>${hujan(R)} jam</b></div><div>Pekerja<b>${jum(R)}</b></div><div>Tapak<b>${esc(R.keadaan)||'-'}</b></div><div>Lampiran<b>${nfail({fail:{...R.fail,K:[]}})}</b></div></div>`;
  app.innerHTML=rangka(`${kepalaL}<fieldset id="fs" ${ed?'':'disabled'}>${isi}</fieldset>`);if(ed)tunjukLangkah();
}
function tunjukLangkah(){
  document.querySelectorAll('.lk').forEach(x=>x.hidden=+x.dataset.l!==langkah);
  $('#lkh').innerHTML=LK.map((t,i)=>`<button type="button" data-langkah="${i+1}" class="${i<langkah?'a':''}" ${i+1===langkah?'aria-current="step"':''} aria-label="Langkah ${i+1}: ${t}">${t}</button>`).join('');
  $('#lt').innerHTML=`<small>Langkah ${langkah} daripada 5</small>${LK[langkah-1]}`;
  if(langkah===5){const n=k=>R[k].filter(r=>String(r.n).trim()).length,g=nfail({fail:{...R.fail,K:[]}}),t=k=>String(R[k]).trim(),ct=[R.w.includes('C')&&'Cerah',hujan(R)&&'hujan '+hujan(R)+' jam',R.w.includes('M')&&'mendung'].filter(Boolean).join(', ');
    $('#rs').innerHTML=[[1,'Projek dan tarikh',R.projek?R.projek+', '+fmt(R.tarikh):'',1],[1,'Cuaca',ct,1],[1,'Keadaan tapak',R.keadaan,1],[2,'Pekerja',jum(R)?jum(R)+' orang':''],[2,'Loji dan peralatan',n('loji')?n('loji')+' jenis':''],[3,'Kerja dilaksanakan',t('kerja')?'Diisi':''],[3,'Kerja tergendala',t('gendala')?'Diisi':''],[4,'Bahan diterima',n('bahan')?n('bahan')+' jenis':''],[4,'Arahan, pelawat dan ujian',[t('arahan')&&'arahan',t('pelawat')&&'pelawat',t('ujian')&&'ujian'].filter(Boolean).join(', ')],[3,'Gambar dan dokumen',g?g+' fail':'']].map(([k,l,v,w])=>`<li><button type="button" data-langkah="${k}"><span>${l}</span><b class="${!v&&w?'x':''}">${esc(v)||(w?'Belum diisi':'Tiada')}</b></button></li>`).join('')}
  $('#bb').innerHTML=butangBar();stat();
}
async function keLangkah(n,simpanDulu){
  if(n===langkah||n<1||n>5||busy||saving)return;
  if(n>1&&(!R.projekId||!R.tarikh)){note('Pilih projek dan tarikh dahulu.');$(R.projekId?'#tarikh':'#projekId')?.focus();return}
  if(simpanDulu&&dirty){sebabGagal='';const o=await simpan();if(!o&&sebabGagal&&!/fetch|network/i.test(sebabGagal))return;if(!R||V!=='borang')return;if(o)note('')}
  langkah=n;tunjukLangkah();scrollTo(0,0);$('#lt').focus({preventScroll:true});
}
function stat(){const s=$('#st');if(!s)return;s.textContent=R.jenis==='butiran'&&!busy&&!saving?(R.kunci?'Dikunci':'Belum dikunci')+(dirty?', belum disimpan':''):busy?'Memuat naik '+busy+' fail…':saving?'Menyimpan…':(ST[R.status]||'')+(dirty?', belum disimpan':R.versi?', tersimpan':'');document.querySelectorAll('.bar button,.kp button').forEach(b=>b.disabled=!!busy||saving)}
async function jejak(){const id=R.id;if(!R.versi)return;try{const a=await ok(sb.from('jejak').select('masa,nama,tindakan,ulasan').eq('laporan_id',id).order('id'));if(R?.id===id&&$('#jjs')){$('#jjs').hidden=!a.length;$('#jjl').innerHTML=a.map(x=>`<li><b>${esc(x.tindakan)}</b> oleh ${esc(x.nama)}, ${esc(new Date(x.masa).toLocaleString('ms-MY',{timeZone:'Asia/Kuala_Lumpur',dateStyle:'medium',timeStyle:'short'}))}${x.ulasan?'<br>'+esc(x.ulasan):''}</li>`).join('')}}catch{}}
const dipulang=()=>`${R.status==='pulang'?`<div class="due" style="padding-bottom:14px"><h2>Dipulangkan oleh ${esc(R.semakNama)}</h2><p class="pre">${esc(R.ulasan)}</p></div>`:''}`;
const hariTunggu=r=>Math.max(0,Math.floor((Date.now()-new Date(r.kemas||Date.now()))/864e5));
function ulas(){const tj=tinjau();return`<fieldset id="fk" ${tj?'':'disabled'}><section><h2>${R.jenis==='harian'?'<b>K</b>':''}Ulasan penyelia projek</h2>
  ${tj?`${R.ulasanLama?`<p class="pre">Ulasan semakan terdahulu: ${esc(R.ulasanLama)}</p>`:''}<textarea id="ulasan" data-p="ulasan" aria-label="Ulasan penyelia" placeholder="Wajib diisi jika laporan dipulangkan" style="margin-top:10px">${esc(R.ulasan)}</textarea>`:`<p class="pre">${esc(R.ulasan)||(R.status==='sah'?'Tiada ulasan.':'Diisi oleh penyelia semasa semakan.')}</p>`}${tj||R.fail.K?.length?att('K'):''}
  ${R.status==='sah'?`<p style="margin-top:10px"><b>Disahkan oleh ${esc(R.sah)}, ${fmt(R.tsah)}</b></p>`:''}</section></fieldset>`}
function rangka(isi){
  const ed=edit(),sj='<section id="jjs" hidden><h2>Sejarah laporan</h2><ul class="hist" id="jjl"></ul></section>',bar=`<div class="bar"><div class="w row"><span id="st"></span><div class="row" id="bb">${butangBar()}</div></div></div>`;
  if(R.jenis==='butiran')return isi+bar;
  if(ed)return dipulang()+isi+(R.fail.K?.length?ulas():'')+sj+(R.versi?'<button class="bad" data-a="padamlap">Padam laporan</button>':'')+bar;
  const lain=tinjau()?L.filter(r=>r.status==='hantar'&&r.id!==R.id).sort((a,b)=>a.kemas<b.kemas?-1:1).slice(0,5):[];
  return`<div class="kj"><h2>Laporan ${JN[R.jenis].toLowerCase()}, ${tajukL(R)}</h2><span class="st ${R.status}">${ST[R.status]}</span><p>${esc(R.projek)}. Disediakan oleh ${esc(R.sedia)||'-'}.</p></div><div class="semak"><div>${isi}${sj}</div><aside>${ulas()}${tinjau()?`<div class="kp"><button class="p" data-a="sahkan">Sahkan</button><button class="bad" data-a="pulang">Pulangkan</button><p class="nt">Selepas disahkan, laporan dikunci dan nama anda direkodkan.</p></div>`:''}${lain.length?`<div class="gl"><h2>Seterusnya dalam senarai</h2>${lain.map(r=>`<button class="li" data-open="${esc(r.id)}"><b>${JN[r.jenis]}, ${tajukL(r)}</b><em>${hariTunggu(r)?hariTunggu(r)+' hari':'Hari ini'}</em><small>${esc(r.projek)}</small></button>`).join('')}</div>`:''}</aside></div>`+bar;
}
function butangBar(){const ed=edit(),tj=tinjau(),ro=role(),hr=R.jenis==='harian'&&ed,x=R.jenis==='bulanan'?'<button data-a="slaid">Slide PPTX</button>':R.jenis==='butiran'||hr&&langkah<5?'':'<button data-a="pdf">PDF</button>';
  if(hr)return(langkah>1?'<button data-a="undur">Kembali</button>':'')+x+(langkah<5?'<button data-a="simpan">Simpan</button><button class="p" data-a="maju">Seterusnya</button>':'<button class="p" data-a="hantar">Hantar</button>');
  return x+(ed?'<button data-a="simpan">Simpan</button>'+(R.jenis==='butiran'?'':'<button class="p" data-a="hantar">Hantar</button>'):'')+(ro==='kontraktor'&&R.status==='hantar'?'<button data-a="tarik">Tarik balik</button>':'')+(tj?'<button class="bad kpb" data-a="pulang">Pulangkan</button><button class="p kpb" data-a="sahkan">Sahkan</button>':'')+(ro==='penyelia'&&R.status==='sah'?'<button data-a="buka">Buka semula</button>':'')}
const render=()=>{document.body.classList.toggle('login',!AKU);!AKU?login():!AKU.aktif?tunggu():AKU.tukar_kata||V==='akaun'?akaun():V==='borang'&&R?borang():V==='akses'&&pem()?akses():halaman()};

/* ---------- Simpan ---------- */
const norm=r=>{if(r.jenis&&r.jenis!=='harian')return{...ASAS[r.jenis](),...JSON.parse(JSON.stringify(r))};const b=baru(),x=JSON.parse(JSON.stringify(r)),o={...b,...x};for(const k of['tenaga','loji','bahan'])if(!Array.isArray(o[k])||!o[k].length)o[k]=b[k];o.fail=o.fail||{};o.w=String(o.w||'').padEnd(24,'-').slice(0,24);return o};
const isian=()=>{const x=JSON.parse(JSON.stringify(R));for(const k of['id','jenis','versi','status','projekId','tarikh','ulasan','ulasanLama','semakNama','sah','tsah','kemas'])delete x[k];delete x.fail.K;return x};
async function simpan(st){
  if(saving||busy)return false;
  if(R.jenis==='butiran')return simpanButiran();
  if(!R.projekId||!R.tarikh){note('Pilih projek dan tarikh dahulu.');$(R.projekId?'#tarikh':'#projekId')?.focus();return false}
  if(st==='hantar'){const m=[];if(R.jenis==='harian'){if(!/[CHGM]/.test(R.w))m.push('cuaca');if(!R.keadaan)m.push('keadaan tapak')}if(R.jenis==='bulanan'){if(!ada(R.fz))m.push('kemajuan fizikal sebenar');if(!ada(R.kwI)&&!ada(R.kwC))m.push('kemajuan kewangan sebenar')}if(R.jenis==='milestone'){if(!ada(R.siapPc))m.push('peratus siap');if(R.keadaanMs==='siap'&&!R.siapSebenar)m.push('tarikh siap sebenar')}if(!R.sedia.trim())m.push('nama penyedia');if(m.length){if(R.jenis==='harian'&&(m.includes('cuaca')||m.includes('keadaan tapak'))){langkah=1;tunjukLangkah();scrollTo(0,0)}note('Belum lengkap: '+m.join(', ')+'.');return false}if(!R.tsedia)R.tsedia=today()}
  saving=true;stat();const n=dirty;
  try{await beku();const x=await rpc('simpan_laporan',{p_id:R.id,p_jenis:R.jenis,p_projek:R.projekId,p_tarikh:R.tarikh,p_data:isian(),p_versi:R.versi,p_hantar:st==='hantar'});
    R.versi=x.versi;R.status=x.status;if(st==='hantar'){R.ulasanLama=x.ulasan;R.ulasan='';R.fail.K=[]}if(dirty===n)dirty=0;keep();await buangFail();
    note(st==='hantar'?'Laporan dihantar kepada penyelia untuk semakan.':'Laporan disimpan.');muat();return true
  }catch(e){sebabGagal=String(e?.message||'ralat');note(terang(e)+(/fetch|network/i.test(e?.message)?' Draf masih ada pada peranti ini.':''));return false}
  finally{saving=false;stat()}
}
async function simpanButiran(){saving=true;stat();try{const x=JSON.parse(JSON.stringify(R));for(const k of['id','jenis','versi','projekId','projek','kontrak','kontraktor','kunci','fail'])delete x[k];const p=await rpc('simpan_butiran',{p_projek:R.projekId,p_butiran:x,p_versi:R.versi});R.versi=p.versi;P=P.map(y=>y.id===p.id?p:y);dirty=0;keep();note('Butiran projek disimpan.');return true}catch(e){note(terang(e));return false}finally{saving=false;stat()}}
async function buangFail(){const b=buang;buang=[];if(b.length)await sb.storage.from('lampiran').remove(b).catch(()=>{})}
async function semak(st,nota){
  if(saving||busy)return;const u=nota||R.ulasan;if(st==='pulang'&&!u.trim()){note(RM.PERLU_ULASAN);$('#ulasan')?.focus();return}
  saving=true;stat();
  try{if(!nota)await buangFail();await rpc('semak_laporan',{p_id:R.id,p_versi:R.versi,p_keputusan:st,p_ulasan:u,p_fail:nota?[]:R.fail.K||[]});
    dirty=0;buang=[];if(R.jenis==='harian')mth=R.tarikh.slice(0,7);V='senarai';R=null;render();scrollTo(0,0);note(st==='sah'?'Laporan disahkan dan dikunci.':'Laporan dipulangkan kepada kontraktor.');muat()
  }catch(e){note(terang(e))}finally{saving=false;stat()}
}
async function keluar(){if(busy){note('Tunggu muat naik selesai.');return false}if(!dirty||!R)return true;if(role()!=='kontraktor'&&R.jenis!=='butiran'){if(await ask('Ulasan anda belum dihantar.',[['Buang ulasan','bad'],['Batal']])!==0)return false;dirty=0;await buangFail();return true}const a=await ask('Laporan ini ada perubahan yang belum disimpan.',[['Simpan','p'],['Buang perubahan','bad'],['Batal']]);if(a===0)return simpan();if(a===1){dirty=0;buang=[];keep();return true}return false}
const buka=r=>{R=norm(r);V='borang';langkah=1;dirty=0;buang=[];note('');render();scrollTo(0,0)};
async function bukaId(id){try{const x=await ok(sb.from('laporan').select('*').eq('id',id).maybeSingle());if(!x)return note('Laporan ini tidak lagi wujud.');buka(ubahR(x))}catch(e){note(terang(e))}}
const kecil=f=>new Promise(r=>{if(!/^image/.test(f.type))return r(f);const u=URL.createObjectURL(f),i=new Image();i.onerror=()=>r(f);i.onload=()=>{const s=Math.min(1,1800/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*s);c.height=Math.round(i.height*s);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>r(b&&(b.size<f.size||s<1)?b:f),'image/jpeg',.82)};i.src=u});
async function naik(k,files,kap=[]){
  if(k!=='K'&&!R.versi&&!await simpan())return;const me=R;busy+=files.length;stat();
  for(const[fi,f]of files.entries()){try{const ext=(f.name.split('.').pop()||'').toLowerCase(),t=JENIS[ext];if(!t)throw{jenis:1};const b=await kecil(new File([f],f.name,{type:t}));if(b.size>20971520)throw{besar:1};
      const path=me.id+'/'+k+'/'+crypto.randomUUID()+'.'+(b.type==='image/jpeg'?'jpg':ext);await ok(sb.storage.from('lampiran').upload(path,b,{contentType:b.type||t}));(me.fail[k]=me.fail[k]||[]).push({id:path,nama:f.name,type:b.type||t,kap:kap[fi]||''});if(R===me){dirty++;keep()}}
    catch(e){note(f.name+': '+(e.jenis?'jenis fail tidak disokong. Guna gambar, PDF, Word atau Excel.':e.besar?'fail melebihi 20 MB.':'gagal dimuat naik. Cuba lagi.'))}
    busy--;if(R===me&&$('#att-'+k))$('#att-'+k).innerHTML=lamp(k);stat()}
  if(R===me){muatFail();if(k!=='K'&&!busy&&dirty)simpan()}}

/* ---------- PDF ---------- */
const skrip=(u,g)=>new Promise((r,j)=>{if(window[g])return r();const s=document.createElement('script');s.src=u;s.onload=r;s.onerror=j;document.head.append(s)});
const imej=id=>new Promise(r=>{const i=new Image();i.onload=()=>{try{const c=document.createElement('canvas'),s=Math.min(1,1300/Math.max(i.width,i.height));c.width=i.width*s;c.height=i.height*s;c.getContext('2d').drawImage(i,0,0,c.width,c.height);r({d:c.toDataURL('image/jpeg',.8),w:c.width,h:c.height})}catch{r(null)}};i.onerror=()=>r(null);i.crossOrigin='anonymous';if(URLS[id])i.src=URLS[id];else r(null)});
const turun=({filename,data})=>{const a=document.createElement('a'),u=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:'text/csv;charset=utf-8'}));a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
async function pdf(){if(R.jenis==='milestone')return pdfMs();
  note('Menyediakan PDF…');
  try{await muatFail();await skrip('vendor/jspdf.umd.min.js','jspdf');
  const d=new jspdf.jsPDF({unit:'mm',format:'a4'}),T=s=>String(s??'').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/[^\n\x20-\xff]/g,'?');
  const f=(b,s=8.5)=>{d.setFont('helvetica',b?'bold':'normal');d.setFontSize(s)},page=n=>{while(d.getNumberOfPages()<n)d.addPage();d.setPage(n)};
  d.setLineWidth(.2);f(1,12);d.text('LAPORAN HARIAN TAPAK BINA',12,14);{const g=await logoData();if(g)d.addImage(g.d,'PNG',190,2.5,8,8*g.h/g.w,'logo','FAST')}d.setLineWidth(.6);d.line(12,16,198,16);d.setLineWidth(.2);
  let y=21;f(0);for(const[a,b]of[['Projek',R.projek],['No. kontrak',R.kontrak],['Kontraktor',R.kontraktor]]){const q=d.splitTextToSize(T(b),155);d.text(a,12,y);d.text(': ',34,y);d.text(q,36,y);y+=Math.max(1,q.length)*4}
  y+=2;const wd=pd(R.tarikh).getDay();[1,2,3,4,5,6,0].forEach((h,i)=>{const x=12+i*19;d.rect(x,y-3.4,4,4);if(h===wd)d.text('/',x+1.5,y-.3);d.text(HARI[h],x+5,y)});d.text('Tarikh: '+pd(R.tarikh).toLocaleDateString('en-GB'),198,y,{align:'right'});
  y+=8;const G={C:255,H:165,G:215,M:110};f(1);d.text('A.  CUACA',12,y);f(0);Object.keys(CU).forEach((k,i)=>{const x=48+i*37;d.setFillColor(G[k]);d.rect(x,y-3.6,6,4.6,'FD');d.text(k,x+2,y-.2);d.text(CU[k],x+8,y)});
  const cy=y+26,rr=17;[[6,58,'Siang'],[18,152,'Malam']].forEach(([s,cx,n])=>{for(let i=0;i<12;i++){const h=(s+i)%24,a0=(h%12)*30,P=a=>[cx+rr*Math.sin(a*Math.PI/180),cy-rr*Math.cos(a*Math.PI/180)],c=R.w[h];const q=[0,10,20,30].map(a=>P(a0+a));d.setFillColor(G[c]??255);d.lines([[q[0][0]-cx,q[0][1]-cy],...[1,2,3].map(j=>[q[j][0]-q[j-1][0],q[j][1]-q[j-1][1]])],cx,cy,[1,1],'FD',true);f(0,7);if(c in G){d.setTextColor(c==='M'?255:0);d.text(c,cx+11*Math.sin((a0+15)*Math.PI/180),cy-11*Math.cos((a0+15)*Math.PI/180)+1,{align:'center'});d.setTextColor(0)}
    d.text(((h+11)%12+1)+(h<12?' AM':' PM'),cx+22*Math.sin(a0*Math.PI/180),cy-20.5*Math.cos(a0*Math.PI/180)+1,{align:'center'})}f(0,8);d.text(n,cx-33,cy-16)});
  y=cy+27;const Lc={x:12,w:90,y,p:1},Rc={x:108,w:90,y,p:1},need=(c,h)=>{if(c.y+h>265){c.p++;c.y=16}page(c.p)};
  const tab=(k,ti,hd,ws,rows)=>{need(Lc,16);f(1);d.rect(Lc.x,Lc.y,Lc.w,5);d.text(k+'.  '+ti,Lc.x+2,Lc.y+3.6);Lc.y+=5;const put=(r,b)=>{f(b,8);const c=r.map((v,i)=>d.splitTextToSize(T(v),ws[i]-2)),h=Math.max(...c.map(a=>a.length))*3.6+1.6;need(Lc,h);f(b,8);let x=Lc.x;c.forEach((a,i)=>{d.rect(x,Lc.y,ws[i],h);d.text(a,x+1,Lc.y+3.6);x+=ws[i]});Lc.y+=h};put(hd,1);rows.forEach(r=>put(r,0));Lc.y+=5};
  const isi=a=>a.filter(r=>Object.values(r).some(v=>String(v).trim())),pad=(a,n,w)=>{while(a.length<n)a.push(Array(w).fill(''));return a};
  tab('C','TENAGA KERJA',['BIL','TRED / SUBKONTRAK','M','C','I','L','J'],[9,43,7.5,7.5,7.5,7.5,8],[...pad(isi(R.tenaga).map((t,i)=>[i+1,t.n,t.m,t.c,t.i,t.l,orang(t)]),4,7),['','JUMLAH TENAGA KERJA','','','','',jum(R)]]);
  Lc.y-=2;need(Lc,5);f(0,7);d.text('M=Melayu; C=Cina; I=India; L=Lain-lain keturunan; J=Jumlah',12,Lc.y);Lc.y+=3;
  tab('D','LOJI & PERALATAN',['BIL','JENIS LOJI / PERALATAN','KUALITI'],[9,49,32],pad(isi(R.loji).map((t,i)=>[i+1,t.n,t.k]),3,3));
  tab('E','BAHAN-BAHAN YANG DITERIMA',['BIL','JENIS BAHAN','KUANTITI / NO. D.O.'],[9,49,32],pad(isi(R.bahan).map((t,i)=>[i+1,t.n,t.k]),5,3));
  page(1);f(1);d.text('B.  KEADAAN TAPAK BINA',Rc.x,Rc.y+3.6);f(0);['Kering','Basah'].forEach((k,i)=>{const x=Rc.x+47+i*22;d.rect(x,Rc.y,4.5,4.5);if(R.keadaan===k)d.text('/',x+1.7,Rc.y+3.4);d.text(k,x+6,Rc.y+3.6)});Rc.y+=11;
  for(const[k,p,l]of TX){need(Rc,14);f(1);const h=d.splitTextToSize(k+'.  '+T(l).toUpperCase(),Rc.w);d.text(h,Rc.x,Rc.y);Rc.y+=h.length*4+1;f(0);const ls=R[p].trim()?d.splitTextToSize(T(R[p]),Rc.w-2):[];while(ls.length<2)ls.push('');for(const s of ls){need(Rc,5);f(0);d.text(s,Rc.x+1,Rc.y);d.setLineDashPattern([.4,.6],0);d.line(Rc.x,Rc.y+1.2,Rc.x+Rc.w,Rc.y+1.2);d.setLineDashPattern([],0);Rc.y+=5}Rc.y+=4}
  let e=Lc.p>Rc.p||(Lc.p===Rc.p&&Lc.y>Rc.y)?Lc:Rc,yy=e.y+4,pp=e.p;if(yy>270){pp++;yy=20}page(pp);f(0);const fs=Object.entries(R.fail).sort().flatMap(([k,a])=>a.map(z=>({...z,k})));
  d.rect(12,yy-3.5,5,4.5);if(fs.length)d.text('/',14,yy);d.text('Lampiran disertakan ('+fs.length+')      D.O. = Delivery Order',19,yy);yy+=9;
  d.text('Disediakan oleh : '+T(R.sedia),12,yy);d.text('Disahkan oleh : '+T(R.sah),108,yy);d.line(38,yy+1,95,yy+1);d.line(131,yy+1,198,yy+1);yy+=6;d.text('Tarikh : '+(R.tsedia?pd(R.tsedia).toLocaleDateString('en-GB'):''),12,yy);d.text('Tarikh : '+(R.tsah?pd(R.tsah).toLocaleDateString('en-GB'):''),108,yy);
  let gagal=0;if(fs.length){d.addPage();d.setPage(d.getNumberOfPages());f(1,12);d.text('LAMPIRAN',12,14);let ay=20,col=0;const g=fs.filter(z=>/^image/.test(z.type)),o=fs.filter(z=>!/^image/.test(z.type));
    f(0);for(const z of o){const q=d.splitTextToSize(T(z.k+'. '+SEC[z.k]+': '+z.nama+(z.kap?' - '+z.kap:'')+' (dokumen dalam aplikasi)'),186);if(ay+q.length*4>285){d.addPage();ay=16}d.text(q,12,ay);ay+=q.length*4+1}ay+=3;
    for(const z of g){const m=await imej(z.id);if(ay+78>288){d.addPage();ay=14;col=0}const x=12+col*95;if(m){const s=Math.min(91/m.w,62/m.h);d.addImage(m.d,'JPEG',x,ay,m.w*s,m.h*s)}else{gagal++;d.rect(x,ay,91,62);f(0);d.text('Gambar tidak dapat dimuatkan',x+3,ay+8)}f(0,8);d.text(d.splitTextToSize(T(z.k+'. '+SEC[z.k]+(z.kap?': '+z.kap:'')),90).slice(0,3),x,ay+66);if(col++){col=0;ay+=78}}}
  turun({filename:'Laporan Harian '+R.tarikh+' '+T(R.projek).replace(/[^\w \-]/g,'').trim().slice(0,50)+'.pdf',data:d.output('blob')});note(gagal?gagal+' gambar tidak dapat dimasukkan ke dalam PDF.':'PDF dimuat turun.');
  }catch(e){note(e?.code==='declined'?'':'PDF tidak dapat disediakan. Cuba lagi.')}
}
async function csv(){const q=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'},k=['Tarikh','Hari','Projek','No. kontrak','Status','Jam hujan/gerimis','Keadaan tapak','Jumlah pekerja','Kerja dilaksanakan','Kerja tergendala','Lampiran'];
  const s='\ufeff'+[k,...mine().reverse().map(r=>[r.tarikh,HARI[pd(r.tarikh).getDay()],r.projek,r.kontrak,ST[r.status],hujan(r),r.keadaan,jum(r),r.kerja,r.gendala,nfail(r)])].map(r=>r.map(q).join(',')).join('\r\n');
  try{turun({filename:'Laporan Harian '+mth+'.csv',data:s})}catch(e){if(e?.code!=='declined')note('CSV tidak dapat dimuat turun.')}}

/* ---------- Tindakan ---------- */
const cuaca=h=>{const w=[...R.w];w[h]=w[h]===brush?'-':brush;R.w=w.join('');const p=$(`[data-h="${h}"]`);p.setAttribute('class','c'+(R.w[h]in CU?R.w[h]:'0'));p.setAttribute('aria-label',lab(h));$('#jh').textContent='Hujan / gerimis: '+hujan(R)+' jam';touch()};
const ulang=()=>{const y=scrollY;render();scrollTo(0,y)};
const ganti=async m=>{mth=m;render();await muat()};
const act={slaid(){slaid()},
  prev(){const d=pd(mth+'-01');d.setMonth(d.getMonth()-1);ganti(iso(d).slice(0,7))},next(){const d=pd(mth+'-01');d.setMonth(d.getMonth()+1);ganti(iso(d).slice(0,7))},
  new(){mula()},csv,pdf,async back(){if(await keluar()){if(R?.jenis==='harian'&&R.tarikh)mth=R.tarikh.slice(0,7);V='senarai';R=null;note('');render();scrollTo(0,0);muat()}},
  isi(){R.w=[...R.w].map((c,h)=>h>=8&&h<17?brush:c).join('');touch();ulang()},padam(){R.w='-'.repeat(24);touch();ulang()},
  async salin(){try{let q=sb.from('laporan').select('*').eq('jenis','harian').neq('id',R.id).lte('tarikh',R.tarikh||today()).order('tarikh',{ascending:false}).limit(1);if(R.projekId)q=q.eq('projek_id',R.projekId);const r=(await ok(q))[0];if(!r)return note('Tiada laporan terdahulu untuk disalin.');const x=norm(ubahR(r));if(!R.projekId)isiP(R,x.projekId);R.tenaga=x.tenaga;R.loji=x.loji;touch();ulang();note('Disalin daripada laporan '+fmt(r.tarikh)+'. Semak bilangan hari ini.')}catch(e){note(terang(e))}},
  maju(){keLangkah(langkah+1,true)},undur(){keLangkah(langkah-1)},
  simpan(){simpan().then(o=>o&&ulang())},hantar(){simpan('hantar').then(o=>o&&ulang())},sahkan(){semak('sah')},pulang(){semak('pulang')},
  async tarik(){try{const x=await rpc('tarik_laporan',{p_id:R.id});buka(ubahR(x));note('Laporan ditarik balik dan boleh diubah.')}catch(e){note(terang(e))}},
  async buka(){const d=ask('Buka semula laporan yang telah disahkan? Kontraktor boleh mengubahnya dan perlu menghantar semula.',[['Buka semula','p'],['Batal']]);$('#dlgt').insertAdjacentHTML('beforeend','<textarea id="sebab" aria-label="Sebab" placeholder="Sebab dibuka semula" style="margin-top:12px"></textarea>');const o=await d,n=$('#sebab').value.trim();if(o!==0)return;if(!n)return note('Sebab perlu diisi untuk membuka semula laporan.');semak('pulang',n)},
  async padamlap(){if(await ask('Padam laporan '+fmt(R.tarikh)+' berserta semua lampirannya? Tindakan ini tidak boleh dibatalkan.',[['Padam','bad'],['Batal']])!==0)return;try{const p=Object.entries(R.fail).filter(e=>e[0]!=='K').flatMap(e=>e[1].map(f=>f.id));if(p.length)await ok(sb.storage.from('lampiran').remove(p));await rpc('padam_laporan',{p_id:R.id});dirty=0;keep();V='senarai';R=null;render();note('Laporan dipadam.');muat()}catch(e){note(terang(e))}},
  sambung(){try{const s=JSON.parse(localStorage.getItem('lh-draf-'+AKU.id));buka(s.R);buang=s.buang||[];touch()}catch{note('')}},abai(){try{localStorage.removeItem('lh-draf-'+AKU.id)}catch{}note('')},
  kedaftar(){skrin='daftar';ralat='';login()},kemasuk(){skrin='masuk';ralat='';login()},
  async semaksemula(){await kenal();render();if(role())muat();else note('Masih menunggu kelulusan.')},
  async akaun(){if(await keluar()){R=null;V='akaun';note('');render()}},
  async logkeluar(){if(!await keluar())return;AKU=null;await sb.auth.signOut({scope:'local'});kosong();render()},
  async akses(){V='akses';note('');render();try{await muatPengguna();if(V==='akses')render()}catch(e){note(terang(e))}},
  async projek(){const x={nama:$('#pn').value.trim(),kontrak:$('#pk').value.trim(),kontraktor:$('#pc').value.trim()},id=$('#pid').value;if(!x.nama)return note('Isi nama projek.');try{await ok(id?sb.from('projek').update(x).eq('id',id):sb.from('projek').insert(x));await segar();note('Projek disimpan.')}catch(e){note(terang(e))}}
};
const segar=async()=>{await Promise.all([muat(),muatPengguna()]);if(V==='akses')render()};
const kosong=()=>{AKU=null;R=null;L=[];P=[];US=[];URLS={};V='senarai';tab='harian';prj='';dirty=0;buang=[];loaded=false;ralat='';skrin='masuk';paparan='penyelia';muatKe++;note('')};
const isiP=(r,id)=>{const p=P.find(p=>p.id===id);r.projekId=id;r.projek=p?.nama||'';r.kontrak=p?.kontrak||'';r.kontraktor=p?.kontraktor||''};
const DR='<button data-a="sambung">Sambung draf</button><button data-a="abai">Buang draf</button>',adaDraf=()=>{try{return!!localStorage.getItem('lh-draf-'+AKU.id)}catch{return false}};
function mula(t){if(adaDraf()&&!dirty)return note('Ada draf belum disimpan pada peranti ini. Sambung atau buang dahulu.',DR);const r=baru(t),p=P.find(p=>p.id===prj)||(P.length===1?P[0]:null);if(!P.length)return note(pem()?'Tambah projek dahulu di Akses & projek.':'Tiada projek diperuntukkan kepada anda lagi.');if(p)isiP(r,p.id);r.sedia=AKU.nama;buka(r)}
async function kenal(){const{data:{session:s}}=await sb.auth.getSession();if(!s){AKU=null;return}const p=await ok(sb.from('profil').select('*').eq('id',s.user.id).maybeSingle());AKU=p;if(!p)await sb.auth.signOut({scope:'local'})}
async function selepasMasuk(){V='senarai';render();if(AKU?.aktif&&!AKU.tukar_kata){if(pem())muatPengguna().then(()=>V==='senarai'&&!R&&!app.contains(document.activeElement)&&render()).catch(()=>{});await muat();if(role()==='kontraktor'&&adaDraf())note('Ada draf laporan yang belum disimpan pada peranti ini.',DR)}}
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,b=f.querySelector('button.p'),er=t=>{const r=$('#ral');if(r)r.textContent=t;b.disabled=false};b.disabled=true;$('#ral').textContent='';
  try{
    if(f.id==='fmasuk'){const{error}=await sb.auth.signInWithPassword({email:$('#em').value.trim(),password:$('#kl').value});if(error)return er(error.status===429?'Terlalu banyak cubaan. Tunggu beberapa minit.':/fetch/i.test(error.message)?'Tiada sambungan internet.':/confirm/i.test(error.message)?'E-mel ini belum disahkan. Hubungi pentadbir.':'E-mel atau kata laluan salah.');
      await kenal();if(AKU?.aktif&&!pem()&&AKU.peranan!==pintu){const p=AKU.peranan;AKU=null;await sb.auth.signOut({scope:'local'});return er('Akaun ini bukan akaun '+(pintu==='kontraktor'?'kontraktor':'penyelia')+'. Pilih '+(p==='kontraktor'?'Kontraktor':'Penyelia')+' di atas.')}if(pem())paparan=pintu;return await selepasMasuk()}
    if(f.id==='fdaftar'){const k=$('#kl').value;const{data,error}=await sb.auth.signUp({email:$('#em').value.trim(),password:k,options:{data:{nama:$('#dn').value.trim(),syarikat:$('#ds').value.trim(),projek:$('#dj').value.trim(),peranan:pintu}}});if(error)return er(/registered|exists/i.test(error.message)?'E-mel ini sudah didaftarkan. Sila log masuk.':/password/i.test(error.message)?'Kata laluan terlalu lemah. Guna sekurang-kurangnya 10 aksara.':error.status===429?'Terlalu banyak cubaan. Tunggu beberapa minit.':'Pendaftaran tidak berjaya. Cuba lagi.');
      if(!data.session){skrin='masuk';ralat='Pendaftaran diterima. Sahkan e-mel anda dahulu, kemudian log masuk.';return login()}await kenal();return render()}
    if(f.id==='fkata'){const k=$('#k1').value;if(k!==$('#k2').value)return er('Kedua-dua kata laluan tidak sama.');const{error}=await sb.auth.updateUser({password:k});if(error)return er(/different/i.test(error.message)?'Guna kata laluan yang berbeza daripada yang lama.':'Kata laluan tidak dapat ditukar. Log keluar, log masuk semula dan cuba lagi.');await rpc('kata_laluan_ditukar');AKU.tukar_kata=false;await selepasMasuk();note('Kata laluan ditukar.')}
  }catch(x){er(terang(x))}});
document.addEventListener('click',async e=>{const b=e.target.closest('button,path');if(!b||b.closest('dialog'))return;const s=b.dataset;
  if(s.pintu){pintu=s.pintu;ralat='';const v={};app.querySelectorAll('input').forEach(i=>v[i.id]=i.value);login();for(const k in v)if($('#'+k))$('#'+k).value=v[k];return}if(s.lihat){const i=$('#'+s.lihat),o=i.type==='password';i.type=o?'text':'password';b.textContent=o?'Sembunyi':'Lihat';return}if(s.a)return act[s.a]?.();
  if(s.day){const x=mine().filter(r=>r.tarikh===s.day);if(x.length===1)return bukaId(x[0].id);if(!x.length)return role()==='kontraktor'?mula(s.day):note('Tiada laporan bagi '+fmt(s.day)+'.');const i=await ask('Laporan '+fmt(s.day),[...x.map(r=>[r.projek]),['Batal']]);if(x[i])bukaId(x[i].id);return}
  if(s.tab){tab=s.tab;note('');if(tab!=='harian'&&!prj&&P.length)prj=P[0].id;render();muat();return}if(s.ms)return mulaMs(s.ms);if(s.bln)return mulaBulan(s.bln);
  if(s.langkah)return keLangkah(+s.langkah);
  if(s.open){if(V==='borang'&&!await keluar())return;return bukaId(s.open)}
  try{
    const u=US.find(u=>u.id===(s.lulus||s.tolak||s.tamat||s.sementara)),nil=u&&{p_user:u.id,p_nama:$('#n-'+u.id)?.value.trim()||u.nama,p_syarikat:$('#s-'+u.id)?.value.trim()||u.syarikat,p_peranan:$('#r-'+u.id)?.value,p_projek:[...document.querySelectorAll('[data-pj]')].filter(c=>c.dataset.pj===u.id&&c.checked).map(c=>c.value)};
    if(s.lulus){if(!nil.p_projek.length)return note('Pilih sekurang-kurangnya satu projek untuk '+u.nama+'.');await rpc('tetap_pengguna',{...nil,p_aktif:true});await segar();return note('Akses '+nil.p_nama+' disimpan.')}
    if(s.tolak){if(await ask('Tolak pendaftaran '+u.nama+'? Akaun ini akan dipadam.',[['Tolak','bad'],['Batal']])===0){await rpc('tolak_pengguna',{p_user:u.id});await segar()}return}
    if(s.tamat){if(await ask('Tamatkan akses '+u.nama+'? Laporan terdahulu dikekalkan.',[['Tamatkan','bad'],['Batal']])===0){await rpc('tetap_pengguna',{...nil,p_aktif:false});await segar()}return}
    if(s.sementara){if(await ask('Jana kata laluan sementara untuk '+u.nama+'? Kata laluan lama tidak lagi boleh digunakan.',[['Jana','p'],['Batal']])!==0)return;const a='abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789',k=[...crypto.getRandomValues(new Uint32Array(14))].map(n=>a[n%a.length]).join('');await rpc('kata_laluan_sementara',{p_user:u.id,p_kata:k});await ask('Kata laluan sementara untuk '+u.nama+':\n\n'+k+'\n\nSalin sekarang kerana ia tidak akan dipaparkan lagi. Hantar terus kepada pengguna. Dia akan diminta menukarnya selepas log masuk.',[['Selesai','p']]);return}
    if(s.pe){const p=P.find(p=>p.id===s.pe);$('#pid').value=p.id;$('#pn').value=p.nama;$('#pk').value=p.kontrak;$('#pc').value=p.kontraktor;$('#pb').textContent='Simpan perubahan projek';return $('#pn').focus()}
    if(s.px){if(await ask('Padam projek ini?',[['Padam','bad'],['Batal']])===0){await ok(sb.from('projek').delete().eq('id',s.px));await segar()}return}
  }catch(e){return note(terang(e))}
  if(!R||!edit()&&!(tinjau()&&s.rm?.[0]==='K'))return;
  if(s.h)return cuaca(+s.h);
  if(s.b){brush=s.b;document.querySelectorAll('[data-b]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.b===brush))}
  if(s.k){R.keadaan=R.keadaan===s.k?'':s.k;document.querySelectorAll('[data-k]').forEach(x=>{const o=x.dataset.k===R.keadaan;x.className=o?'p':'';x.setAttribute('aria-pressed',o)});touch()}
  if(s.add){const k=s.add;R[k].push(SKEMA[k]?barisBaru(k):k==='tenaga'?{n:'',m:'',c:'',i:'',l:''}:{n:'',k:''});$('#tb-'+k).innerHTML=SKEMA[k]?jadualUmum(k):jadual(k);$(`#${k}-${R[k].length-1}-${SKEMA[k]?SKEMA[k][0][0]:'n'}`).focus();touch();kira()}
  if(s.del){const[k,i]=s.del.split('.');R[k].splice(+i,1);if(!R[k].length&&!SKEMA[k])R[k]=baru()[k];$('#tb-'+k).innerHTML=SKEMA[k]?jadualUmum(k):jadual(k);touch();kira()}
  if(s.tampal)tampalData(s.tampal);
  if(s.rm){const[k,i]=s.rm.split('.'),f=R.fail[k][i];if(await ask('Buang lampiran '+f.nama+'?',[['Buang','bad'],['Batal']])!==0)return;R.fail[k].splice(+i,1);buang.push(f.id);$('#att-'+k).innerHTML=lamp(k);touch()}
});
document.addEventListener('keydown',e=>{if(e.target.dataset?.h&&(e.key==='Enter'||e.key===' ')&&edit()){e.preventDefault();cuaca(+e.target.dataset.h)}});
document.addEventListener('input',e=>{const w=e.target.dataset?.w;if(w&&R){const i=w.lastIndexOf('.'),k=w.slice(0,i);(R.wbs[k]=R.wbs[k]||{})[w.slice(i+1)]=e.target.value;touch();kira();return}const p=e.target.dataset?.p;if(!p||!R)return;const a=p.split('.'),l=a.pop();a.reduce((o,k)=>o[k],R)[l]=e.target.value;
  if(a[0]==='tenaga'){$('#j'+a[1]).textContent=orang(R.tenaga[a[1]])||'';$('#jj').textContent=jum(R)}if(p==='projekId'){isiP(R,R.projekId);$('#kontrak').value=R.kontrak;$('#kontraktor').value=R.kontraktor}if(p==='tarikh'&&$('#hari'))$('#hari').textContent='('+HARI[pd(R.tarikh).getDay()]+')';touch();if(R.jenis!=='harian')kira()});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset?.ck&&R){const[k,i,f]=t.dataset.ck.split('.');R[k][i][f]=t.checked?1:'';touch()}if(t.id==='prj'){prj=t.value;render();muat()}if(t.id==='as'){paparan=t.value;render();muat()}if(t.dataset?.up&&t.files.length){naik(t.dataset.up,[...t.files]);t.value=''}});


