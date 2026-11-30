/* Kunci aplikasi AlvisyaLabs — SATU PIN untuk semua perangkat (dicek server alvisyalabs-app), sidik jari opsional.
 * Perangkat baru wajib DISAMBUNGKAN dulu: tampil kode 6 angka + QR → disetujui dari perangkat yang sudah tersambung
 * (Pengaturan → Sambungkan perangkat lain), atau pemilik memakai kode pemulihan (berkas di Google Drive › Rahasia).
 * Sesudah tersambung, PIN pemilik diminta. 5x salah → perangkat dicabut + data CCare Plus di perangkat ini dihapus.
 * Tanpa sinyal: perangkat tersambung memakai salinan hash PIN dari pembukaan terakhir yang berhasil.
 * Sesi = sessionStorage. APK: terkunci lagi bila layar sempat mati; peramban: ditinggal > 1 menit. */
(function () {
  'use strict';
  const AKAR = new URL('./', document.currentScript.src).href;   // akar situs (tempat kunci.js)
  const API = 'https://alvisyalabs-app.muhammad-arijal-fba.workers.dev/api/pin/';
  const QR_JS = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  const LS = 'ccareplus.kunci', LS_DEV = 'alvisya.perangkat', PANJANG = 4, MAKS = 5, JEDA = 60e3;
  const S_BUKA = 'alvisya.buka', S_TINGGAL = 'alvisya.tinggal', S_PADA = 'alvisya.bukaPada';
  const ls = { get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { } } };
  const K = () => ls.get(LS) || {};
  const DEV = () => { const d = ls.get(LS_DEV); return d && /^[0-9a-f]{32}\.[0-9a-f]{64}$/.test(d.t || '') ? d : null; };
  const adaPin = () => !!DEV();
  const layarApk = () => { try { return typeof window.AlvisyaLabs?.layarMati === 'function' ? Number(window.AlvisyaLabs.layarMati()) : null; } catch (e) { return null; } };
  const terbuka = () => {
    if (ss.get(S_BUKA) !== '1' || !DEV()) return false;
    const mati = layarApk();
    if (mati != null) return !(mati > Number(ss.get(S_PADA) || 0));   // APK: aman selama HP tidak terkunci sejak PIN dibuka
    const t = Number(ss.get(S_TINGGAL) || 0); return !(t && Date.now() - t > JEDA);
  };
  const tandaiBuka = () => { ss.set(S_BUKA, '1'); ss.set(S_TINGGAL, null); ss.set(S_PADA, String(Date.now())); };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u))), dariB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function hashPin(pin, garam) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: dariB64(garam), iterations: 150000 }, k, 256));
  }
  const AL = () => window.AlvisyaLabs || {};
  const namaPerangkat = () => {
    const u = navigator.userAgent, apk = !!AL().versi;
    const jenis = /Android/i.test(u) ? (/Mobile/i.test(u) ? 'HP Android' : 'Tablet Android') : /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Windows/.test(u) ? 'PC Windows' : /Mac/.test(u) ? 'Mac' : 'Perangkat';
    return jenis + (apk ? ' · aplikasi' : ' · peramban');
  };

  /** permintaan ke server PIN. Gagal jaringan → throw; selain itu {s, j} */
  async function api(jalur, body, metode) {
    const d = DEV(), ac = new AbortController(), t = setTimeout(() => ac.abort(), 9000);
    try {
      const r = await fetch(API + jalur, { method: metode || (body ? 'POST' : 'GET'), signal: ac.signal, cache: 'no-store',
        headers: Object.assign({ 'content-type': 'application/json' }, d ? { 'x-perangkat': d.t } : {}), body: body ? JSON.stringify(body) : undefined });
      return { s: r.status, j: await r.json().catch(() => ({})) };
    } finally { clearTimeout(t); }
  }
  const pesanGalat = (r) => (r && r.j && r.j.error && r.j.error.message) || 'Server tidak menjawab. Coba lagi.';
  function muatQr() {
    if (window.qrcode) return Promise.resolve();
    return new Promise((ok, tolak) => { const s = document.createElement('script'); s.src = QR_JS; s.onload = ok; s.onerror = tolak; document.head.appendChild(s); });
  }

  /** halaman selalu versi terbaru: APK menyimpan halaman di memori, jadi saat aplikasi dibuka lagi cek ETag halaman ini;
   *  bila berubah di server → muat ulang. Tidak memuat ulang saat dialog terbuka atau sedang mengetik (isian tidak hilang). */
  (() => {
    let tanda = null, terakhir = 0;
    const cek = async () => {
      try {
        const r = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' });
        const t = r.ok && (r.headers.get('etag') || r.headers.get('last-modified')); if (!t) return;
        const sibuk = document.querySelector('dialog[open], #akunci') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
        if (tanda && t !== tanda && !sibuk) return location.reload();
        if (!tanda) tanda = t;
      } catch (e) { }
    };
    cek();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - terakhir > 10000) { terakhir = Date.now(); cek(); } });
  })();
  /** umpan sentuh di semua halaman: APK → getar + bunyi klik sistem (diam saat HP senyap/getar); peramban → getar saja */
  window.AlvisyaUmpan = (jenis) => { try { if (AL().umpan) return AL().umpan(jenis || 'ketuk'); if (navigator.vibrate) navigator.vibrate(jenis === 'kuat' ? 20 : 8); } catch (e) { } };
  document.addEventListener('click', (e) => {   // fase gelembung: klik yang dibatalkan penjaga geser (halaman muka) tidak sampai sini
    if (e.target && e.target.closest && e.target.closest('button:not(:disabled), a[href], [role=button], [role=tab], [role=switch], summary')) window.AlvisyaUmpan();
  });
  /** sidik jari: APK → BiometricPrompt Android; peramban → WebAuthn perangkat (Windows Hello, Touch ID, sidik jari Android) */
  const Bio = {
    apk: () => !!AL().sidikJari,
    async ada() {
      if (Bio.apk()) return !!(AL().adaSidikJari && AL().adaSidikJari());
      try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; }
    },
    async daftar() {
      if (Bio.apk()) return await Bio.periksa('apk') ? 'apk' : null;
      const c = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'AlvisyaLabs' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'alvisyalabs', displayName: 'AlvisyaLabs' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } }).catch(() => null);
      return c ? b64(c.rawId) : null;
    },
    periksa(id) {
      if (Bio.apk()) return new Promise((ok) => { window.__sidikJari = (h) => { window.__sidikJari = null; ok(!!h); }; AL().sidikJari(); });
      return navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: dariB64(id) }], userVerification: 'required', timeout: 60000 } }).then(() => true, () => false);
    },
  };
  /** data CCare Plus di perangkat ini (sambungan, salinan Sheet, antrean) + PIN + sambungan perangkat. Logbook dan Meja Utama tidak disentuh. */
  function hapusData() {
    try { indexedDB.deleteDatabase('ccareplus'); } catch (e) { }
    try { Object.keys(localStorage).filter((k) => /^jasaipb\./.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) { }
    ls.set(LS, null); ls.set(LS_DEV, null); ss.set(S_BUKA, null);
  }
  // salinan hash PIN untuk membuka tanpa sinyal (hanya di perangkat tersambung)
  async function simpanSalinan(pin) { const garam = b64(crypto.getRandomValues(new Uint8Array(16))); ls.set(LS, { garam, hash: await hashPin(pin, garam), pj: PANJANG, gagal: 0, bio: K().bio || null }); }

  const CSS = `.akunci{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;
    background:var(--ak-bg);color:var(--ak-teks);font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
    padding:max(24px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));overflow-y:auto;
    --ak-bg:#F4F2FB;--ak-teks:#16163A;--ak-teks2:#55557A;--ak-tombol:#fff;--ak-garis:#DCD8EE;--ak-aksen:#16163A;--ak-limau:#C6F24E;--ak-tipis:#E9E5F8;--ak-merah:#B42318}
  @media (prefers-color-scheme:dark){.akunci{--ak-bg:#0E0E24;--ak-teks:#EEEDF8;--ak-teks2:#A9A8C8;--ak-tombol:#1A1A38;--ak-garis:#2C2C52;--ak-aksen:#C6F24E;--ak-tipis:#24244A;--ak-merah:#F97066}}
  .akunci img{width:56px;height:56px}.akunci h1{font-size:21px;margin:4px 0 0;font-weight:800}.akunci .ak-ket{max-width:320px;min-height:20px;margin:0;color:var(--ak-teks2);font-size:15px;line-height:1.45}.akunci .ak-ket.salah{color:var(--ak-merah);font-weight:600}
  .ak-titik{display:flex;gap:16px;margin:8px 0 12px}.ak-titik i{width:15px;height:15px;border-radius:50%;border:2px solid var(--ak-aksen);transition:background-color .12s}.ak-titik i.isi{background:var(--ak-aksen)}
  .ak-papan{display:grid;grid-template-columns:repeat(3,74px);gap:14px}
  .ak-papan button{width:74px;height:74px;border-radius:50%;border:1px solid var(--ak-garis);background:var(--ak-tombol);color:var(--ak-teks);font:inherit;font-size:27px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .08s,background-color .12s;touch-action:manipulation}
  .ak-papan button:active{transform:scale(.92);background:var(--ak-tipis)}.ak-papan button.polos{border-color:transparent;background:none;font-size:14px;color:var(--ak-teks)}.ak-papan button:disabled{visibility:hidden}
  .ak-teks{border:0;background:none;color:var(--ak-teks);text-decoration:underline;font:inherit;font-weight:600;font-size:14px;min-height:44px;padding:0 12px;cursor:pointer}
  .ak-tombol{display:flex;flex-direction:column;gap:10px;width:100%;max-width:320px}
  .ak-tb{min-height:48px;border-radius:999px;border:1px solid var(--ak-garis);background:var(--ak-tombol);color:var(--ak-teks);font:inherit;font-weight:700;cursor:pointer}.ak-tb.utama{background:var(--ak-teks);color:var(--ak-bg);border-color:var(--ak-teks)}.ak-tb.bahaya{background:var(--ak-merah);border-color:var(--ak-merah);color:#fff}.ak-tb:disabled{opacity:.55}
  .ak-kode{font:800 40px/1 "Plus Jakarta Sans",system-ui,sans-serif;letter-spacing:6px;font-variant-numeric:tabular-nums;margin:2px 0}
  .ak-qr{background:#fff;border-radius:18px;padding:10px;line-height:0}.ak-qr svg,.ak-qr img{width:168px;height:168px}
  .ak-isian{width:100%;max-width:320px;min-height:52px;box-sizing:border-box;border-radius:14px;border:1px solid var(--ak-garis);background:var(--ak-tombol);color:var(--ak-teks);font:700 18px/1 ui-monospace,monospace;letter-spacing:2px;text-align:center;text-transform:uppercase;padding:0 12px}
  .ak-isian:focus{outline:2px solid var(--ak-aksen);outline-offset:2px}
  .ak-label{font-size:13px;font-weight:700;color:var(--ak-teks2)}
  .ak-daftar{width:100%;max-width:340px;display:flex;flex-direction:column;gap:8px;text-align:left}
  .ak-daftar div{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:var(--ak-tombol);border:1px solid var(--ak-garis)}
  .ak-daftar span{flex:1;font-size:14px}.ak-daftar small{display:block;color:var(--ak-teks2);font-size:12px}
  .ak-daftar button{min-height:44px;border-radius:999px;border:1px solid var(--ak-garis);background:none;color:var(--ak-merah);font:inherit;font-weight:700;padding:0 14px;cursor:pointer}
  .akunci.goyang .ak-titik{animation:akGoyang .32s}@keyframes akGoyang{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}
  @media (max-height:620px){.ak-papan{grid-template-columns:repeat(3,62px);gap:10px}.ak-papan button{width:62px;height:62px;font-size:23px}}
  @media (prefers-reduced-motion:reduce){.akunci *{transition:none!important;animation:none!important}}`;

  /** lapisan layar kunci; isi diganti per langkah. selesai(h): h=true = terbuka */
  function lapisan() {
    const lama = document.getElementById('akunci'); if (lama) return null;
    if (!document.getElementById('akunci-gaya')) { const st = document.createElement('style'); st.id = 'akunci-gaya'; st.textContent = CSS; document.head.appendChild(st); }
    const el = document.createElement('div'); el.id = 'akunci'; el.className = 'akunci'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'akJudul');
    document.body.appendChild(el); const luap = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
    let selesai, berhenti = [];
    el.janji = new Promise((r) => { selesai = r; });
    el.henti = (f) => berhenti.push(f);
    el.tutup = (h, tandai) => { berhenti.forEach((f) => { try { f(); } catch (e) { } }); el.remove(); document.documentElement.style.overflow = luap; if (h && tandai !== false) tandaiBuka(); selesai(h); };
    return el;
  }
  const LOGO = `<img src="${AKAR}ikon/alvisya-simbol.svg" alt="">`;
  const SIDIK = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 11v3a8 8 0 0 1-1.5 4.7M8 9.5a4 4 0 0 1 8 0V12a12 12 0 0 1-.8 4.3M5 15.5V11a7 7 0 0 1 12.2-4.7M19 10.5v1.5a16 16 0 0 1-.5 4M9 21a11 11 0 0 0 2-6.5"/></svg>';

  /** papan angka. opsi: {judul, sub, panjang, bio, lupa, kirim(isi) → string pesan salah | true selesai} */
  function papan(el, o) {
    let isi = '', sibuk = false;
    const pj = o.panjang || PANJANG;
    function gambar(ket, salah) {
      el.innerHTML = `${LOGO}<h1 id="akJudul">${esc(o.judul)}</h1><p class="ak-ket${salah ? ' salah' : ''}" role="status">${esc(ket || o.sub)}</p>
        <div class="ak-titik" role="img" aria-label="${isi.length} dari ${pj} angka">${Array.from({ length: pj }, (_, i) => `<i class="${i < isi.length ? 'isi' : ''}"></i>`).join('')}</div>
        <div class="ak-papan">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}
          ${o.bio ? `<button type="button" class="polos" data-k="bio" aria-label="Buka dengan sidik jari">${SIDIK}</button>` : '<button type="button" disabled aria-hidden="true"></button>'}
          <button type="button" data-n="0">0</button><button type="button" class="polos" data-k="hapus" aria-label="Hapus angka">Hapus</button></div>
        ${o.lupa ? '<button type="button" class="ak-teks" data-k="lupa">Lupa PIN?</button>' : ''}${o.batal ? '<button type="button" class="ak-teks" data-k="batal">Batal</button>' : ''}`;
      el.querySelectorAll('[data-n]').forEach((b) => b.onclick = () => tekan(b.dataset.n));
      el.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => ({ hapus: () => tekan('h'), bio: o.bio, lupa: o.lupa, batal: o.batal })[b.dataset.k]());
      if (salah) { el.classList.remove('goyang'); void el.offsetWidth; el.classList.add('goyang'); window.AlvisyaUmpan('kuat'); }
    }
    async function tekan(n) {
      if (sibuk || !el.querySelector('.ak-papan')) return;
      if (n === 'h') { isi = isi.slice(0, -1); return gambar(); }
      if (isi.length >= pj) return;
      isi += n; gambar();
      if (isi.length < pj) return;
      sibuk = true; const nilai = isi; isi = '';
      try { const h = await o.kirim(nilai); if (h !== true && el.isConnected && el.querySelector('.ak-papan')) gambar(h, true); }
      finally { sibuk = false; }
    }
    const ketik = (e) => { if (!el.querySelector('.ak-papan')) return; if (/^[0-9]$/.test(e.key)) { e.preventDefault(); tekan(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); tekan('h'); } };
    if (el._ketik) document.removeEventListener('keydown', el._ketik, true);   // satu papan aktif per lapisan
    el._ketik = ketik; document.addEventListener('keydown', ketik, true);
    if (!el._ketikHenti) { el._ketikHenti = true; el.henti(() => document.removeEventListener('keydown', el._ketik, true)); }
    gambar();
    return { gambar };
  }

  /** buat PIN baru (dua kali ketik) → resolve pin */
  function buatPin(el, judul, sub) {
    return new Promise((ok) => {
      let pertama = '';
      const p = papan(el, { judul, sub, kirim: async (isi) => {
        if (!pertama) { pertama = isi; p.gambar('Ketik sekali lagi untuk memastikan.'); return true; }
        if (isi !== pertama) { pertama = ''; return 'PIN tidak sama. Buat ulang.'; }
        ok(isi); return true;
      } });
    });
  }

  /** layar membuka: PIN dicek server; tanpa sinyal → salinan lokal */
  function langkahBuka(el, pinOk) {
    const k = K();
    const pakaiBio = async () => {
      const ok = await Bio.periksa(K().bio);
      if (ok) { window.AlvisyaUmpan(); el.tutup(true); } else p.gambar('Sidik jari tidak dikenali. Pakai PIN.', true);
    };
    const p = papan(el, { judul: 'AlvisyaLabs terkunci', sub: 'Masukkan PIN' + (k.bio ? ' atau pakai sidik jari' : ''), bio: k.bio ? pakaiBio : null,
      lupa: () => langkahPulih(el, true),
      kirim: async (pin) => {
        let r;
        try { r = await api('periksa', { pin }); } catch (e) { r = null; }
        if (!r) {   // tanpa sinyal
          const s = K();
          if (s.hash && s.garam && await hashPin(pin, s.garam) === s.hash) { s.gagal = 0; ls.set(LS, s); window.AlvisyaUmpan(); pinOk && pinOk(pin); el.tutup(true); return true; }
          if (!s.hash) return 'Tidak ada sinyal. Sambungkan internet untuk membuka pertama kali.';
          s.gagal = (s.gagal || 0) + 1; ls.set(LS, s);
          if (s.gagal >= MAKS) { hapusData(); langkahSambung(el); return true; }
          return 'PIN salah (tanpa sinyal). Sisa ' + (MAKS - s.gagal) + ' percobaan.';
        }
        if (r.s === 401) { hapusData(); langkahSambung(el, 'Perangkat ini sudah dicabut. Sambungkan ulang.'); return true; }
        if (r.s === 409) { langkahPulih(el, false); return true; }
        if (r.s !== 200) return pesanGalat(r);
        if (r.j.data.cocok) { await simpanSalinan(pin); window.AlvisyaUmpan(); pinOk && pinOk(pin); el.tutup(true); return true; }
        if (r.j.data.dicabut) { hapusData(); langkahSambung(el, 'PIN salah 5 kali. Perangkat ini dicabut dan data CCare Plus di sini dihapus.'); return true; }
        return 'PIN salah. Sisa ' + r.j.data.sisa + ' percobaan sebelum perangkat ini dicabut.';
      } });
    if (k.bio) setTimeout(pakaiBio, 300);
  }

  /** perangkat belum tersambung: kode 6 angka + QR, menunggu persetujuan */
  function langkahSambung(el, catatan) {
    let henti = false, tunda = 0;
    el.henti(() => { henti = true; clearTimeout(tunda); });
    const tampil = (isi) => { if (!henti) el.innerHTML = isi; };
    async function minta() {
      tampil(`${LOGO}<h1 id="akJudul">Sambungkan perangkat ini</h1><p class="ak-ket" role="status">Meminta kode…</p>`);
      let r; try { r = await api('minta', { nama: namaPerangkat() }); } catch (e) { r = null; }
      if (henti) return;
      if (!r || r.s !== 201) {
        tampil(`${LOGO}<h1 id="akJudul">Sambungkan perangkat ini</h1><p class="ak-ket salah" role="status">${esc(r ? pesanGalat(r) : 'Tidak ada sinyal. Perangkat baru perlu internet untuk disambungkan.')}</p>
          <div class="ak-tombol"><button type="button" class="ak-tb utama" id="akUlang">Coba lagi</button><button type="button" class="ak-tb" id="akPulih">Saya pemilik — pakai kode pemulihan</button></div>`);
        el.querySelector('#akUlang').onclick = minta; el.querySelector('#akPulih').onclick = () => { henti = true; langkahPulih(el, false); };
        return;
      }
      const m = r.j.data, akhir = Date.now() + m.menit * 60e3, kode = m.kode.slice(0, 3) + ' ' + m.kode.slice(3);
      tampil(`${LOGO}<h1 id="akJudul">Sambungkan perangkat ini</h1>
        ${catatan ? `<p class="ak-ket salah">${esc(catatan)}</p>` : ''}
        <p class="ak-ket">Di HP yang sudah tersambung: <b>Pengaturan › Sambungkan perangkat lain</b>, lalu ketik kode ini atau pindai QR.</p>
        <div class="ak-kode" aria-label="Kode sambung ${esc(m.kode.split('').join(' '))}">${kode}</div>
        <div class="ak-qr" id="akQr" aria-hidden="true"></div>
        <p class="ak-ket" id="akSisa" role="status">Menunggu persetujuan…</p>
        <button type="button" class="ak-teks" id="akPulih">Saya pemilik — pakai kode pemulihan</button>`);
      el.querySelector('#akPulih').onclick = () => { henti = true; langkahPulih(el, false); };
      muatQr().then(() => { const q = el.querySelector('#akQr'); if (!q) return; const qr = window.qrcode(0, 'M'); qr.addData(AKAR + '?sambung=' + m.kode); qr.make(); q.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }).catch(() => { const q = el.querySelector('#akQr'); if (q) q.remove(); });
      const tanya = async () => {
        if (henti) return;
        const sisa = Math.max(0, Math.round((akhir - Date.now()) / 1000)), s = el.querySelector('#akSisa');
        if (sisa <= 0) return minta();
        if (s) s.textContent = `Menunggu persetujuan… kode berlaku ${Math.floor(sisa / 60)}:${String(sisa % 60).padStart(2, '0')}`;
        let r2; try { r2 = await api(`status?id=${m.id}&rahasia=${m.rahasia}`); } catch (e) { r2 = null; }
        if (henti) return;
        if (r2 && r2.s === 200 && r2.j.data.status === 'disetujui') { ls.set(LS, null); ls.set(LS_DEV, { t: r2.j.data.perangkat }); henti = true; window.AlvisyaUmpan('kuat'); return langkahBuka(el); }
        if (r2 && r2.s === 200 && r2.j.data.status === 'kedaluwarsa') return minta();
        tunda = setTimeout(tanya, 3000);
      };
      tunda = setTimeout(tanya, 3000);
    }
    minta();
  }

  /** pemilik: kode pemulihan + PIN baru (perangkat pertama, atau Lupa PIN) */
  function langkahPulih(el, dariLupa) {
    el.innerHTML = `${LOGO}<h1 id="akJudul">${dariLupa ? 'Lupa PIN?' : 'Kode pemulihan pemilik'}</h1>
      <p class="ak-ket">Kode ada di berkas <b>kode-pemulihan-alvisyalabs.txt</b> di Google Drive › 5. Alvisya Labs › Rahasia. Sesudah itu buat PIN baru — berlaku di semua perangkat.</p>
      <label class="ak-label" for="akKodeP">Kode pemulihan</label>
      <input class="ak-isian" id="akKodeP" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX">
      <p class="ak-ket" id="akPesanP" role="status"></p>
      <div class="ak-tombol"><button type="button" class="ak-tb utama" id="akLanjutP">Lanjut</button><button type="button" class="ak-tb" id="akBatalP">Kembali</button></div>`;
    const inp = el.querySelector('#akKodeP'); setTimeout(() => inp.focus(), 50);
    el.querySelector('#akBatalP').onclick = () => (DEV() ? langkahBuka(el) : langkahSambung(el));
    el.querySelector('#akLanjutP').onclick = async () => {
      const kode = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (kode.length !== 20) { el.querySelector('#akPesanP').textContent = 'Kode pemulihan terdiri dari 20 huruf/angka.'; el.querySelector('#akPesanP').className = 'ak-ket salah'; return; }
      const pin = await buatPin(el, 'Buat PIN ' + PANJANG + ' angka', 'PIN ini dipakai di semua perangkat AlvisyaLabs Anda.');
      el.innerHTML = `${LOGO}<h1 id="akJudul">Menyimpan PIN…</h1>`;
      let r; try { r = await api('awal', { pemulihan: kode, pin, nama: namaPerangkat(), ganti: DEV() ? DEV().t.split('.')[0] : undefined }); } catch (e) { r = null; }
      if (r && r.s === 201) { ls.set(LS_DEV, { t: r.j.data.id + '.' + r.j.data.token }); await simpanSalinan(pin); return (await Bio.ada()) && !K().bio ? tawarBio(el) : el.tutup(true); }
      langkahPulih(el, dariLupa);
      const p = el.querySelector('#akPesanP'); p.className = 'ak-ket salah'; p.textContent = r ? pesanGalat(r) : 'Tidak ada sinyal. Coba lagi.';
    };
  }
  function tawarBio(el) {
    el.innerHTML = `${LOGO}<h1 id="akJudul">Pakai sidik jari?</h1><p class="ak-ket">Buka AlvisyaLabs dengan sidik jari atau kunci layar perangkat. PIN tetap bisa dipakai.</p>
      <div class="ak-tombol"><button type="button" class="ak-tb utama" id="akBioYa">Aktifkan sidik jari</button><button type="button" class="ak-tb" id="akBioNanti">Nanti saja</button></div>`;
    el.querySelector('#akBioNanti').onclick = () => el.tutup(true);
    el.querySelector('#akBioYa').onclick = async (e) => { e.currentTarget.disabled = true; const id = await Bio.daftar(); if (id) { const k = K(); k.bio = id; ls.set(LS, k); } el.tutup(true); };
  }

  /** buka AlvisyaLabs */
  async function bukaAplikasi() {
    if (terbuka()) return true;
    const el = lapisan(); if (!el) return document.getElementById('akunci').janji;
    DEV() ? langkahBuka(el) : langkahSambung(el);
    return el.janji;
  }

  /** dari perangkat tersambung (sesi terbuka): setujui kode perangkat baru + daftar perangkat */
  async function sambungkan(kodeAwal) {
    if (!terbuka()) return false;
    const el = lapisan(); if (!el) return false;
    const daftar = async () => {
      const box = el.querySelector('#akDaftar'); if (!box) return;
      let r; try { r = await api('perangkat'); } catch (e) { r = null; }
      if (!r || r.s !== 200) { box.innerHTML = `<p class="ak-ket">${esc(r ? pesanGalat(r) : 'Tidak ada sinyal.')}</p>`; return; }
      box.innerHTML = r.j.data.map((d) => `<div><span>${esc(d.nama)}${d.ini ? ' (perangkat ini)' : ''}<small>terakhir ${esc(new Date(d.terakhir_utc).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }))}</small></span>${d.ini ? '' : `<button type="button" data-cabut="${esc(d.id)}">Cabut</button>`}</div>`).join('');
      box.querySelectorAll('[data-cabut]').forEach((b) => b.onclick = async () => {
        if (b.dataset.yakin !== '1') { b.dataset.yakin = '1'; b.textContent = 'Yakin?'; return; }
        b.disabled = true; try { await api('cabut', { id: b.dataset.cabut }); } catch (e) { } daftar();
      });
    };
    const awal = () => {
      el.innerHTML = `${LOGO}<h1 id="akJudul">Sambungkan perangkat lain</h1>
        <p class="ak-ket">Buka alvisya.my.id di perangkat baru. Ketik kode 6 angka yang tampil di sana, atau pindai QR-nya.</p>
        <label class="ak-label" for="akKodeS">Kode dari perangkat baru</label>
        <input class="ak-isian" id="akKodeS" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="000 000" value="${esc(kodeAwal || '')}">
        <p class="ak-ket" id="akPesanS" role="status"></p>
        <div class="ak-tombol"><button type="button" class="ak-tb utama" id="akSetuju">Sambungkan</button>${AL().pindai ? '<button type="button" class="ak-tb" id="akPindai">Pindai QR</button>' : ''}<button type="button" class="ak-tb" id="akTutupS">Tutup</button></div>
        <p class="ak-label" style="margin:10px 0 0">Perangkat tersambung</p><div class="ak-daftar" id="akDaftar"><p class="ak-ket">Memuat…</p></div>`;
      const inp = el.querySelector('#akKodeS'); if (!kodeAwal) setTimeout(() => inp.focus(), 50);
      el.querySelector('#akTutupS').onclick = () => el.tutup(false, false);
      if (AL().pindai) el.querySelector('#akPindai').onclick = () => { el.tutup(false, false); AL().pindai(); };
      el.querySelector('#akSetuju').onclick = async (e) => {
        const kode = inp.value.replace(/\D/g, ''), pesan = el.querySelector('#akPesanS');
        if (kode.length !== 6) { pesan.className = 'ak-ket salah'; pesan.textContent = 'Kode harus 6 angka.'; return; }
        const tb = e.currentTarget; tb.disabled = true;
        let r; try { r = await api('setujui', { kode }); } catch (x) { r = null; }
        tb.disabled = false;
        if (r && r.s === 200) { pesan.className = 'ak-ket'; pesan.textContent = `${r.j.data.nama} tersambung. Di perangkat itu, masukkan PIN Anda.`; inp.value = ''; window.AlvisyaUmpan('kuat'); daftar(); return; }
        if (r && r.s === 401) { hapusData(); el.tutup(false, false); location.reload(); return; }
        pesan.className = 'ak-ket salah'; pesan.textContent = r ? pesanGalat(r) : 'Tidak ada sinyal.';
      };
      daftar();
    };
    awal();
    return el.janji;
  }

  const keHalaman = () => { const ke = new URLSearchParams(location.search).get('ke'); if (ke && /^[\w\-./#=:%~+]+$/.test(ke) && !ke.startsWith('//') && !/^[a-z]+:/i.test(ke)) location.replace(new URL(ke.replace(/^\/+/, ''), AKAR).href); };
  // catat kapan aplikasi ditinggal (peramban: kembali setelah > 1 menit = terkunci lagi; APK: lihat layarMati)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (ss.get(S_BUKA) === '1') ss.set(S_TINGGAL, String(Date.now())); return; }
    if (terbuka()) { ss.set(S_TINGGAL, null); return; }
    if (window.AlvisyaKunci.halamanMuka) bukaAplikasi(); else jaga();
  });
  function jaga() {   // halaman selain muka
    if (terbuka()) return true;
    const sini = location.href.slice(AKAR.length);
    location.replace(AKAR + '?ke=' + encodeURIComponent(sini));
    document.documentElement.style.visibility = 'hidden';   // jangan sempat menampilkan isi
    return false;
  }
  window.AlvisyaKunci = {
    halamanMuka: false, adaPin, terbuka, jaga, Bio, sambungkan,
    /** halaman muka memanggil ini sekali saat dibuka */
    async muka() {
      this.halamanMuka = true;
      const jalan = async () => {
        if (!(await bukaAplikasi())) return;
        const q = new URLSearchParams(location.search), kode = (q.get('sambung') || '').replace(/\D/g, '');
        if (kode.length === 6) { history.replaceState(null, '', location.pathname); return sambungkan(kode); }
        keHalaman();
      };
      document.body ? jalan() : addEventListener('DOMContentLoaded', jalan);
    },
    async ubahPin() {
      if (!terbuka()) return false;
      const el = lapisan(); if (!el) return false;
      let lama = '';
      const hasil = new Promise((ok) => {
        papan(el, { judul: 'Ubah PIN', sub: 'Masukkan PIN sekarang.', batal: () => { el.tutup(false, false); ok(false); }, kirim: async (pin) => {
          lama = pin;
          const baru = await buatPin(el, 'PIN baru', 'Berlaku di semua perangkat AlvisyaLabs.');
          el.innerHTML = `${LOGO}<h1 id="akJudul">Menyimpan…</h1>`;
          let r; try { r = await api('ganti', { pinLama: lama, pinBaru: baru }); } catch (e) { r = null; }
          if (r && r.s === 200) { await simpanSalinan(baru); el.tutup(true); ok(true); return true; }
          el.innerHTML = `${LOGO}<h1 id="akJudul">PIN tidak diubah</h1><p class="ak-ket salah">${esc(r ? pesanGalat(r) : 'Tidak ada sinyal.')}</p><div class="ak-tombol"><button type="button" class="ak-tb" id="akOk">Tutup</button></div>`;
          el.querySelector('#akOk').onclick = () => { el.tutup(false, false); ok(false); };
          return true;
        } });
      });
      return hasil;
    },
    async aturBio(nyala) { const k = K(); if (!nyala) { k.bio = null; ls.set(LS, k); return true; } const id = await Bio.daftar(); if (id) { k.bio = id; ls.set(LS, k); } return !!id; },
    bioAktif: () => !!K().bio,
  };
})();
