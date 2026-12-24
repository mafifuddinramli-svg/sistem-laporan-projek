'use strict';
/* Laporan milestone, laporan bulanan dan butiran projek */
const JN={harian:'Harian',milestone:'Milestone',bulanan:'Bulanan'},SM={belum:'Belum mula',jalan:'Dalam pelaksanaan',siap:'Tercapai'},SI={BM:'BM - Belum mula',DT:'DT - Dalam tindakan',S:'S - Selesai'};
const nil=v=>{const n=parseFloat(String(v??'').replace(/[^\d.\-]/g,''));return isFinite(n)?n:0},ada=v=>String(v??'').trim()!=='';
const rm=n=>(n<0?'-':'')+'RM'+Math.abs(+n||0).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2}),pc=n=>Number((+n||0).toFixed(2))+'%';
const bl=b=>{const[y,m]=String(b).split('-').map(Number);return BLN[(m||1)-1].slice(0,3)+'-'+String(y).slice(2)},blp=b=>{const[y,m]=String(b).split('-').map(Number);return BLN[(m||1)-1]+' '+y};
const beza=(a,b)=>a&&b?Math.round((pd(a)-pd(b))/864e5):null,tk=s=>s?pd(s).toLocaleDateString('en-GB'):'';
const hujungBulan=b=>{const[y,m]=b.split('-').map(Number);return b+'-'+p2(new Date(y,m,0).getDate())};

/* ---------- Skema baris ---------- */
const SKEMA={
  organisasi:[['jawatan','Jawatan'],['nama','Nama'],['telefon','Telefon']],
  jadualKerja:[['wbs','No. WBS'],['skop','Skop kerja','lebar'],['wajaran','Wajaran (%)','no'],['mula','Mula jadual','date'],['siap','Siap jadual','date'],['ms','Milestone','semak']],
  unjuran:[['b','Bulan','month'],['f','Fizikal bulan ini (%)','no'],['k','Kewangan bulan ini (RM)','no']],
  ncp:[['skop','Skop kerja','lebar'],['tarikh','Tarikh NCP','date'],['tempoh','Tempoh siap'],['laksana','Tarikh laksana','date'],['siap','Tarikh siap','date'],['status','Status'],['catatan','Catatan','lebar']],
  isu:[['isu','Isu / masalah','lebar'],['tindakan','Tindakan penyelesaian','lebar'],['sasaran','Tarikh sasaran','date'],['oleh','Tindakan oleh'],['status','Status',SI]],
  bayar:[['tarikh','Tarikh penilaian','date'],['kerja','Nilai kerja semasa (RM)','no'],['pendahuluan','Bayaran balik pendahuluan (RM)','no'],['wjp','WJP (RM)','no'],['lad','LAD terkumpul (RM)','no'],['syor','Bayaran disyorkan (RM)','no'],['perakuan','Jumlah diperakukan (RM)','no'],['baucer','Tarikh & no. baucer']]
};
const barisBaru=k=>({...Object.fromEntries(SKEMA[k].map(c=>[c[0],c[2]==='semak'?'':''])),...(k==='jadualKerja'?{id:uid()}:{})});
const selInput=(k,i,[f,l,t])=>{const id=`${k}-${i}-${f}`,p=`data-p="${k}.${i}.${f}"`,v=R[k][i][f];
  if(t==='semak')return`<label class="ck"><input type="checkbox" id="${id}" data-ck="${k}.${i}.${f}" ${v?'checked':''}>${l}</label>`;
  if(t&&typeof t==='object')return`<label>${l}<select id="${id}" ${p}><option value="">Pilih</option>${Object.keys(t).map(o=>`<option value="${o}" ${o===v?'selected':''}>${t[o]}</option>`).join('')}</select></label>`;
  return`<label class="${t==='lebar'?'lb':''}">${l}<input id="${id}" ${p} ${t==='date'?'type="date"':t==='month'?'type="month" placeholder="2026-12"':t==='no'?'inputmode="decimal"':''} value="${esc(v)}"></label>`};
