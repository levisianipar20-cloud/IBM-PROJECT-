// script.js — UMKM Cashflow Dashboard
// Logika utama: filter, agregasi, grafik, tabel, form, insight

'use strict';

/* =============================================================
   KONSTANTA & KONFIGURASI
   ============================================================= */

// Daftar bulan yang tersedia
const BULAN_LIST = [
  { key: '2026-06', label: 'Jun 26' },
  { key: '2026-07', label: 'Jul 26' },
  { key: '2026-08', label: 'Agt 26' },
  { key: '2026-09', label: 'Sep 26' },
  { key: '2026-10', label: 'Okt 26' },
  { key: '2026-11', label: 'Nov 26' },
];

const LABEL_BULAN = {
  '2026-06': 'Juni 2026',
  '2026-07': 'Juli 2026',
  '2026-08': 'Agustus 2026',
  '2026-09': 'September 2026',
  '2026-10': 'Oktober 2026',
  '2026-11': 'November 2026',
};

// Kategori pengeluaran yang didefinisikan
const KATEGORI_PENGELUARAN = ['Bahan Baku','Gaji','Sewa','Pemasaran','Listrik','Lain-lain'];
const KATEGORI_PEMASUKAN   = ['Penjualan Toko','Penjualan Online'];
const METODE_BAYAR         = ['Tunai','Transfer Bank','E-Wallet','QRIS'];

// Palet warna kategori pengeluaran
const WARNA_KATEGORI = {
  'Bahan Baku':  '#0F766E',
  'Gaji':        '#7C3AED',
  'Sewa':        '#1D4ED8',
  'Pemasaran':   '#F59E0B',
  'Listrik':     '#EA580C',
  'Lain-lain':   '#64748B',
};

// Palet warna sumber pemasukan
const WARNA_SUMBER = {
  'Penjualan Toko':   '#16A34A',
  'Penjualan Online': '#0F766E',
};

// Warna metode pembayaran
const WARNA_METODE = {
  'Tunai':        '#F59E0B',
  'Transfer Bank':'#1D4ED8',
  'E-Wallet':     '#7C3AED',
  'QRIS':         '#DC2626',
};

const ITEMS_PER_PAGE = 10;

/* =============================================================
   STATE APLIKASI
   ============================================================= */
let state = {
  periodeAktif: 'semua',   // 'semua' atau 'YYYY-MM'
  transaksi: [],           // gabungan TRANSAKSI + localStorage
  tabelSearch: '',
  tabelFilterTipe: '',
  tabelFilterKategori: '',
  tabelPage: 1,
};

/* =============================================================
   INISIALISASI
   ============================================================= */
document.addEventListener('DOMContentLoaded', () => {
  muatData();
  renderFilterTabs();
  renderDashboard();
  initForm();
  initTabelEvents();
});

/** Muat data dari localStorage (jika ada) + data awal */
function muatData() {
  let tambahan = [];
  try {
    const raw = localStorage.getItem('umkm_transaksi_baru');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) tambahan = parsed;
    }
  } catch (e) {
    console.warn('localStorage tidak tersedia atau data tidak valid.');
  }
  // Gabungkan: data awal dulu, lalu tambahan
  state.transaksi = [...TRANSAKSI, ...tambahan];
}

/** Simpan hanya transaksi baru (bukan TRANSAKSI awal) ke localStorage */
function simpanDataBaru() {
  const idAwal = new Set(TRANSAKSI.map(t => t.id));
  const baru = state.transaksi.filter(t => !idAwal.has(t.id));
  try {
    localStorage.setItem('umkm_transaksi_baru', JSON.stringify(baru));
  } catch (e) {
    console.warn('Gagal menyimpan ke localStorage:', e);
  }
}

/* =============================================================
   FILTER TABS
   ============================================================= */
function renderFilterTabs() {
  const container = document.getElementById('filter-tabs');
  if (!container) return;

  container.innerHTML = '';

  // Tombol "Semua Periode"
  const btnSemua = buatFilterBtn('Semua Periode', 'semua');
  container.appendChild(btnSemua);

  // Tombol per-bulan
  BULAN_LIST.forEach(b => {
    const btn = buatFilterBtn(b.label, b.key);
    container.appendChild(btn);
  });
}

function buatFilterBtn(label, value) {
  const btn = document.createElement('button');
  btn.className = 'filter-btn' + (state.periodeAktif === value ? ' active' : '');
  btn.textContent = label;
  btn.setAttribute('aria-label', `Filter periode: ${label}`);
  btn.addEventListener('click', () => {
    state.periodeAktif = value;
    state.tabelPage = 1;
    // Update active class
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderDashboard();
  });
  return btn;
}

/* =============================================================
   FILTER DATA
   ============================================================= */

/** Ambil transaksi berdasarkan periode aktif */
function getDataFiltered() {
  if (state.periodeAktif === 'semua') return state.transaksi;
  return state.transaksi.filter(t => t.tanggal.startsWith(state.periodeAktif));
}

