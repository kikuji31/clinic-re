require('dotenv').config();
const express = require('express');
const path = require('path');
const { Pool } = require('pg');

const app = express();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// ---------- Overview stats ----------
app.get('/api/overview', async (req, res) => {
  try {
    const [patients, apptsToday, revenue, treatments, upcoming] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS count FROM patients'),
      pool.query(
        `SELECT COUNT(*)::int AS count FROM appointments
         WHERE appointment_date::date = CURRENT_DATE`
      ),
      pool.query(
        `SELECT COALESCE(SUM(amount), 0)::float AS total FROM payments
         WHERE payment_status = 'ชำระแล้ว'`
      ),
      pool.query('SELECT COUNT(*)::int AS count FROM treatment_records'),
      pool.query(
        `SELECT COUNT(*)::int AS count FROM appointments
         WHERE appointment_date >= CURRENT_DATE AND status NOT IN ('ยกเลิก', 'ไม่มา')`
      ),
    ]);
    res.json({
      total_patients: patients.rows[0].count,
      appointments_today: apptsToday.rows[0].count,
      total_revenue: revenue.rows[0].total,
      total_treatments: treatments.rows[0].count,
      upcoming_appointments: upcoming.rows[0].count,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load overview stats' });
  }
});

// ---------- Patients list + search ----------
app.get('/api/patients', async (req, res) => {
  const search = (req.query.search || '').trim();
  try {
    let result;
    if (search) {
      result = await pool.query(
        `SELECT patient_id, hn_code, first_name, last_name, nickname, gender,
                date_of_birth, phone, registered_date
         FROM patients
         WHERE hn_code ILIKE $1 OR first_name ILIKE $1 OR last_name ILIKE $1
            OR nickname ILIKE $1 OR phone ILIKE $1
         ORDER BY patient_id`,
        [`%${search}%`]
      );
    } else {
      result = await pool.query(
        `SELECT patient_id, hn_code, first_name, last_name, nickname, gender,
                date_of_birth, phone, registered_date
         FROM patients ORDER BY patient_id`
      );
    }
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load patients' });
  }
});

// ---------- Patient detail (profile + appointments + treatments + payments) ----------
app.get('/api/patients/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const patient = await pool.query('SELECT * FROM patients WHERE patient_id = $1', [id]);
    if (patient.rows.length === 0) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const appointments = await pool.query(
      `SELECT a.appointment_id, a.appointment_date, a.status, a.notes,
              s.service_name, st.first_name AS staff_first_name, st.last_name AS staff_last_name
       FROM appointments a
       JOIN services s ON s.service_id = a.service_id
       LEFT JOIN staff st ON st.staff_id = a.staff_id
       WHERE a.patient_id = $1
       ORDER BY a.appointment_date DESC`,
      [id]
    );

    const treatments = await pool.query(
      `SELECT tr.record_id, tr.treatment_date, tr.details, tr.result_notes,
              tr.side_effects, tr.next_appointment_recommendation,
              s.service_name, st.first_name AS staff_first_name, st.last_name AS staff_last_name
       FROM treatment_records tr
       JOIN services s ON s.service_id = tr.service_id
       LEFT JOIN staff st ON st.staff_id = tr.staff_id
       WHERE tr.patient_id = $1
       ORDER BY tr.treatment_date DESC`,
      [id]
    );

    const payments = await pool.query(
      `SELECT p.payment_id, p.amount, p.payment_method, p.payment_date, p.payment_status,
              tr.record_id, s.service_name
       FROM payments p
       JOIN treatment_records tr ON tr.record_id = p.record_id
       JOIN services s ON s.service_id = tr.service_id
       WHERE tr.patient_id = $1
       ORDER BY p.payment_date DESC`,
      [id]
    );

    res.json({
      patient: patient.rows[0],
      appointments: appointments.rows,
      treatments: treatments.rows,
      payments: payments.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load patient detail' });
  }
});

// ---------- Treatment history (doctor view) ----------
app.get('/api/treatments', async (req, res) => {
  const search = (req.query.search || '').trim();
  try {
    let result;
    const baseQuery = `
      SELECT tr.record_id, tr.treatment_date, tr.details, tr.result_notes, tr.side_effects,
             tr.next_appointment_recommendation,
             p.patient_id, p.hn_code, p.first_name AS patient_first_name, p.last_name AS patient_last_name,
             s.service_name, st.first_name AS staff_first_name, st.last_name AS staff_last_name
      FROM treatment_records tr
      JOIN patients p ON p.patient_id = tr.patient_id
      JOIN services s ON s.service_id = tr.service_id
      LEFT JOIN staff st ON st.staff_id = tr.staff_id
    `;
    if (search) {
      result = await pool.query(
        `${baseQuery}
         WHERE p.hn_code ILIKE $1 OR p.first_name ILIKE $1 OR p.last_name ILIKE $1
            OR s.service_name ILIKE $1
         ORDER BY tr.treatment_date DESC`,
        [`%${search}%`]
      );
    } else {
      result = await pool.query(`${baseQuery} ORDER BY tr.treatment_date DESC`);
    }
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load treatment records' });
  }
});

// ---------- Insights ----------
app.get('/api/insights', async (req, res) => {
  try {
    const [popularServices, revenueByCategory, appointmentStatus] = await Promise.all([
      pool.query(
        `SELECT s.service_name, COUNT(tr.record_id)::int AS count
         FROM treatment_records tr
         JOIN services s ON s.service_id = tr.service_id
         GROUP BY s.service_name
         ORDER BY count DESC
         LIMIT 5`
      ),
      pool.query(
        `SELECT sc.category_name, COALESCE(SUM(p.amount), 0)::float AS revenue
         FROM payments p
         JOIN treatment_records tr ON tr.record_id = p.record_id
         JOIN services s ON s.service_id = tr.service_id
         JOIN service_categories sc ON sc.category_id = s.category_id
         WHERE p.payment_status = 'ชำระแล้ว'
         GROUP BY sc.category_name
         ORDER BY revenue DESC`
      ),
      pool.query(
        `SELECT status, COUNT(*)::int AS count
         FROM appointments
         GROUP BY status`
      ),
    ]);

    res.json({
      popular_services: popularServices.rows,
      revenue_by_category: revenueByCategory.rows,
      appointment_status: appointmentStatus.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load insights' });
  }
});

module.exports = app;
