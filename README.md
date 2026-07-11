# Clinic

ระบบสำหรับคลินิกเสริมความงาม ประกอบด้วย 2 เว็บแอปที่เชื่อมฐานข้อมูล PostgreSQL (Neon) ตัวเดียวกัน

- **`clinic_dashboard/`** — Dashboard สำหรับเซลล์และคุณหมอ ดูรายชื่อคนไข้ ประวัติการรักษา และ Insights ([README](clinic_dashboard/README.md))
- **`frontstore/`** — หน้าเว็บสำหรับคีย์ข้อมูลคนไข้ใหม่เข้าสู่ระบบ

## การรัน (local)

แต่ละโปรเจกต์รันแยกกัน ต้องสร้างไฟล์ `.env` ของตัวเองก่อน (ไม่ได้ถูก commit ขึ้น git):

```bash
# .env (ใส่ไว้ในแต่ละโฟลเดอร์ clinic_dashboard/ และ frontstore/)
DATABASE_URL=postgresql://<user>:<password>@<host>/<db>?sslmode=require&channel_binding=require
PORT=3000   # clinic_dashboard ใช้ 3000, frontstore ใช้ 3001
```

```bash
cd clinic_dashboard && npm install && npm start   # http://localhost:3000
cd frontstore && npm install && npm start         # http://localhost:3001
```

## การ deploy บน Vercel

Repo นี้มี 2 โปรเจกต์แยกกัน ต้องสร้าง **2 Vercel projects** จาก repo เดียวกันนี้ โดยตั้ง
**Root Directory** ต่างกัน:

- โปรเจกต์แรก: Root Directory = `clinic_dashboard`
- โปรเจกต์สอง: Root Directory = `frontstore`

และเพิ่ม Environment Variable `DATABASE_URL` ในแต่ละ Vercel project (ค่าเดียวกับ `.env` ตอนรัน local)