/** Ambil transaksi bulan sebelumnya (untuk perbandingan) */
function getDataBulanSebelumnya() {
  if (state.periodeAktif === 'semua') return null;
  const idx = BULAN_LIST.findIndex(b => b.key === state.periodeAktif);
  if (idx <= 0) return null;
  const prevKey = BULAN_LIST[idx - 1].key;
  return state.transaksi.filter(t => t.tanggal.startsWith(prevKey));
}

/* =============================================================
   FUNGSI AGREGASI
   ============================================================= */

/** Hitung total pemasukan dan pengeluaran dari array transaksi */
function hitungTotal(data) {
  let pemasukan = 0, pengeluaran = 0;
  data.forEach(t => {
    if (t.tipe === 'Pemasukan')   pemasukan   += t.jumlah;
    if (t.tipe === 'Pengeluaran') pengeluaran += t.jumlah;
  });
  return { pemasukan, pengeluaran, untung: pemasukan - pengeluaran };
}

/** Agregasi per bulan: { [bulanKey]: { pemasukan, pengeluaran, untung } } */
function agregatBulanan() {
  const hasil = {};
  BULAN_LIST.forEach(b => {
    const data = state.transaksi.filter(t => t.tanggal.startsWith(b.key));
    hasil[b.key] = hitungTotal(data);
  });
  return hasil;
}

/** Agregasi pengeluaran per kategori dari data terpilih */
function agregatKategoriPengeluaran(data) {
  const hasil = {};
  KATEGORI_PENGELUARAN.forEach(k => { hasil[k] = 0; });
  data.filter(t => t.tipe === 'Pengeluaran').forEach(t => {
    if (hasil[t.kategori] !== undefined) hasil[t.kategori] += t.jumlah;
    else hasil['Lain-lain'] = (hasil['Lain-lain'] || 0) + t.jumlah;
  });
  return hasil;
}

/** Agregasi pemasukan per sumber dari data terpilih */
function agregatSumberPemasukan(data) {
  const hasil = {};
  KATEGORI_PEMASUKAN.forEach(k => { hasil[k] = 0; });
  data.filter(t => t.tipe === 'Pemasukan').forEach(t => {
    if (hasil[t.kategori] !== undefined) hasil[t.kategori] += t.jumlah;
  });
  return hasil;
}

/** Agregasi metode pembayaran dari data terpilih */
function agregatMetodeBayar(data) {
  const hasil = {};
  METODE_BAYAR.forEach(m => { hasil[m] = 0; });
  data.forEach(t => {
    if (hasil[t.metode] !== undefined) hasil[t.metode] += t.jumlah;
    else hasil[t.metode] = t.jumlah;
  });
  return hasil;
}

/* =============================================================
   FORMAT ANGKA
   ============================================================= */

/** Format angka ke Rupiah singkat (misal: Rp 38,2 jt) */
function formatRpSingkat(n) {
  if (n >= 1000000000) return 'Rp ' + (n / 1000000000).toFixed(1) + ' M';
  if (n >= 1000000)    return 'Rp ' + (n / 1000000).toFixed(1) + ' jt';
  if (n >= 1000)       return 'Rp ' + (n / 1000).toFixed(0) + ' rb';
  return 'Rp ' + n.toLocaleString('id-ID');
}

/** Format angka ke Rupiah penuh */
function formatRp(n) {
  return 'Rp ' + Math.abs(n).toLocaleString('id-ID');
}

/** Format persentase */
function formatPct(n) {
  return (n >= 0 ? '+' : '') + n.toFixed(1) + '%';
}

/** Hitung selisih persen antara dua angka */
function hitungSelisihPct(sekarang, sebelumnya) {
  if (!sebelumnya || sebelumnya === 0) return null;
  return ((sekarang - sebelumnya) / sebelumnya) * 100;
}

/* =============================================================
   RENDER DASHBOARD (master render)
   ============================================================= */
function renderDashboard() {
  const data     = getDataFiltered();
  const dataPrev = getDataBulanSebelumnya();
  const total    = hitungTotal(data);
  const totalPrev = dataPrev ? hitungTotal(dataPrev) : null;

  renderBanner(total, totalPrev);
  renderKPI(total, totalPrev);
  renderGrafikBulanan();
  renderGrafikKategori(data);
  renderGrafikSumber(data);
  renderInsight(data, total);
  renderTabel();
}

/* =============================================================
   BANNER KONDISI KEUANGAN
   ============================================================= */
