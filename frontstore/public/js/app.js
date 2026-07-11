const $ = (sel) => document.querySelector(sel);

async function fetchJSON(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// ===================== HN preview =====================
async function loadHnPreview() {
  try {
    const data = await fetchJSON('/api/next-hn');
    $('#hnPreview').textContent = data.next_hn;
  } catch (err) {
    console.error(err);
    $('#hnPreview').textContent = 'ไม่สามารถโหลดได้';
  }
}

// ===================== Scroll to top =====================
const scrollTopBtn = $('#scrollTopBtn');
window.addEventListener('scroll', () => {
  scrollTopBtn.classList.toggle('visible', window.scrollY > 400);
});
scrollTopBtn.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// ===================== Form submit =====================
const form = $('#patientForm');
const formMessage = $('#formMessage');
const submitBtn = $('#submitBtn');

function showMessage(type, text) {
  formMessage.className = `form-message ${type}`;
  formMessage.textContent = text;
}

function clearMessage() {
  formMessage.className = 'form-message';
  formMessage.textContent = '';
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearMessage();

  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());

  submitBtn.disabled = true;
  submitBtn.textContent = 'กำลังบันทึก...';

  try {
    const data = await fetchJSON('/api/patients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    showMessage('success', `บันทึกข้อมูลสำเร็จ! คนไข้ใหม่ได้รับรหัส ${data.patient.hn_code}`);
    form.reset();
    loadHnPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    showMessage('error', err.message || 'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'บันทึกข้อมูลคนไข้';
  }
});

$('#resetBtn').addEventListener('click', () => {
  form.reset();
  clearMessage();
});

// ===================== Init =====================
loadHnPreview();
