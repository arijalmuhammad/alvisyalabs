/* Ringkasan CCare Plus di halaman muka (kotak bento). Membaca salinan terakhir CCare Plus di perangkat ini
 * (localStorage jasaipb.cache.kini) — tidak meminta data ke server. Tanpa salinan: ajakan membuka CCare Plus. */
(function () {
  'use strict';
  const rp = (v) => 'Rp ' + Math.round(v || 0).toLocaleString('id-ID');
  const n0 = (v) => Math.round(v || 0).toLocaleString('id-ID');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const gerakDikurangi = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const IK = {
    jadwal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
    pasien: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c.8-3.5 3.2-5 6-5s5.2 1.5 6 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c1.6.6 2.6 2.2 3 5"/></svg>',
  };
  function baca() { try { const c = JSON.parse(localStorage.getItem('jasaipb.cache.kini') || 'null'); return c && c.d && c.d.ringkas ? c : null; } catch (e) { return null; } }
  function isi(el) {
    const c = baca();
    if (!c) {
      el.innerHTML = `<a class="lebar" href="ccareplus/#dash"><span class="atas"><span class="lbl">CCare Plus</span><span class="chip">Belum tersambung</span></span>
        <span class="sedang">Jasa, jadwal, dan antrean Anda tampil di sini.</span><span class="kecil">Ketuk untuk menyambungkan CCare Plus</span></a>`;
      return;
    }
    const d = c.d, s = d.ringkas, l = d.lalu || {}, b = d.berikut;
    const pct = l.bersih ? Math.round(s.bersih / l.bersih * 100) : null;
    const awal = d.periode && d.periode.awal ? new Date(d.periode.awal + 'T00:00:00') : null;
    const judul = awal ? BULAN[awal.getMonth()] + ' ' + awal.getFullYear() : 'Periode ini';
    let shift = '<span class="sedang">Belum ada</span>';
    if (b && b.t) {
      const t = new Date(b.t + 'T00:00:00'), jam = b.mulai ? new Date(b.mulai).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) : '';
      shift = `<span class="sedang">${esc(jam)}</span><span class="kecil">${HARI[t.getDay()]}, ${t.getDate()} ${BULAN[t.getMonth()]}</span>`;
    }
    const diperbarui = new Date(c.waktu).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    el.innerHTML = `<a class="lebar" href="ccareplus/#dash" aria-label="Pendapatan bersih ${esc(rp(s.bersih))}, buka CCare Plus">
        <span class="atas"><span class="lbl">CCare Plus · ${esc(judul)}</span><span class="chip">diperbarui ${esc(diperbarui)}</span></span>
        <span class="lbl">Pendapatan bersih</span><span class="besar" data-nilai="${Math.round(s.bersih || 0)}">${esc(rp(gerakDikurangi ? s.bersih : 0))}</span>
        ${pct == null ? '' : `<span class="bilah" role="img" aria-label="${pct}% dari bulan lalu"><i style="width:${Math.min(100, pct)}%"></i></span><span class="kecil">${pct}% dari bulan lalu</span>`}
      </a>
      <a class="limau" href="ccareplus/#jadwal">${IK.jadwal}<span class="lbl">Shift berikutnya</span>${shift}</a>
      <a class="putih" href="ccareplus/#pasien">${IK.pasien}<span class="lbl">Pasien</span><span class="sedang">${esc(n0(s.total))}</span><span class="kecil">${s.hari || 0} hari jaga</span></a>`;
    const angka = el.querySelector('[data-nilai]');
    if (angka && !gerakDikurangi) {   // angka berhitung naik sekali saat tampil
      const target = +angka.dataset.nilai, mulai = performance.now(), lama = 900;
      const langkah = (now) => { const p = Math.min(1, (now - mulai) / lama), e = 1 - Math.pow(1 - p, 3); angka.textContent = rp(target * e); if (p < 1) requestAnimationFrame(langkah); };
      requestAnimationFrame(langkah);
    }
  }
  // halaman muka dibangun React; kotak #sjcBento bisa dipasang ulang → isi setiap kali muncul kosong
  const cek = () => { const el = document.getElementById('sjcBento'); if (el && !el.childElementCount) isi(el); };
  new MutationObserver(cek).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('storage', (e) => { if (e.key === 'jasaipb.cache.kini') { const el = document.getElementById('sjcBento'); if (el) isi(el); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { const el = document.getElementById('sjcBento'); if (el) isi(el); } });
  cek();
})();