function renderBanner(total, totalPrev) {
  const el = document.getElementById('banner');
  if (!el) return;

  const data = getDataFiltered();
  if (data.length === 0) {
    el.className = 'netral';
    el.innerHTML = `
      <div class="banner-icon" aria-hidden="true">📋</div>
      <div class="banner-content">
        <div class="banner-title" style="color:var(--text-secondary)">Belum Ada Transaksi</div>
        <div class="banner-desc">Tidak ada transaksi pada periode ini. Silakan pilih periode lain atau tambahkan transaksi baru.</div>
      </div>`;
    return;
  }

  const untung = total.untung;
  const isUntung = untung >= 0;
  const icon = isUntung ? '📈' : '📉';
  const statusKelas = isUntung ? 'untung' : 'rugi';
  const statusTeks  = isUntung ? 'Usaha Anda Sedang Untung! 🎉' : 'Usaha Anda Mengalami Kerugian';

  // Hitung margin
  const margin = total.pemasukan > 0 ? (total.untung / total.pemasukan) * 100 : 0;

  // Perbandingan bulan sebelumnya
  let compareTeks = '';
  if (totalPrev) {
    const selisih = untung - totalPrev.untung;
    const tanda = selisih >= 0 ? '+' : '';
    compareTeks = `Dibandingkan bulan lalu: <strong>${tanda}${formatRp(selisih)}</strong>`;
  } else if (state.periodeAktif === 'semua') {
    compareTeks = 'Semua periode: ' + BULAN_LIST.length + ' bulan';
  } else {
    compareTeks = 'Belum ada data bulan sebelumnya';
  }

  const desc = isUntung
    ? `Margin keuntungan: ${margin.toFixed(1)}%. ${compareTeks}`
    : `Kerugian: ${formatRp(Math.abs(untung))}. ${compareTeks}`;

  el.className = statusKelas;
  el.innerHTML = `
    <div class="banner-icon banner-${statusKelas}" aria-hidden="true">${icon}</div>
    <div class="banner-content">
      <div class="banner-title banner-${statusKelas}">${statusTeks}</div>
      <div class="banner-desc">${desc}</div>
    </div>
    <div class="banner-meta">
      <div class="banner-amount banner-${statusKelas}">${formatRp(untung)}</div>
      <div class="banner-compare">${isUntung ? 'Keuntungan Bersih' : 'Kerugian Bersih'}</div>
    </div>`;
}

/* =============================================================
   KPI CARDS
   ============================================================= */
function renderKPI(total, totalPrev) {
  const margin = total.pemasukan > 0 ? (total.untung / total.pemasukan) * 100 : 0;
  const marginPrev = totalPrev && totalPrev.pemasukan > 0
    ? (totalPrev.untung / totalPrev.pemasukan) * 100 : null;

  const cards = [
    {
      id: 'kpi-pemasukan', kelas: 'pemasukan', icon: '💰',
      label: 'Total Pemasukan',
      nilai: formatRp(total.pemasukan),
      prev: totalPrev ? hitungSelisihPct(total.pemasukan, totalPrev.pemasukan) : null,
      prevAbs: totalPrev ? total.pemasukan - totalPrev.pemasukan : null,
      prevLabel: 'vs bulan lalu',
    },
    {
      id: 'kpi-pengeluaran', kelas: 'pengeluaran', icon: '📤',
      label: 'Total Pengeluaran',
      nilai: formatRp(total.pengeluaran),
      prev: totalPrev ? hitungSelisihPct(total.pengeluaran, totalPrev.pengeluaran) : null,
      prevAbs: totalPrev ? total.pengeluaran - totalPrev.pengeluaran : null,
      prevLabel: 'vs bulan lalu',
      inversePrev: true, // naik = buruk untuk pengeluaran
    },
    {
      id: 'kpi-untung', kelas: 'untung', icon: '📊',
      label: 'Untung Bersih',
      nilai: formatRp(total.untung),
      prev: totalPrev ? hitungSelisihPct(total.untung, totalPrev.untung) : null,
      prevAbs: totalPrev ? total.untung - totalPrev.untung : null,
      prevLabel: 'vs bulan lalu',
    },
    {
      id: 'kpi-margin', kelas: 'margin', icon: '🎯',
      label: 'Margin Untung',
      nilai: margin.toFixed(1) + '%',
      prev: totalPrev ? hitungSelisihPct(margin, marginPrev) : null,
      prevAbs: totalPrev && marginPrev !== null ? margin - marginPrev : null,
      prevLabel: 'vs bulan lalu',
      isMar: true,
    },
  ];

  cards.forEach(c => {
    const el = document.getElementById(c.id);
    if (!el) return;

    // Badge perubahan
    let badgeHtml = '';
    if (c.prev !== null && c.prev !== undefined) {
      const naik = c.prev >= 0;
      // untuk pengeluaran, naik = buruk (badge merah)
      const positif = c.inversePrev ? !naik : naik;
      const badgeKelas = positif ? 'up' : 'down';
      const arrow = naik ? '↑' : '↓';
      badgeHtml = `<span class="kpi-badge ${badgeKelas}" aria-label="Perubahan ${c.prev.toFixed(1)}%">
        ${arrow} ${Math.abs(c.prev).toFixed(1)}%
      </span>`;
    }

    // Teks perbandingan
    let compareTeks = '';
    if (c.prevAbs !== null && c.prevAbs !== undefined) {
      const tanda = c.prevAbs >= 0 ? '+' : '';
      if (c.isMar) {
        compareTeks = `${tanda}${c.prevAbs.toFixed(1)}pp ${c.prevLabel}`;
      } else {
        compareTeks = `${tanda}${formatRp(c.prevAbs)} ${c.prevLabel}`;
      }
    } else if (state.periodeAktif === 'semua') {
      compareTeks = 'Semua periode';
    } else {
      compareTeks = 'Bulan pertama—tidak ada data pembanding';
    }

    el.innerHTML = `
      <div class="kpi-header">
        <div class="kpi-icon" aria-hidden="true">${c.icon}</div>
        ${badgeHtml}
      </div>
      <div class="kpi-label">${c.label}</div>
      <div class="kpi-value">${c.nilai}</div>
      <div class="kpi-compare">${compareTeks}</div>`;
  });
}

