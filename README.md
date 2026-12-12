# ระบบรับสมัครนิสิต หลักสูตรพุทธจิตวิทยา มจร

หน้าเว็บใบสมัครเข้าศึกษาระดับบัณฑิตศึกษา (ป.โท / ป.เอก) สาขาวิชาพุทธจิตวิทยา มหาวิทยาลัยมหาจุฬาลงกรณราชวิทยาลัย

```
ผู้สมัคร ──► หน้าเว็บ (GitHub Pages: index.html)
                │  POST JSON + ไฟล์แนบ (base64)
                ▼
         Google Apps Script (apps-script/Code.gs)
           ├─ ออกเลขประจำตัวสอบ  M70-001 (ป.โท) / D70-001 (ป.เอก)
           ├─ บันทึก 1 แถว ลงชีต "ระบบสมัครเรียน_พุทธจิตวิทยา" (128 คอลัมน์ตามหัวตารางเดิม)
           ├─ เก็บรูปถ่าย/เอกสาร ลงโฟลเดอร์ Drive "ไฟล์แนบผู้สมัคร/<เลขประจำตัวสอบ ชื่อ>"
           └─ ส่งอีเมลยืนยันพร้อมเลขประจำตัวสอบให้ผู้สมัคร
```

ข้อมูลผู้สมัครอยู่ใน Google Sheet / Drive ของหลักสูตรเท่านั้น **repo นี้ไม่มีข้อมูลส่วนบุคคล** จึงเปิดเป็น Public ได้

## ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `index.html` | ฟอร์มใบสมัคร (สร้างจากสคีมาใน `<script>`, บันทึกร่างอัตโนมัติในเครื่องผู้สมัคร, ตรวจช่องบังคับ, หน้าสรุปพิมพ์เป็น PDF ได้) |
| `config.js` | **ตั้งค่าที่ต้องแก้**: URL ของ Apps Script, ปีการศึกษา, ตัวเลือกหลักสูตร, เปิด/ปิดรับสมัคร |
| `apps-script/Code.gs` | ส่วนหลังบ้าน — วางใน Apps Script ที่ผูกกับชีต |
| `fonts/` | ฟอนต์ Sarabun (ไม่พึ่ง CDN) |
| `.github/workflows/pages.yml` | deploy ขึ้น GitHub Pages อัตโนมัติเมื่อ push เข้า `main` |

## ติดตั้ง (ทำครั้งเดียว)

### 1. Apps Script (หลังบ้าน)

1. เปิด Google Sheet **ระบบสมัครเรียน_พุทธจิตวิทยา** → เมนู **ส่วนขยาย → Apps Script**
2. ลบโค้ดเดิมใน `Code.gs` แล้ววางเนื้อหาจาก [`apps-script/Code.gs`](apps-script/Code.gs) → บันทึก
   (ถ้ามีไฟล์ HTML เดิม เช่น `Index.html` ลบทิ้งได้ — หน้าเว็บย้ายมาอยู่ GitHub แล้ว)
3. แก้ `CONFIG.ACADEMIC_YEAR` ให้ตรงปีที่รับสมัคร และใส่ `NOTIFY_EMAIL` ถ้าต้องการให้แจ้งเจ้าหน้าที่
4. เลือกฟังก์ชัน **`setup`** → กด **Run** → อนุญาตสิทธิ์ (Sheets, Drive, Gmail)
   ดู Execution log ต้องขึ้น "หัวตารางตรงทั้ง 128 คอลัมน์"
5. **Deploy → New deployment** → ประเภท **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone** ← สำคัญ ถ้าเลือก "Anyone within mcu.ac.th" ผู้สมัครภายนอกจะส่งใบสมัครไม่ได้
6. คัดลอก URL ที่ลงท้าย `/exec`
   - ทดสอบ: เปิด URL นั้นในหน้าต่างไม่ระบุตัวตน ต้องเห็น `{"ok":true,"service":"mcu-budpsych-apply",...}`

> แก้โค้ด Apps Script ภายหลัง: Deploy → **Manage deployments** → ✏️ → Version: **New version** (URL เดิมใช้ต่อได้)

### 2. หน้าเว็บ (GitHub Pages)

1. แก้ `config.js` → ใส่ URL จากข้อ 1.6 ใน `APPS_SCRIPT_URL` → commit เข้า `main`
2. GitHub → **Settings → General → Danger Zone → Change visibility → Public**
   (GitHub Pages ของ repo Private ต้องใช้แผนเสียเงิน — repo นี้ไม่มีข้อมูลส่วนบุคคล เปิด Public ได้)
3. **Settings → Pages → Source: GitHub Actions**
4. แท็บ **Actions** → "Deploy to GitHub Pages" → Run workflow (ครั้งต่อไปจะรันเองเมื่อ push)
5. ลิงก์สมัคร: `https://humaiteam-collab.github.io/mcu-budpsych-apply/`

## งานประจำปี

- เปลี่ยน `ACADEMIC_YEAR` ทั้งใน `config.js` และ `Code.gs` → เลขประจำตัวสอบนับใหม่จาก 001 อัตโนมัติ (นับแยกตามปี/ระดับ ใน Script Properties)
- ปิดรับสมัคร: `OPEN: false` ใน `config.js`

## หมายเหตุด้านความปลอดภัย

- URL ของ Apps Script เป็นสาธารณะโดยธรรมชาติ (ใครก็ POST ได้) — มี honeypot กันบอท, ตรวจช่องบังคับ, จำกัดจำนวน/ขนาดไฟล์, กัน formula injection ในชีต
- ไฟล์แนบเก็บในโฟลเดอร์ที่สืบสิทธิ์จากโฟลเดอร์ของชีต (เฉพาะเจ้าของและผู้ที่แชร์ให้) ไม่เปิดสาธารณะ
- เลขบัตร/เบอร์โทรถูกบันทึกเป็นข้อความ (ไม่ตัด 0 นำหน้า)