const jadualUmum=k=>`${R[k].map((r,i)=>`<div class="brs">${SKEMA[k].map(c=>selInput(k,i,c)).join('')}<button type="button" class="hid" data-del="${k}.${i}" aria-label="Buang baris ${i+1}">Buang</button></div>`).join('')||'<p style="margin-top:8px">Belum ada rekod.</p>'}<button type="button" class="hid" data-add="${k}" style="margin-top:10px">Tambah baris</button>`;
const tb=k=>`<div id="tb-${k}">${jadualUmum(k)}</div>`;
const md=(f,l,x='',c='')=>`<label class="${c}">${l}<input id="${f}" data-p="${f}" value="${esc(R[f])}" ${x}></label>`,ta=(f,l)=>`<label style="margin-top:12px">${l}<textarea id="${f}" data-p="${f}" style="margin-top:4px;font-weight:400">${esc(R[f])}</textarea></label>`;
const seksyen=(t,b,n='')=>`<section><h2>${t}</h2>${n?`<p class="nt">${n}</p>`:''}${b}</section>`;

/* ---------- Asas data ---------- */
const BB={lokasi:'',nilaiAsal:'',nilaiSemasa:'',milik:'',siapAsal:'',siapSemasa:'',tempoh:'',dlp:'',alamat:'',pp:'',wpp:'',jkkp:'',skop:''};
const ASAS={
  harian:()=>baru(),
  milestone:()=>({id:uid(),jenis:'milestone',versi:0,status:'draf',projekId:'',projek:'',kontrak:'',kontraktor:'',tarikh:today(),ms:'',keadaanMs:'jalan',siapPc:'',mulaSebenar:'',siapSebenar:'',jangka:'',kerja:'',isu:'',tindakan:'',ujian:'',fail:{},ulasan:'',sedia:'',tsedia:'',snap:null}),
  bulanan:()=>({id:uid(),jenis:'bulanan',versi:0,status:'draf',projekId:'',projek:'',kontrak:'',kontraktor:'',tarikh:today(),mno:'',mtarikh:'',mmasa:'',mlokasi:'',fz:'',kwI:'',kwC:'',varHari:'',wbs:{},ncp:[],isu:[],bayar:[],siri:{},snap:null,fail:{},ulasan:'',sedia:'',tsedia:''}),
  butiran:()=>({jenis:'butiran',id:'',versi:0,projekId:'',projek:'',kunci:false,...BB,organisasi:[],jadualKerja:[],unjuran:[],fail:{}})
};
const pj=id=>P.find(p=>p.id===id),bt=()=>R.snap&&!edit()?R.snap:{...BB,organisasi:[],jadualKerja:[],unjuran:[],...(pj(R.projekId)?.butiran||{})};
function unjur(u,b){const s=[...u].filter(x=>x.b).sort((a,c)=>a.b<c.b?-1:1);let f=0,k=0;const o=s.map(x=>({b:x.b,f:nil(x.f),k:nil(x.k),cf:f+=nil(x.f),ck:k+=nil(x.k)}));if(!b)return o;const t=o.filter(x=>x.b<=b).pop();return t||{cf:0,ck:0}}
const lewat=(j,w,akhir)=>!j.siap?null:w?.ss?beza(w.ss,j.siap):akhir>j.siap?beza(akhir,j.siap):0;