/* =============================================================
   GRAFIK TREN BULANAN (Grouped Bar Chart SVG)
   ============================================================= */
function renderGrafikBulanan() {
  const container = document.getElementById('grafik-bulanan');
  if (!container) return;

  const dataByBulan = agregatBulanan();
  const labels = BULAN_LIST.map(b => b.label);
  const pemasukanData = BULAN_LIST.map(b => dataByBulan[b.key].pemasukan);
  const pengeluaranData = BULAN_LIST.map(b => dataByBulan[b.key].pengeluaran);
  const untungData = BULAN_LIST.map(b => dataByBulan[b.key].untung);

  const maxVal = Math.max(...pemasukanData, ...pengeluaranData, 1);

  const svgW = 600, svgH = 240;
  const padL = 55, padR = 10, padT = 16, padB = 36;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const n = labels.length;
  const groupW = plotW / n;
  const barW = Math.min(18, groupW * 0.3);
  const gap = 4;

  // Skala Y
  function yScale(v) {
    return padT + plotH - (v / maxVal) * plotH;
  }

  // Grid lines Y
  const gridTicks = 5;
  let gridLines = '';
  let yLabels = '';
  for (let i = 0; i <= gridTicks; i++) {
    const v = (maxVal / gridTicks) * i;
    const y = yScale(v);
    gridLines += `<line x1="${padL}" y1="${y}" x2="${svgW - padR}" y2="${y}" stroke="#E2E8F0" stroke-width="1"/>`;
    yLabels += `<text x="${padL - 4}" y="${y + 4}" text-anchor="end" fill="#94A3B8" font-size="10">${formatRpSingkat(v).replace('Rp ','')}</text>`;
  }

  // Bars + labels
  let bars = '';
  let xLabels = '';
  let tooltipAreas = '';

  BULAN_LIST.forEach((b, i) => {
    const cx = padL + i * groupW + groupW / 2;
    const hP = (pemasukanData[i] / maxVal) * plotH;
    const hN = (pengeluaranData[i] / maxVal) * plotH;
    const yP = padT + plotH - hP;
    const yN = padT + plotH - hN;
    const xP = cx - barW - gap / 2;
    const xN = cx + gap / 2;

    // Bar pemasukan (hijau)
    bars += `<rect x="${xP.toFixed(1)}" y="${yP.toFixed(1)}" width="${barW}" height="${hP.toFixed(1)}"
      fill="#16A34A" rx="3" class="bar-pms" data-idx="${i}"/>`;
    // Bar pengeluaran (merah)
    bars += `<rect x="${xN.toFixed(1)}" y="${yN.toFixed(1)}" width="${barW}" height="${hN.toFixed(1)}"
      fill="#DC2626" rx="3" class="bar-pgl" data-idx="${i}"/>`;

    // Untung bersih garis titik
    const yu = yScale(Math.max(untungData[i], 0));
    bars += `<circle cx="${cx.toFixed(1)}" cy="${yu.toFixed(1)}" r="4" fill="#0F766E" class="bar-untung" data-idx="${i}"/>`;

    // Label X
    xLabels += `<text x="${cx.toFixed(1)}" y="${svgH - 6}" text-anchor="middle" fill="#64748B" font-size="11">${b.label}</text>`;

    // Area transparan untuk tooltip
    tooltipAreas += `<rect x="${(cx - groupW/2).toFixed(1)}" y="${padT}" width="${groupW.toFixed(1)}" height="${plotH}"
      fill="transparent" class="tooltip-area" data-idx="${i}"
      data-bulan="${LABEL_BULAN[b.key]}"
      data-pms="${pemasukanData[i]}"
      data-pgl="${pengeluaranData[i]}"
      data-untung="${untungData[i]}"/>`;
  });

  container.innerHTML = `
    <div class="chart-wrap" role="img" aria-label="Grafik tren pemasukan dan pengeluaran per bulan">
      <svg class="chart-svg" viewBox="0 0 ${svgW} ${svgH}" aria-hidden="true">
        ${gridLines}
        ${yLabels}
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#E2E8F0" stroke-width="1"/>
        ${bars}
        ${xLabels}
        ${tooltipAreas}
      </svg>
      <div class="chart-tooltip" id="tt-bulanan" role="tooltip"></div>
    </div>`;

  // Event tooltip
  container.querySelectorAll('.tooltip-area').forEach(el => {
    el.addEventListener('mouseenter', e => mostraTooltipBulanan(e, el));
    el.addEventListener('mousemove', e => muovTooltip(e, 'tt-bulanan'));
    el.addEventListener('mouseleave', () => nascondTooltip('tt-bulanan'));
  });
}

