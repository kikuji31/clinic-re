// ===================== Chart.js setup =====================
Chart.register(ChartDataLabels);

// ===================== Utilities =====================
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function css(varName) {
  return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
}

function fmtCurrency(n) {
  return Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 0 }) + ' บาท';
}

function fmtDate(d) {
  if (!d) return '-';
  const date = new Date(d);
  return date.toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' });
}

function fmtDateTime(d) {
  if (!d) return '-';
  const date = new Date(d);
  return date.toLocaleString('th-TH', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function debounce(fn, delay) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), delay);
  };
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed: ${url}`);
  return res.json();
}

// ===================== Navbar: hamburger + mobile menu =====================
const hamburgerBtn = $('#hamburgerBtn');
const mobileMenu = $('#mobileMenu');

hamburgerBtn.addEventListener('click', () => {
  const isOpen = mobileMenu.classList.toggle('open');
  hamburgerBtn.setAttribute('aria-expanded', String(isOpen));
});

$$('#mobileMenu .nav-link').forEach((link) => {
  link.addEventListener('click', () => {
    mobileMenu.classList.remove('open');
    hamburgerBtn.setAttribute('aria-expanded', 'false');
  });
});

// ===================== Scroll to top =====================
const scrollTopBtn = $('#scrollTopBtn');

window.addEventListener('scroll', () => {
  scrollTopBtn.classList.toggle('visible', window.scrollY > 400);
});

scrollTopBtn.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// ===================== Overview =====================
async function loadOverview() {
  try {
    const data = await fetchJSON('/api/overview');
    $('#statPatients').textContent = data.total_patients.toLocaleString('th-TH');
    $('#statApptsToday').textContent = data.appointments_today.toLocaleString('th-TH');
    $('#statUpcoming').textContent = data.upcoming_appointments.toLocaleString('th-TH');
    $('#statTreatments').textContent = data.total_treatments.toLocaleString('th-TH');
    $('#statRevenue').textContent = fmtCurrency(data.total_revenue);
  } catch (err) {
    console.error(err);
  }
}

// ===================== Patients =====================
function renderPatientRows(patients) {
  const tbody = $('#patientTableBody');
  if (!patients.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-row">ไม่พบข้อมูลคนไข้</td></tr>';
    return;
  }
  tbody.innerHTML = patients.map((p) => `
    <tr class="clickable" data-id="${p.patient_id}">
      <td>${p.hn_code}</td>
      <td>${p.first_name} ${p.last_name}${p.nickname ? ` (${p.nickname})` : ''}</td>
      <td>${p.gender || '-'}</td>
      <td>${fmtDate(p.date_of_birth)}</td>
      <td>${p.phone || '-'}</td>
      <td>${fmtDate(p.registered_date)}</td>
    </tr>
  `).join('');

  $$('#patientTableBody tr.clickable').forEach((row) => {
    row.addEventListener('click', () => openPatientModal(row.dataset.id));
  });
}

async function loadPatients(search = '') {
  try {
    const url = search ? `/api/patients?search=${encodeURIComponent(search)}` : '/api/patients';
    const data = await fetchJSON(url);
    renderPatientRows(data);
  } catch (err) {
    console.error(err);
    $('#patientTableBody').innerHTML = '<tr><td colspan="6" class="empty-row">โหลดข้อมูลไม่สำเร็จ</td></tr>';
  }
}

$('#patientSearch').addEventListener('input', debounce((e) => {
  loadPatients(e.target.value.trim());
}, 300));

// ===================== Patient modal =====================
const modalOverlay = $('#patientModalOverlay');
const modalContent = $('#modalContent');

async function openPatientModal(id) {
  modalOverlay.classList.add('open');
  modalContent.innerHTML = '<p class="empty-row">กำลังโหลด...</p>';
  try {
    const data = await fetchJSON(`/api/patients/${id}`);
    const p = data.patient;

    const appointmentsHtml = data.appointments.length
      ? data.appointments.map((a) => `
        <div class="record-item">
          <div class="record-date">${fmtDateTime(a.appointment_date)} · <span class="tag">${a.status}</span></div>
          <strong>${a.service_name}</strong>${a.staff_first_name ? ` — ${a.staff_first_name} ${a.staff_last_name}` : ''}
          ${a.notes ? `<div>${a.notes}</div>` : ''}
        </div>
      `).join('')
      : '<p class="empty-row">ไม่มีข้อมูลการนัดหมาย</p>';

    const treatmentsHtml = data.treatments.length
      ? data.treatments.map((t) => `
        <div class="record-item">
          <div class="record-date">${fmtDateTime(t.treatment_date)}</div>
          <strong>${t.service_name}</strong>${t.staff_first_name ? ` — ${t.staff_first_name} ${t.staff_last_name}` : ''}
          ${t.details ? `<div>รายละเอียด: ${t.details}</div>` : ''}
          ${t.result_notes ? `<div>ผลลัพธ์: ${t.result_notes}</div>` : ''}
          ${t.side_effects ? `<div>ผลข้างเคียง: ${t.side_effects}</div>` : ''}
          ${t.next_appointment_recommendation ? `<div>แนะนำนัดครั้งถัดไป: ${fmtDate(t.next_appointment_recommendation)}</div>` : ''}
        </div>
      `).join('')
      : '<p class="empty-row">ไม่มีประวัติการรักษา</p>';

    const paymentsHtml = data.payments.length
      ? data.payments.map((pay) => `
        <div class="record-item">
          <div class="record-date">${fmtDateTime(pay.payment_date)} · <span class="tag">${pay.payment_status}</span></div>
          <strong>${fmtCurrency(pay.amount)}</strong> — ${pay.service_name} (${pay.payment_method || '-'})
        </div>
      `).join('')
      : '<p class="empty-row">ไม่มีข้อมูลการชำระเงิน</p>';

    modalContent.innerHTML = `
      <h3>${p.first_name} ${p.last_name}${p.nickname ? ` (${p.nickname})` : ''}</h3>
      <div class="modal-sub">HN: ${p.hn_code}</div>

      <div class="info-grid">
        <div><div class="info-label">เพศ</div>${p.gender || '-'}</div>
        <div><div class="info-label">วันเกิด</div>${fmtDate(p.date_of_birth)}</div>
        <div><div class="info-label">เบอร์โทร</div>${p.phone || '-'}</div>
        <div><div class="info-label">อีเมล</div>${p.email || '-'}</div>
        <div><div class="info-label">ประวัติแพ้ยา/สารเคมี</div>${p.allergy_history || '-'}</div>
        <div><div class="info-label">โรคประจำตัว</div>${p.underlying_disease || '-'}</div>
        <div><div class="info-label">ผู้ติดต่อฉุกเฉิน</div>${p.emergency_contact_name || '-'} (${p.emergency_contact_phone || '-'})</div>
        <div><div class="info-label">วันที่ลงทะเบียน</div>${fmtDate(p.registered_date)}</div>
      </div>

      <div class="modal-section">
        <h4>การนัดหมาย</h4>
        ${appointmentsHtml}
      </div>

      <div class="modal-section">
        <h4>ประวัติการรักษา</h4>
        ${treatmentsHtml}
      </div>

      <div class="modal-section">
        <h4>การชำระเงิน</h4>
        ${paymentsHtml}
      </div>
    `;
  } catch (err) {
    console.error(err);
    modalContent.innerHTML = '<p class="empty-row">โหลดข้อมูลไม่สำเร็จ</p>';
  }
}

$('#modalCloseBtn').addEventListener('click', () => modalOverlay.classList.remove('open'));
modalOverlay.addEventListener('click', (e) => {
  if (e.target === modalOverlay) modalOverlay.classList.remove('open');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') modalOverlay.classList.remove('open');
});

// ===================== Treatments (doctor view) =====================
function renderTreatmentRows(records) {
  const tbody = $('#treatmentTableBody');
  if (!records.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-row">ไม่พบประวัติการรักษา</td></tr>';
    return;
  }
  tbody.innerHTML = records.map((r) => `
    <tr>
      <td>${fmtDateTime(r.treatment_date)}</td>
      <td>${r.patient_first_name} ${r.patient_last_name}<br><span class="tag">${r.hn_code}</span></td>
      <td>${r.service_name}</td>
      <td>${r.staff_first_name ? `${r.staff_first_name} ${r.staff_last_name}` : '-'}</td>
      <td>${r.result_notes || '-'}</td>
      <td>${r.side_effects || '-'}</td>
      <td>${fmtDate(r.next_appointment_recommendation)}</td>
    </tr>
  `).join('');
}

async function loadTreatments(search = '') {
  try {
    const url = search ? `/api/treatments?search=${encodeURIComponent(search)}` : '/api/treatments';
    const data = await fetchJSON(url);
    renderTreatmentRows(data);
  } catch (err) {
    console.error(err);
    $('#treatmentTableBody').innerHTML = '<tr><td colspan="7" class="empty-row">โหลดข้อมูลไม่สำเร็จ</td></tr>';
  }
}

$('#treatmentSearch').addEventListener('input', debounce((e) => {
  loadTreatments(e.target.value.trim());
}, 300));

// ===================== Insights =====================
const STATUS_ORDER = ['นัดแล้ว', 'ยืนยันแล้ว', 'มาแล้ว', 'ยกเลิก', 'ไม่มา'];
// Fixed identity mapping — each status always gets the same slot regardless of count/rank.
const STATUS_COLOR_MAP = {
  'นัดแล้ว': '--series-1',
  'ยืนยันแล้ว': '--series-2',
  'มาแล้ว': '--series-3',
  'ยกเลิก': '--series-4',
  'ไม่มา': '--series-5',
};

function buildInsightSummary(insights, overview) {
  const el = $('#insightSummary');
  const bullets = [];

  if (insights.popular_services.length) {
    const top = insights.popular_services[0];
    bullets.push(`บริการยอดนิยมที่สุดคือ <strong>${top.service_name}</strong> ทำไปแล้ว ${top.count} ครั้ง`);
  }
  if (insights.revenue_by_category.length) {
    const top = insights.revenue_by_category[0];
    bullets.push(`หมวดหมู่ที่ทำรายได้สูงสุดคือ <strong>${top.category_name}</strong> (${fmtCurrency(top.revenue)})`);
  }
  const cancelled = insights.appointment_status.find((s) => s.status === 'ยกเลิก');
  const noShow = insights.appointment_status.find((s) => s.status === 'ไม่มา');
  const totalAppts = insights.appointment_status.reduce((sum, s) => sum + s.count, 0);
  if (totalAppts > 0) {
    const lostCount = (cancelled?.count || 0) + (noShow?.count || 0);
    const lostRate = ((lostCount / totalAppts) * 100).toFixed(0);
    bullets.push(`อัตราการยกเลิก/ไม่มาตามนัดอยู่ที่ประมาณ ${lostRate}% ของนัดหมายทั้งหมด`);
  }
  if (overview) {
    bullets.push(`คนไข้ทั้งหมด ${overview.total_patients} คน ทำหัตถการสะสมแล้ว ${overview.total_treatments} ครั้ง`);
  }

  el.innerHTML = bullets.length
    ? `<ul>${bullets.map((b) => `<li>${b}</li>`).join('')}</ul>`
    : '<p class="empty-row">ยังไม่มีข้อมูลเพียงพอสำหรับสรุป insight</p>';
}

function buildPopularServicesChart(rows) {
  const ctx = $('#chartPopularServices');
  const color = css('--series-1');
  new Chart(ctx, {
    type: 'bar',
    data: {
      labels: rows.map((r) => r.service_name),
      datasets: [{
        label: 'จำนวนครั้งที่ทำ',
        data: rows.map((r) => r.count),
        backgroundColor: color,
        borderRadius: 4,
        maxBarThickness: 28,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { enabled: true },
        datalabels: {
          anchor: 'end',
          align: 'end',
          color: css('--text-primary'),
          font: { weight: '600' },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: css('--gridline') },
          ticks: { color: css('--text-muted'), precision: 0 },
        },
        y: {
          grid: { display: false },
          ticks: { color: css('--text-secondary') },
        },
      },
    },
  });
}

function buildRevenueCategoryChart(rows) {
  const ctx = $('#chartRevenueCategory');
  const categoryColorMap = {
    'โบท็อกซ์': '--series-1',
    'ฟิลเลอร์': '--series-2',
    'เลเซอร์': '--series-3',
    'ดูแลผิวหน้า': '--series-4',
  };
  const colors = rows.map((r) => css(categoryColorMap[r.category_name] || '--series-5'));

  new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: rows.map((r) => r.category_name),
      datasets: [{
        data: rows.map((r) => r.revenue),
        backgroundColor: colors,
        borderColor: css('--surface-1'),
        borderWidth: 2,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: css('--text-secondary'), padding: 16, font: { size: 12 } },
        },
        datalabels: {
          color: '#fff',
          font: { weight: '600', size: 11 },
          formatter: (value, ctx) => {
            const total = ctx.chart.data.datasets[0].data.reduce((a, b) => a + b, 0);
            const pct = total ? ((value / total) * 100).toFixed(0) : 0;
            return `${pct}%`;
          },
        },
      },
    },
  });
}

function buildAppointmentStatusChart(rows) {
  const ctx = $('#chartApptStatus');
  const rowsMap = Object.fromEntries(rows.map((r) => [r.status, r.count]));
  const orderedLabels = STATUS_ORDER.filter((s) => rowsMap[s] !== undefined);
  const data = orderedLabels.map((s) => rowsMap[s]);
  const colors = orderedLabels.map((s) => css(STATUS_COLOR_MAP[s] || '--series-1'));

  new Chart(ctx, {
    type: 'bar',
    data: {
      labels: orderedLabels,
      datasets: [{
        label: 'จำนวนนัดหมาย',
        data,
        backgroundColor: colors,
        borderRadius: 4,
        maxBarThickness: 48,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        datalabels: {
          anchor: 'end',
          align: 'end',
          color: css('--text-primary'),
          font: { weight: '600' },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: css('--text-secondary') },
        },
        y: {
          beginAtZero: true,
          grid: { color: css('--gridline') },
          ticks: { color: css('--text-muted'), precision: 0 },
        },
      },
    },
  });
}

async function loadInsights(overview) {
  try {
    const insights = await fetchJSON('/api/insights');
    buildInsightSummary(insights, overview);
    if (insights.popular_services.length) buildPopularServicesChart(insights.popular_services);
    if (insights.revenue_by_category.length) buildRevenueCategoryChart(insights.revenue_by_category);
    if (insights.appointment_status.length) buildAppointmentStatusChart(insights.appointment_status);
  } catch (err) {
    console.error(err);
    $('#insightSummary').innerHTML = '<p class="empty-row">โหลดข้อมูล insight ไม่สำเร็จ</p>';
  }
}

// ===================== Init =====================
(async function init() {
  const overview = await fetchJSON('/api/overview').catch(() => null);
  if (overview) {
    $('#statPatients').textContent = overview.total_patients.toLocaleString('th-TH');
    $('#statApptsToday').textContent = overview.appointments_today.toLocaleString('th-TH');
    $('#statUpcoming').textContent = overview.upcoming_appointments.toLocaleString('th-TH');
    $('#statTreatments').textContent = overview.total_treatments.toLocaleString('th-TH');
    $('#statRevenue').textContent = fmtCurrency(overview.total_revenue);
  }
  loadPatients();
  loadTreatments();
  loadInsights(overview);
})();