/* ---------- Halaman ---------- */
const TAB=[['harian','Harian'],['milestone','Milestone'],['bulanan','Bulanan'],['butiran','Butiran projek']];
const tabs=()=>`<nav class="tb">${TAB.map(([k,l])=>`<button data-tab="${k}" aria-current="${tab===k?'page':'false'}">${l}</button>`).join('')}</nav>`;
const pilihProjek=()=>`<label>Projek<select id="prj">${tab==='harian'?'<option value="">Semua projek</option>':''}${P.map(p=>`<option value="${esc(p.id)}" ${p.id===prj?'selected':''}>${esc(p.nama)}</option>`).join('')}</select></label>`;
const tajukL=r=>r.jenis==='bulanan'?blp(r.tarikh):pd(r.tarikh).getDate()+' '+BLN[pd(r.tarikh).getMonth()].slice(0,3)+' '+pd(r.tarikh).getFullYear();
const perlu=()=>{const pen=role()==='penyelia',d=L.filter(r=>r.status===(pen?'hantar':'pulang')).sort((a,b)=>(pen?a.kemas<b.kemas:a.tarikh<b.tarikh)?-1:1);return d.length?`<div class="due"><h2>${pen?'Menunggu semakan anda':'Perlu dibetulkan'} (${d.length})</h2>${d.map(r=>`<button class="li" data-open="${esc(r.id)}"><b>${tajukL(r)}</b><span>${esc(r.projek)}</span><em class="${r.status==='pulang'?'pulang':''}">${pen?(hariTunggu(r)?'<b>Menunggu '+hariTunggu(r)+' hari</b>':'Dihantar hari ini'):ST[r.status]}</em><small>Laporan ${JN[r.jenis].toLowerCase()}${r.jenis==='milestone'?': '+esc(namaMs(r)):''}</small></button>`).join('')}</div>`:''};
const namaMs=r=>(r.snap||pj(r.projekId)?.butiran)?.jadualKerja?.find(j=>j.id===r.ms)?.skop||'milestone';
const tiada=()=>loaded&&!P.length?`<p style="margin-bottom:16px">${pem()?'Tambah projek pertama di halaman Akses & projek.':'Tiada projek diperuntukkan kepada anda lagi. Hubungi Yayasan Ikhlas.'}</p>`:'';
function halaman(){
  navUtama();if(tab==='harian')return senarai();
  if(!prj&&P.length){prj=P[0].id;muat()}
  const b=pj(prj)?.butiran||{},atas=tabs()+perlu()+tiada()+`<div class="tools" style="grid-template-columns:1fr">${pilihProjek()}</div>`;
  if(!P.length){app.innerHTML=atas;return}
  if(tab==='milestone'){const ms=(b.jadualKerja||[]).filter(j=>j.ms),rs=L.filter(r=>r.jenis==='milestone'&&r.projekId===prj).sort((a,c)=>a.tarikh<c.tarikh?1:-1);
    app.innerHTML=atas+(ms.map(j=>{const x=rs.filter(r=>r.ms===j.id),a=x[0],lw=a?.siapSebenar?beza(a.siapSebenar,j.siap):today()>j.siap?beza(today(),j.siap):0,pct=Math.min(100,nil(a?.siapPc));
      return`<div class="ms"><div><h2>${esc(j.skop)}</h2><small>${esc(j.wbs)} Jadual siap ${fmt(j.siap)||'belum ditetapkan'}</small></div><b class="${lw>0?'lw':''}">${a?.siapSebenar?'Tercapai '+tk(a.siapSebenar):a?SM[a.keadaanMs]:'Belum dilaporkan'}${lw>0?', lewat '+lw+' hari':''}</b><div class="pg" role="img" aria-label="${pct}% siap"><i style="width:${pct}%"></i></div>
      <div class="full">${x.map(r=>`<button class="li" data-open="${esc(r.id)}"><b>${tk(r.tarikh)}</b><span>${pc(nil(r.siapPc))} siap</span><em class="${r.status==='pulang'?'pulang':''}">${ST[r.status]}</em></button>`).join('')}${role()==='kontraktor'?`<button data-ms="${esc(j.id)}">Lapor milestone ini</button>`:''}</div></div>`}).join('')||'<p>Belum ada milestone. Buka Butiran projek dan tandakan kotak Milestone pada item jadual kerja.</p>')}
  else if(tab==='bulanan'){const rs=L.filter(r=>r.jenis==='bulanan'&&r.projekId===prj),u=unjur(b.unjuran||[]),bs=[...new Set([...u.map(x=>x.b),...rs.map(r=>r.tarikh.slice(0,7)),today().slice(0,7)])].sort().reverse();
    app.innerHTML=atas+`<div>${bs.map(m=>{const r=rs.find(r=>r.tarikh.startsWith(m)),j=u.filter(x=>x.b<=m).pop();return`<button class="li" ${r?`data-open="${esc(r.id)}"`:`data-bln="${m}"`}><b>${blp(m)}</b><span>${r?'Fizikal: jadual '+pc(j?.cf)+', sebenar '+pc(nil(r.fz)):'Fizikal: jadual '+pc(j?.cf)}</span><em class="${r?.status==='pulang'?'pulang':''}">${r?ST[r.status]:role()==='kontraktor'&&m<=today().slice(0,7)?'Isi laporan':'Belum dilaporkan'}</em></button>`}).join('')}</div>`}
  else{const j=unjur(b.unjuran||[]),l=j.at(-1);app.innerHTML=atas+`<div class="box" style="max-width:none"><h2>${esc(pj(prj).nama)}</h2><p>${pj(prj).kunci?'Butiran telah dikunci oleh Yayasan Ikhlas.':'Butiran belum dikunci. Semak dan kunci selepas program kerja diluluskan.'}</p>
    <div class="sum" style="margin:0"><span><b>${(b.jadualKerja||[]).length}</b>item jadual kerja</span><span><b>${(b.jadualKerja||[]).filter(x=>x.ms).length}</b>milestone</span><span><b>${j.length}</b>bulan unjuran</span><span><b>${pc(l?.cf)}</b>jumlah unjuran fizikal</span></div>
    <div class="row"><button class="p" data-a="bukaButiran">${role()==='kontraktor'&&pj(prj).kunci?'Lihat butiran':'Buka butiran'}</button>${role()==='penyelia'?`<button data-a="kunci">${pj(prj).kunci?'Buka kunci':'Kunci butiran'}</button>`:''}</div></div>`}
}