function mostraTooltipBulanan(e, el) {
  const tt = document.getElementById('tt-bulanan');
  if (!tt) return;
  const pms = parseInt(el.dataset.pms);
  const pgl = parseInt(el.dataset.pgl);
  const untung = parseInt(el.dataset.untung);
  const isU = untung >= 0;
  tt.innerHTML = `
    <strong>${el.dataset.bulan}</strong><br>
    💰 Pemasukan: ${formatRp(pms)}<br>
    📤 Pengeluaran: ${formatRp(pgl)}<br>
    ${isU ? '📊' : '⚠️'} Untung Bersih: <span style="color:${isU?'#86efac':'#fca5a5'}">${isU?'':'-'}${formatRp(Math.abs(untung))}</span>`;
  tt.classList.add('visible');
  muovTooltip(e, 'tt-bulanan');
}

function muovTooltip(e, id) {
  const tt = document.getElementById(id);
  if (!tt) return;
  const rect = tt.parentElement.getBoundingClientRect();
  let x = e.clientX - rect.left + 12;
  let y = e.clientY - rect.top - 60;
  if (x + 220 > rect.width) x = e.clientX - rect.left - 230;
  if (y < 0) y = 4;
  tt.style.left = x + 'px';
  tt.style.top  = y + 'px';
}

function nascondTooltip(id) {
  const tt = document.getElementById(id);
  if (tt) tt.classList.remove('visible');
}

/* =============================================================
   GRAFIK PENGELUARAN PER KATEGORI (Horizontal Bar)
   ============================================================= */
function renderGrafikKategori(data) {
  const container = document.getElementById('grafik-kategori');
  if (!container) return;

  const agg = agregatKategoriPengeluaran(data);
  const totalPgl = Object.values(agg).reduce((a, b) => a + b, 0);

  if (totalPgl === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>Tidak ada data pengeluaran.</p></div>`;
    return;
  }

  // Urutkan dari terbesar
  const sorted = Object.entries(agg)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  let html = '';
  sorted.forEach(([kat, val], idx) => {
    const pct = (val / totalPgl) * 100;
    const warna = WARNA_KATEGORI[kat] || '#94A3B8';
    const isTop = idx === 0;
    html += `
      <div class="hbar-row">
        <div class="hbar-label">${kat}${isTop ? ' <span style="color:var(--accent);font-size:11px">★</span>' : ''}</div>
        <div class="hbar-track" role="progressbar" aria-valuenow="${pct.toFixed(0)}" aria-valuemin="0" aria-valuemax="100"
            aria-label="${kat}: ${pct.toFixed(1)}%">
          <div class="hbar-fill" style="width:${pct.toFixed(1)}%;background:${warna}">
            <span>${pct >= 15 ? pct.toFixed(1)+'%' : ''}</span>
          </div>
        </div>
        <div class="hbar-info">${formatRpSingkat(val)}</div>
      </div>`;
  });

  container.innerHTML = html;
}

/* =============================================================
   GRAFIK SUMBER PEMASUKAN (Donut Chart SVG)
   ============================================================= */
function renderGrafikSumber(data) {
  renderDonut('grafik-sumber', agregatSumberPemasukan(data), WARNA_SUMBER);
  renderDonut('grafik-metode', agregatMetodeBayar(data), WARNA_METODE);
}

/** Render donut chart generik ke dalam elemen dengan id `containerId` */
function renderDonut(containerId, aggData, warnaMap) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const entries = Object.entries(aggData).filter(([, v]) => v > 0);
  const total = entries.reduce((s, [, v]) => s + v, 0);

  if (total === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>Tidak ada data.</p></div>`;
    return;
  }

  const r = 60, cx = 80, cy = 80, strokeW = 22;
  const circumference = 2 * Math.PI * r;
  let offset = 0;
  let slices = '';
  let legendHtml = '';

  entries.forEach(([key, val]) => {
    const pct = val / total;
    const dash = pct * circumference;
    const gap  = circumference - dash;
    const warna = warnaMap[key] || '#94A3B8';

    slices += `<circle
      cx="${cx}" cy="${cy}" r="${r}"
      fill="none" stroke="${warna}" stroke-width="${strokeW}"
      stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}"
      stroke-dashoffset="${(-offset * circumference).toFixed(2)}"
      transform="rotate(-90 ${cx} ${cy})"
      class="donut-slice"
      aria-label="${key}: ${(pct*100).toFixed(1)}%"
      >
      <title>${key}: ${formatRp(val)} (${(pct*100).toFixed(1)}%)</title>
    </circle>`;
    offset += pct;

    legendHtml += `
      <div class="donut-item">
        <div class="donut-swatch" style="background:${warna}"></div>
        <div>
          <div class="donut-name">${key}</div>
          <div class="donut-pct">${(pct*100).toFixed(1)}% &bull; ${formatRpSingkat(val)}</div>
        </div>
      </div>`;
  });

  container.innerHTML = `
    <div class="donut-wrap">
      <svg class="donut-svg" width="160" height="160" viewBox="0 0 160 160"
        role="img" aria-label="Diagram donut">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#F1F5F9" stroke-width="${strokeW}"/>
        ${slices}
        <text x="${cx}" y="${cy - 6}" text-anchor="middle" font-size="11" fill="#64748B">Total</text>
        <text x="${cx}" y="${cy + 10}" text-anchor="middle" font-size="13" font-weight="700" fill="#0F172A">
          ${formatRpSingkat(total)}
        </text>
      </svg>
      <div class="donut-legend">${legendHtml}</div>
    </div>`;
}

