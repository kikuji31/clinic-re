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

// Preview of the next HN code (informational only — the real one is
// assigned atomically inside the transaction when the form is submitted).
app.get('/api/next-hn', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 'HN' || LPAD((COALESCE(MAX(SUBSTRING(hn_code FROM 3)::int), 0) + 1)::text, 5, '0') AS next_hn
       FROM patients`
    );
    res.json({ next_hn: result.rows[0].next_hn });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to compute next HN code' });
  }
});

// Create a new patient record.
app.post('/api/patients', async (req, res) => {
  const {
    first_name,
    last_name,
    nickname,
    gender,
    date_of_birth,
    phone,
    email,
    address,
    id_card_number,
    allergy_history,
    underlying_disease,
    emergency_contact_name,
    emergency_contact_phone,
    notes,
  } = req.body;

  if (!first_name || !last_name || !phone) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อ, นามสกุล และเบอร์โทรให้ครบถ้วน' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize HN generation across concurrent submissions.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('patients_hn_seq'))");

    const nextHnResult = await client.query(
      `SELECT COALESCE(MAX(SUBSTRING(hn_code FROM 3)::int), 0) + 1 AS next FROM patients`
    );
    const hnCode = 'HN' + String(nextHnResult.rows[0].next).padStart(5, '0');

    const insertResult = await client.query(
      `INSERT INTO patients (
         hn_code, first_name, last_name, nickname, gender, date_of_birth,
         phone, email, address, id_card_number, allergy_history,
         underlying_disease, emergency_contact_name, emergency_contact_phone, notes
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING *`,
      [
        hnCode,
        first_name,
        last_name,
        nickname || null,
        gender || null,
        date_of_birth || null,
        phone,
        email || null,
        address || null,
        id_card_number || null,
        allergy_history || null,
        underlying_disease || null,
        emergency_contact_name || null,
        emergency_contact_phone || null,
        notes || null,
      ]
    );

    await client.query('COMMIT');
    res.status(201).json({ patient: insertResult.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' });
  } finally {
    client.release();
  }
});

module.exports = app;