/* ---------- Borang ---------- */
function isiButiran(){
  return`<div class="top" style="margin-bottom:22px">${md('lokasi','Lokasi projek','','x2')}${md('nilaiAsal','Nilai kontrak (RM)','inputmode="decimal"')}${md('nilaiSemasa','Nilai kontrak semasa (RM)','inputmode="decimal"')}${md('milik','Tarikh milik tapak','type="date"')}${md('siapAsal','Tarikh siap asal','type="date"')}${md('siapSemasa','Tarikh siap semasa (EOT)','type="date"')}${md('tempoh','Tempoh kontrak')}${md('dlp','Tempoh liabiliti kecacatan')}${md('jkkp','No. pendaftaran JKKP')}${md('alamat','Alamat kontraktor','','x2')}${md('pp','Pegawai Penguasa','','x2')}${md('wpp','Wakil Pegawai Penguasa','','x2')}</div>
  ${seksyen('Skop kerja',`<textarea id="skop" data-p="skop" aria-label="Skop kerja" style="margin-top:10px">${esc(R.skop)}</textarea>`,'Satu skop bagi setiap baris.')}
  ${seksyen('Carta organisasi',tb('organisasi'),'Baris pertama menjadi ketua carta.')}
  ${seksyen('Jadual kerja dan milestone',tb('jadualKerja')+tampal('jadualKerja','No. WBS, Skop kerja, Wajaran, Mula jadual, Siap jadual'),'Tandakan Milestone pada item yang perlu dilaporkan secara milestone.')}
  ${seksyen('Unjuran bulanan',`<p class="nt"><b id="k-unj"></b></p>`+tb('unjuran')+'<button type="button" class="hid" data-a="janaBulan" style="margin:10px 8px 0 0">Jana senarai bulan</button>'+tampal('unjuran','Bulan (2026-12 atau Dis-26), Fizikal %, Kewangan RM'),'Nilai setiap bulan, bukan terkumpul.')}`}