/* =============================================================
   INSIGHT UNTUK ANDA
   ============================================================= */
function renderInsight(data, total) {
  const container = document.getElementById('insight-container');
  if (!container) return;

  if (data.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🔍</div><p>Tidak ada data untuk dianalisis pada periode ini.</p></div>`;
    return;
  }

  const insights = buatInsight(data, total);
  container.innerHTML = insights.map(ins => `
    <div class="insight-card">
      <div class="insight-icon" aria-hidden="true">${ins.icon}</div>
      <div class="insight-label">${ins.label}</div>
      <div class="insight-text">${ins.teks}</div>
    </div>`).join('');
}

/** Buat 3–4 insight otomatis dari data */
function buatInsight(data, total) {
  const insights = [];
  const dataByBulan = agregatBulanan();

  // --- Insight 1: Kategori pengeluaran terbesar ---
  const aggPgl = agregatKategoriPengeluaran(data);
  const totalPgl = Object.values(aggPgl).reduce((a, b) => a + b, 0);
  if (totalPgl > 0) {
    const topKat = Object.entries(aggPgl).sort((a, b) => b[1] - a[1])[0];
    const pct = (topKat[1] / totalPgl) * 100;
    insights.push({
      icon: '📦',
      label: 'Pengeluaran Terbesar',
      teks: `Kategori <strong>${topKat[0]}</strong> adalah pengeluaran terbesar: <strong>${formatRpSingkat(topKat[1])}</strong> (${pct.toFixed(1)}% dari total pengeluaran).`,
    });

    // Insight peringatan jika 1 kategori > 40%
    if (pct > 40) {
      insights.push({
        icon: '⚠️',
        label: 'Perhatian',
        teks: `Pengeluaran <strong>${topKat[0]}</strong> sudah melebihi 40% dari total pengeluaran. Pertimbangkan untuk mengevaluasi biaya ini.`,
      });
    }
  }

  // --- Insight 2: Bulan dengan keuntungan tertinggi ---
  const bulanTeruntung = Object.entries(dataByBulan)
    .filter(([bKey]) => {
      return state.transaksi.some(t => t.tanggal.startsWith(bKey));
    })
    .sort((a, b) => b[1].untung - a[1].untung)[0];

  if (bulanTeruntung) {
    const [bKey, bVal] = bulanTeruntung;
    const bLabel = LABEL_BULAN[bKey] || bKey;
    if (bVal.untung > 0) {
      insights.push({
        icon: '🏆',
        label: 'Bulan Terbaik',
        teks: `<strong>${bLabel}</strong> adalah bulan dengan keuntungan tertinggi: <strong>${formatRpSingkat(bVal.untung)}</strong>.`,
      });
    }
  }

  // --- Insight 3: Tren pemasukan (hanya jika filter bulan) ---
  if (state.periodeAktif !== 'semua') {
    const prevData = getDataBulanSebelumnya();
    if (prevData && prevData.length > 0) {
      const prevTotal = hitungTotal(prevData);
      const selisih = total.pemasukan - prevTotal.pemasukan;
      const pct = hitungSelisihPct(total.pemasukan, prevTotal.pemasukan);
      if (pct !== null) {
        const naik = selisih >= 0;
        insights.push({
          icon: naik ? '📈' : '📉',
          label: naik ? 'Pemasukan Naik' : 'Pemasukan Turun',
          teks: `Pemasukan bulan ini <strong>${naik ? 'meningkat' : 'turun'} ${Math.abs(pct).toFixed(1)}%</strong> (${naik?'+':''}${formatRpSingkat(selisih)}) dibandingkan bulan sebelumnya.`,
        });
      }
    }
  } else {
    // Insight global: rata-rata bulanan
    const totalPms = total.pemasukan;
    const jmlBulan = BULAN_LIST.length;
    if (jmlBulan > 0 && totalPms > 0) {
      insights.push({
        icon: '📐',
        label: 'Rata-rata Bulanan',
        teks: `Rata-rata pemasukan per bulan: <strong>${formatRpSingkat(totalPms / jmlBulan)}</strong>. Rata-rata untung bersih: <strong>${formatRpSingkat(total.untung / jmlBulan)}</strong>.`,
      });
    }
  }

  // --- Insight 4: Metode pembayaran terpopuler ---
  const aggMetode = agregatMetodeBayar(data.filter(t => t.tipe === 'Pemasukan'));
  const topMetode = Object.entries(aggMetode).filter(([,v]) => v > 0).sort((a,b) => b[1]-a[1])[0];
  if (topMetode && insights.length < 4) {
    insights.push({
      icon: '💳',
      label: 'Metode Favorit',
      teks: `Metode pembayaran paling banyak digunakan pelanggan adalah <strong>${topMetode[0]}</strong>.`,
    });
  }

  return insights.slice(0, 4);
}

/* =============================================================
   TABEL RIWAYAT TRANSAKSI
   ============================================================= */
function initTabelEvents() {
  const searchEl = document.getElementById('tabel-search');
  const tipeEl   = document.getElementById('tabel-filter-tipe');
  const katEl    = document.getElementById('tabel-filter-kat');

  if (searchEl) searchEl.addEventListener('input', () => {
    state.tabelSearch = searchEl.value.trim().toLowerCase();
    state.tabelPage = 1;
    renderTabel();
  });

  if (tipeEl) tipeEl.addEventListener('change', () => {
    state.tabelFilterTipe = tipeEl.value;
    state.tabelPage = 1;
    renderTabel();
  });

  if (katEl) katEl.addEventListener('change', () => {
    state.tabelFilterKategori = katEl.value;
    state.tabelPage = 1;
    renderTabel();
  });
}

function getTabelData() {
  let data = getDataFiltered();

  // Filter tipe
  if (state.tabelFilterTipe) data = data.filter(t => t.tipe === state.tabelFilterTipe);
  // Filter kategori
  if (state.tabelFilterKategori) data = data.filter(t => t.kategori === state.tabelFilterKategori);
  // Pencarian
  if (state.tabelSearch) {
    const q = state.tabelSearch;
    data = data.filter(t =>
      t.keterangan.toLowerCase().includes(q) ||
      t.kategori.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q)
    );
  }
  // Urutkan: tanggal terbaru dulu
  data = [...data].sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  return data;
}

function renderTabel() {
  const tbody  = document.getElementById('tabel-body');
  const infoEl = document.getElementById('tabel-info');
  const pgEl   = document.getElementById('tabel-pagination');
  if (!tbody) return;

  const data  = getTabelData();
  const total = data.length;
  const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));

  // Pastikan halaman valid
  if (state.tabelPage > totalPages) state.tabelPage = totalPages;

  const start = (state.tabelPage - 1) * ITEMS_PER_PAGE;
  const slice = data.slice(start, start + ITEMS_PER_PAGE);

  // Info
  if (infoEl) {
    if (total === 0) {
      infoEl.textContent = 'Tidak ada transaksi ditemukan';
    } else {
      const akhir = Math.min(start + ITEMS_PER_PAGE, total);
      infoEl.textContent = `Menampilkan ${start + 1}–${akhir} dari ${total} transaksi`;
    }
  }

  // Baris tabel
  if (total === 0) {
    tbody.innerHTML = `
      <tr><td colspan="6">
        <div class="empty-state">
          <div class="empty-icon">🔍</div>
          <p>Tidak ada transaksi yang cocok dengan pencarian atau filter Anda.</p>
        </div>
      </td></tr>`;
  } else {
    tbody.innerHTML = slice.map(t => {
      const tipeKelas = t.tipe === 'Pemasukan' ? 'pemasukan' : 'pengeluaran';
      const tglFormatted = formatTanggal(t.tanggal);
      return `
        <tr>
          <td class="td-date">${tglFormatted}</td>
          <td class="td-keterangan"><span title="${t.keterangan}">${t.keterangan}</span></td>
          <td><span class="badge badge-kategori">${t.kategori}</span></td>
          <td><span class="badge badge-metode">${t.metode}</span></td>
          <td><span class="badge badge-${tipeKelas}">${t.tipe}</span></td>
          <td class="td-jumlah ${tipeKelas}">${t.tipe === 'Pemasukan' ? '+' : '-'}${formatRp(t.jumlah)}</td>
        </tr>`;
    }).join('');
  }

  // Pagination
  if (pgEl) renderPagination(pgEl, totalPages);
}

function renderPagination(el, totalPages) {
  if (totalPages <= 1) { el.innerHTML = ''; return; }

  const pg = state.tabelPage;
  let html = '';

  // Tombol sebelumnya
  html += `<button class="page-btn" onclick="gantiHalaman(${pg - 1})" ${pg === 1 ? 'disabled' : ''}
    aria-label="Halaman sebelumnya">‹</button>`;

  // Nomor halaman
  const range = hitungRangePagination(pg, totalPages);
  range.forEach(r => {
    if (r === '...') {
      html += `<span class="page-btn" style="cursor:default;border:none;color:var(--text-muted)">…</span>`;
    } else {
      html += `<button class="page-btn${r === pg ? ' active' : ''}" onclick="gantiHalaman(${r})"
        aria-label="Halaman ${r}" aria-current="${r === pg ? 'page' : 'false'}">${r}</button>`;
    }
  });

  // Tombol berikutnya
  html += `<button class="page-btn" onclick="gantiHalaman(${pg + 1})" ${pg === totalPages ? 'disabled' : ''}
    aria-label="Halaman berikutnya">›</button>`;

  el.innerHTML = html;
}

function hitungRangePagination(current, total) {
  if (total <= 7) return Array.from({length: total}, (_, i) => i + 1);
  if (current <= 4) return [1,2,3,4,5,'...',total];
  if (current >= total - 3) return [1,'...',total-4,total-3,total-2,total-1,total];
  return [1,'...',current-1,current,current+1,'...',total];
}

function gantiHalaman(pg) {
  const data = getTabelData();
  const totalPages = Math.max(1, Math.ceil(data.length / ITEMS_PER_PAGE));
  if (pg < 1 || pg > totalPages) return;
  state.tabelPage = pg;
  renderTabel();
  document.getElementById('tabel-section')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function formatTanggal(str) {
  const d = new Date(str + 'T00:00:00');
  if (isNaN(d)) return str;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

/* =============================================================
   FORM CATAT TRANSAKSI BARU
   ============================================================= */
function initForm() {
  const form   = document.getElementById('form-transaksi');
  const tipeEl = document.getElementById('f-tipe');
  const katEl  = document.getElementById('f-kategori');
  const resetBtn = document.getElementById('btn-reset-data');

  if (!form) return;

  // Update pilihan kategori saat tipe berubah
  if (tipeEl) tipeEl.addEventListener('change', () => updateKategoriForm(tipeEl.value, katEl));

  form.addEventListener('submit', e => {
    e.preventDefault();
    submitForm(form);
  });

  if (resetBtn) resetBtn.addEventListener('click', resetDataAwal);

  // Set nilai default tanggal = hari ini
  const tglEl = document.getElementById('f-tanggal');
  if (tglEl) tglEl.value = new Date().toISOString().split('T')[0];

  // Init kategori
  if (tipeEl) updateKategoriForm(tipeEl.value, katEl);
}

function updateKategoriForm(tipe, katEl) {
  if (!katEl) return;
  const daftar = tipe === 'Pemasukan' ? KATEGORI_PEMASUKAN : KATEGORI_PENGELUARAN;
  katEl.innerHTML = daftar.map(k => `<option value="${k}">${k}</option>`).join('');
}

function submitForm(form) {
  // Ambil nilai
  const tgl  = document.getElementById('f-tanggal')?.value?.trim();
  const tipe = document.getElementById('f-tipe')?.value;
  const kat  = document.getElementById('f-kategori')?.value;
  const ket  = document.getElementById('f-keterangan')?.value?.trim();
  const jml  = parseFloat(document.getElementById('f-jumlah')?.value);
  const met  = document.getElementById('f-metode')?.value;

  // Reset error
  bersihkanError();

  // Validasi
  let valid = true;

  if (!tgl) { tampilError('f-tanggal', 'Tanggal wajib diisi'); valid = false; }
  if (!ket || ket.length < 3) { tampilError('f-keterangan', 'Keterangan minimal 3 karakter'); valid = false; }
  if (isNaN(jml) || jml <= 0) { tampilError('f-jumlah', 'Jumlah harus lebih dari 0'); valid = false; }

  if (!valid) return;

  // Buat ID unik
  const idBaru = 'TRX-' + Date.now();

  const transaksi = {
    id: idBaru,
    tanggal: tgl,
    tipe, kategori: kat, keterangan: ket,
    jumlah: Math.round(jml),
    metode: met,
  };

  // Tambahkan ke state
  state.transaksi.push(transaksi);

  // Simpan ke localStorage
  simpanDataBaru();

  // Reset form
  form.reset();
  const tglEl = document.getElementById('f-tanggal');
  if (tglEl) tglEl.value = new Date().toISOString().split('T')[0];
  const tipeEl = document.getElementById('f-tipe');
  const katEl  = document.getElementById('f-kategori');
  if (tipeEl) updateKategoriForm(tipeEl.value, katEl);

  // Refresh dashboard
  state.tabelPage = 1;
  renderDashboard();

  // Notifikasi
  tampilToast(`Transaksi ${tipe} sebesar ${formatRp(transaksi.jumlah)} berhasil dicatat!`, 'success');
}

function tampilError(id, pesan) {
  const el = document.getElementById(id);
  const msgEl = document.getElementById(id + '-err');
  if (el)    el.classList.add('error');
  if (msgEl) { msgEl.textContent = pesan; msgEl.classList.add('show'); }
}

function bersihkanError() {
  document.querySelectorAll('.form-input.error, .form-select.error').forEach(el => el.classList.remove('error'));
  document.querySelectorAll('.form-error-msg.show').forEach(el => { el.classList.remove('show'); el.textContent = ''; });
}

/** Reset ke data awal (hapus localStorage) */
function resetDataAwal() {
  if (!confirm('Yakin ingin menghapus semua transaksi yang ditambahkan dan kembali ke data awal?')) return;
  try {
    localStorage.removeItem('umkm_transaksi_baru');
  } catch (e) { /* ignore */ }
  state.transaksi = [...TRANSAKSI];
  state.tabelPage = 1;
  renderDashboard();
  tampilToast('Data berhasil direset ke data awal.', 'info');
}

/* =============================================================
   TOAST NOTIFIKASI
   ============================================================= */
function tampilToast(pesan, tipe = 'info') {
  const container = document.getElementById('toast');
  if (!container) return;

  const item = document.createElement('div');
  item.className = `toast-item ${tipe}`;
  const icon = tipe === 'success' ? '✅' : tipe === 'error' ? '❌' : 'ℹ️';
  item.innerHTML = `<span>${icon}</span> ${pesan}`;
  container.appendChild(item);

  // Hapus setelah animasi selesai
  setTimeout(() => { item.remove(); }, 3100);
}
