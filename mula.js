'use strict';
/* ---------- Mula ---------- */
render();
if(sb){
  kenal().then(selepasMasuk).catch(e=>{note(terang(e));render()});
  sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&AKU)setTimeout(()=>{keep();kosong();ralat='Sesi anda telah tamat. Log masuk semula.';render()},0)});
  const semakBaharu=()=>{if(document.visibilityState==='visible'&&role()&&V==='senarai'&&!$('#dlg').open&&document.activeElement?.id!=='prj')muat()};
  document.addEventListener('visibilitychange',semakBaharu);setInterval(semakBaharu,60000);
  addEventListener('beforeunload',e=>{if(dirty||busy)e.preventDefault()});
}