const tampal=(k,l)=>`<details class="hid" style="margin-top:12px"><summary>Tampal daripada Excel</summary><p class="nt">Susunan lajur: ${l}. Baris sedia ada akan diganti.</p><textarea id="tp-${k}" aria-label="Tampal data"></textarea><button type="button" data-tampal="${k}" style="margin-top:8px">Masukkan</button></details>`;
const kepala=t=>`<div class="top" style="margin-bottom:20px"><label class="x2">Projek<input value="${esc(R.projek)}" readonly></label><label>No. kontrak<input value="${esc(R.kontrak)}" readonly></label><label>Kontraktor<input value="${esc(R.kontraktor)}" readonly></label>${t}</div>`;
const siapOleh=()=>`<section><h2>Disediakan oleh (kontraktor)</h2><div class="two">${md('sedia','Nama')}${md('tsedia','Tarikh','type="date"')}</div></section>`;
function isiMilestone(){const j=bt().jadualKerja.find(j=>j.id===R.ms)||{};
  return kepala(`<label class="x2">Milestone<input value="${esc([j.wbs,j.skop].filter(Boolean).join(' '))}" readonly></label><label>Siap jadual<input value="${tk(j.siap)}" readonly></label>${md('tarikh','Tarikh laporan','type="date"')}`)+
  seksyen('Pencapaian',`<div class="top" style="margin-top:10px"><label>Status<select id="keadaanMs" data-p="keadaanMs">${Object.keys(SM).map(k=>`<option value="${k}" ${k===R.keadaanMs?'selected':''}>${SM[k]}</option>`).join('')}</select></label>${md('siapPc','Siap (%)','inputmode="decimal"')}${md('mulaSebenar','Mula sebenar','type="date"')}${md('siapSebenar','Siap sebenar','type="date"')}${md('jangka','Jangkaan siap (jika belum)','type="date"')}<p class="x2" style="align-self:end"><b id="k-ms"></b></p></div>`)+
  seksyen('Butiran kerja',ta('kerja','Kerja yang telah disiapkan')+ta('isu','Isu atau sebab kelewatan')+ta('tindakan','Tindakan pemulihan')+ta('ujian','Ujian, pemeriksaan dan pengesahan'))+
  seksyen('Gambar milestone',att('A'))+seksyen('Dokumen sokongan',att('B'))+siapOleh()}
function isiBulanan(){const b=bt(),sm=R.tarikh.slice(0,7);
  return kepala(md('tarikh','Kemajuan sehingga','type="date"')+md('mno','Mesyuarat tapak no.')+md('mtarikh','Tarikh mesyuarat','type="date"')+md('mmasa','Masa','type="time"')+md('mlokasi','Lokasi mesyuarat','','x2')+`<div class="x2 row" style="align-self:end"><button type="button" class="hid" data-a="salinBulan">Salin daripada bulan lepas</button></div>`)+
  `<div class="due" style="padding-bottom:14px"><h2>Daripada laporan harian ${blp(sm)}</h2><p id="hr" class="pre">Mengira…</p></div>`+
  seksyen('Lokasi tapak projek',att('A'),'Pelan atau peta lokasi. Maklumat projek, skop dan carta organisasi diambil daripada Butiran projek.')+
  seksyen('Ringkasan kemajuan fizikal dan kewangan',`<div class="top" style="margin-top:10px">${md('fz','Fizikal sebenar terkumpul (%)','inputmode="decimal"')}${md('varHari','Varian fizikal (hari)','inputmode="numeric"')}${md('kwI','Kewangan sebenar interim (RM)','inputmode="decimal"')}${md('kwC','Kewangan sebenar CPM (RM)','inputmode="decimal"')}</div><table class="rk"><tbody id="k-rk"></tbody></table>`,'Nilai terkumpul sehingga bulan ini. Jadual diambil daripada unjuran.')+
  seksyen('Kemajuan mengikut skop kerja',b.jadualKerja.map(j=>`<div class="brs"><p class="lb"><b>${esc(j.wbs)} ${esc(j.skop)}</b><br><small>Jadual ${tk(j.mula)} hingga ${tk(j.siap)} <span class="lw" id="v-${esc(j.id)}"></span></small></p>${[['p','Kemajuan (%)','inputmode="decimal"'],['ms','Mula sebenar','type="date"'],['ss','Siap sebenar','type="date"']].map(([f,l,x])=>`<label>${l}<input id="w-${esc(j.id)}-${f}" data-w="${esc(j.id)}.${f}" value="${esc(R.wbs[j.id]?.[f])}" ${x}></label>`).join('')}</div>`).join('')||'<p style="margin-top:8px">Isi jadual kerja di Butiran projek dahulu.</p>','Hari lewat dikira daripada tarikh siap jadual. Nilai negatif bermaksud lebih awal.')+
  seksyen('Senarai NCP',tb('ncp'))+seksyen('Isu di tapak bina',tb('isu'))+seksyen('Tuntutan dan status pembayaran interim',tb('bayar'),'Jumlah terkumpul dan peratus dikira sendiri.')+
  seksyen('Gambar kemajuan kerja',att('B')+(edit()?'<button type="button" class="hid" data-a="pilihGambar">Pilih daripada laporan harian</button>':''),'Keterangan gambar akan dipaparkan pada slide.')+seksyen('Dokumen sokongan',att('C'))+siapOleh()}
function kira(){
  if(R?.jenis==='butiran'){const u=unjur(R.unjuran),l=u.at(-1),n=nil(R.nilaiSemasa)||nil(R.nilaiAsal),e=$('#k-unj');if(e)e.textContent=l?`Jumlah fizikal ${pc(l.cf)}${Math.abs(l.cf-100)>.5?' (perlu 100%)':''}. Jumlah kewangan ${rm(l.ck)}${n&&Math.abs(l.ck-n)>1?' (nilai kontrak '+rm(n)+')':''}.`:''}
  if(R?.jenis==='milestone'){const j=bt().jadualKerja.find(j=>j.id===R.ms),d=j&&beza(R.siapSebenar||R.jangka,j.siap),e=$('#k-ms');if(e)e.textContent=d==null?'':d>0?`${R.siapSebenar?'Lewat':'Dijangka lewat'} ${d} hari berbanding jadual.`:d<0?`${-d} hari lebih awal daripada jadual.`:'Mengikut jadual.'}
  if(R?.jenis==='bulanan'){const b=bt(),u=unjur(b.unjuran,R.tarikh.slice(0,7)),e=$('#k-rk');if(e)e.innerHTML=ringkas(R,u).map(r=>`<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join('');for(const j of b.jadualKerja){const x=document.getElementById('v-'+j.id),v=lewat(j,R.wbs[j.id],R.tarikh);if(x){x.textContent=v?(v>0?'Lewat '+v+' hari':-v+' hari awal'):'';x.className=v>0?'lw':''}}}
}
const ringkas=(r,u)=>[['Fizikal jadual',pc(u.cf)],['Varian fizikal',ada(r.fz)?pc(nil(r.fz)-u.cf)+(ada(r.varHari)?` (${nil(r.varHari)} hari)`:''):'-'],['Kewangan jadual',rm(u.ck)],['Varian interim',ada(r.kwI)?rm(nil(r.kwI)-u.ck):'-'],['Varian CPM',ada(r.kwC)?rm(nil(r.kwC)-u.ck):'-']];
async function harianBulan(){const id=R.id,m=R.tarikh.slice(0,7);try{const a=(await ok(sb.from('laporan').select('*').eq('projek_id',R.projekId).eq('jenis','harian').gte('tarikh',m+'-01').lte('tarikh',hujungBulan(m)).neq('status','draf').order('tarikh'))).map(ubahR);if(R?.id===id&&$('#hr'))$('#hr').textContent=a.length?`${a.length} hari dilaporkan, ${a.reduce((s,r)=>s+hujan(r),0)} jam hujan atau gerimis, purata ${Math.round(a.reduce((s,r)=>s+jum(r),0)/a.length)} pekerja sehari.`:'Belum ada laporan harian yang dihantar bagi bulan ini.';return a}catch{return[]}}

/* ---------- Tindakan ---------- */
function mulaMs(id){const r=ASAS.milestone();isiP(r,prj);r.ms=id;r.sedia=AKU.nama;const l=L.filter(x=>x.jenis==='milestone'&&x.ms===id&&x.projekId===prj).sort((a,b)=>a.tarikh<b.tarikh?1:-1)[0];if(l)for(const k of['siapPc','mulaSebenar','jangka'])r[k]=l[k];buka(r)}
function mulaBulan(m){if(role()!=='kontraktor')return note('Tiada laporan bagi '+blp(m)+'.');if(m>today().slice(0,7))return note('Bulan ini belum bermula.');if(!(pj(prj)?.butiran?.unjuran||[]).length)note('');const r=ASAS.bulanan();isiP(r,prj);r.tarikh=m===today().slice(0,7)?today():hujungBulan(m);r.sedia=AKU.nama;buka(r);if(!(pj(prj)?.butiran?.unjuran||[]).length)note('Unjuran bulanan belum diisi di Butiran projek, jadi nilai jadual akan menunjukkan sifar.')}
/* Siri sebenar bulan-bulan lepas dan salinan butiran dibekukan bersama laporan, supaya slide lama tidak berubah. */
async function beku(){if(R.jenis==='harian')return;const p=await ok(sb.from('projek').select('*').eq('id',R.projekId).single());P=P.map(x=>x.id===p.id?p:x);R.snap={...BB,organisasi:[],jadualKerja:[],unjuran:[],...p.butiran};delete R.snap.fail;
  if(R.jenis==='bulanan'){const m=R.tarikh.slice(0,7),a=await ok(sb.from('laporan').select('tarikh,data').eq('projek_id',R.projekId).eq('jenis','bulanan').lt('tarikh',m+'-01').order('tarikh'));R.siri=Object.fromEntries(a.map(x=>[x.tarikh.slice(0,7),{f:nil(x.data.fz),k:ada(x.data.kwC)?nil(x.data.kwC):nil(x.data.kwI)}]))}}
const pecah=t=>{const s=String(t||'').trim();let m;if(m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))return m[1]+'-'+p2(m[2])+'-'+p2(m[3]);if(m=s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/))return(m[3].length===2?'20'+m[3]:m[3])+'-'+p2(m[2])+'-'+p2(m[1]);if(m=s.match(/^(\d{1,2})[ \-]([A-Za-z]{3})[a-z]*[ \-](\d{2,4})/)){const b=bulanNo(m[2]);if(b)return(m[3].length===2?'20'+m[3]:m[3])+'-'+p2(b)+'-'+p2(m[1])}return''};
const bulanNo=s=>({jan:1,feb:2,mac:3,mar:3,apr:4,mei:5,may:5,jun:6,jul:7,ogo:8,aug:8,sep:9,okt:10,oct:10,nov:11,dis:12,dec:12})[s.slice(0,3).toLowerCase()]||0;
const pecahBulan=t=>{const s=String(t||'').trim();let m;if(m=s.match(/^(\d{4})-(\d{1,2})/))return m[1]+'-'+p2(m[2]);if(m=s.match(/^([A-Za-z]{3,})[ \-]?(\d{2,4})$/)){const b=bulanNo(m[1]);if(b)return(m[2].length===2?'20'+m[2]:m[2])+'-'+p2(b)}if(m=s.match(/^(\d{1,2})\/(\d{4})$/))return m[2]+'-'+p2(m[1]);const d=pecah(s);return d.slice(0,7)};
function tampalData(k){const b=$('#tp-'+k).value.split(/\r?\n/).filter(x=>x.trim()).map(x=>x.split('\t').map(c=>c.trim()));let a=[];
  if(k==='jadualKerja')a=b.map(c=>({id:uid(),wbs:c[0]||'',skop:c[1]||'',wajaran:c[2]||'',mula:pecah(c[3]),siap:pecah(c[4]),ms:''})).filter(x=>x.skop&&(x.mula||x.siap));else a=b.map(c=>({b:pecahBulan(c[0]),f:c[1]||'',k:c[2]||''})).filter(x=>x.b);
  if(!a.length)return note('Data tidak dapat dibaca. Salin sel terus daripada Excel mengikut susunan lajur yang dinyatakan.');
  if(k==='jadualKerja'){const l=Object.fromEntries(R.jadualKerja.map(j=>[j.wbs+'|'+j.skop,j]));a.forEach(x=>{const o=l[x.wbs+'|'+x.skop];if(o){x.id=o.id;x.ms=o.ms}})}
  R[k]=a;$('#tb-'+k).innerHTML=jadualUmum(k);touch();kira();note(a.length+' baris dimasukkan'+(b.length>a.length?', '+(b.length-a.length)+' baris dilangkau':'')+'.')}
async function salinFail(f,k){const{data,error}=await sb.storage.from('lampiran').download(f.id);if(error)throw error;return new File([data],f.nama,{type:f.type})}
Object.assign(act,{
  bukaButiran(){const p=pj(prj),r={...ASAS.butiran(),...p.butiran,jenis:'butiran',id:p.id,versi:p.versi,projekId:p.id,projek:p.nama,kontrak:p.kontrak,kontraktor:p.kontraktor,kunci:p.kunci};buka(r)},
  async kunci(){const p=pj(prj);try{const x=await rpc('kunci_butiran',{p_projek:p.id,p_kunci:!p.kunci,p_versi:p.versi});P=P.map(y=>y.id===x.id?x:y);render();note(x.kunci?'Butiran projek dikunci.':'Butiran projek dibuka untuk pindaan.')}catch(e){note(terang(e))}},
  janaBulan(){const a=R.milik,b=R.siapSemasa||R.siapAsal;if(!a||!b||a>b)return note('Isi tarikh milik tapak dan tarikh siap dahulu.');const o=Object.fromEntries(R.unjuran.map(x=>[x.b,x])),n=[];for(let d=pd(a.slice(0,7)+'-01');iso(d)<=b&&n.length<120;d.setMonth(d.getMonth()+1)){const m=iso(d).slice(0,7);n.push(o[m]||{b:m,f:'',k:''})}R.unjuran=n;$('#tb-unjuran').innerHTML=jadualUmum('unjuran');touch();kira()},
  async salinBulan(){try{const a=(await ok(sb.from('laporan').select('*').eq('projek_id',R.projekId).eq('jenis','bulanan').lt('tarikh',R.tarikh.slice(0,7)+'-01').order('tarikh',{ascending:false}).limit(1)))[0];if(!a)return note('Tiada laporan bulan lepas untuk disalin.');const x=norm(ubahR(a));if((R.ncp.length||R.isu.length||R.bayar.length||Object.keys(R.wbs).length)&&await ask('Ganti data yang telah diisi dengan data bulan lepas?',[['Ganti','bad'],['Batal']])!==0)return;R.wbs=x.wbs;R.ncp=x.ncp;R.isu=x.isu.filter(i=>i.status!=='S');R.bayar=x.bayar;R.mlokasi=R.mlokasi||x.mlokasi;R.mno=R.mno||(nil(x.mno)?String(nil(x.mno)+1):'');touch();ulang();const g=(x.fail.A||[]);if(g.length&&!(R.fail.A||[]).length){const fs=[];for(const f of g)fs.push(await salinFail(f));await naik('A',fs)}note('Data bulan lepas disalin. Kemas kini kemajuan bulan ini.')}catch(e){note(terang(e))}},
  async pilihGambar(){note('Mencari gambar…');const a=await harianBulan(),g=a.flatMap(r=>Object.entries(r.fail).flatMap(([k,x])=>x.filter(f=>/^image/.test(f.type)).map(f=>({...f,t:r.tarikh}))));note('');if(!g.length)return note('Tiada gambar dalam laporan harian bulan ini.');
    const ps=g.map(f=>f.id).filter(p=>!URLS[p]);if(ps.length)try{for(const x of await ok(sb.storage.from('lampiran').createSignedUrls(ps,3600)))if(x.signedUrl)URLS[x.path]=x.signedUrl}catch{}
    const d=ask('Pilih gambar untuk laporan bulanan',[['Tambah gambar','p'],['Batal']]);$('#dlgt').insertAdjacentHTML('beforeend',`<div class="gp">${g.map((f,i)=>`<label><input type="checkbox" value="${i}"><img src="${esc(URLS[f.id]||'')}" alt="${esc(f.kap||f.nama)}"><small>${tk(f.t)} ${esc(f.kap)}</small></label>`).join('')}</div>`);
    if(await d!==0)return;const p=[...document.querySelectorAll('.gp input:checked')].map(i=>g[+i.value]);if(!p.length)return;note('Menyalin gambar…');try{const fs=[];for(const f of p)fs.push(await salinFail(f));await naik('B',fs,p.map(f=>(f.kap||'')+(f.kap?' ':'')+'('+tk(f.t)+')'));note(p.length+' gambar ditambah.')}catch(e){note(terang(e))}}
});
