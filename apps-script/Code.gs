/**
 * ระบบรับสมัครนิสิต หลักสูตรพุทธจิตวิทยา มจร — ส่วนหลังบ้าน (Google Apps Script)
 *
 * หน้าที่: รับข้อมูลใบสมัครจากหน้าเว็บบน GitHub Pages (POST JSON) →
 *          ออกเลขประจำตัวสอบ → เก็บไฟล์แนบลง Google Drive → บันทึก 1 แถวลง Google Sheet
 *
 * ติดตั้ง: เปิด Google Sheet "ระบบสมัครเรียน_พุทธจิตวิทยา" → ส่วนขยาย → Apps Script
 *          วางไฟล์นี้แทน Code.gs เดิม → Deploy → New deployment → Web app
 *          Execute as: Me  |  Who has access: Anyone   (ต้องเป็น "Anyone" ไม่ใช่ "Anyone within mcu.ac.th")
 *          ดูขั้นตอนเต็มใน README.md
 *
 * สคริปต์นี้ต้อง "ผูกกับชีต" (เปิดจากเมนูส่วนขยายของชีต) จึงไม่ต้องใส่ ID ใด ๆ ในโค้ด
 */

// ─────────────────────────── ตั้งค่า ───────────────────────────
var CONFIG = {
  SHEET_NAME: 'ชีต1',                 // ชื่อแท็บที่เก็บใบสมัคร (สร้างให้อัตโนมัติถ้าไม่มี)
  ATTACH_FOLDER_NAME: 'ไฟล์แนบผู้สมัคร', // โฟลเดอร์ย่อยเก็บไฟล์แนบ (สร้างในโฟลเดอร์เดียวกับชีต)
  ACADEMIC_YEAR: '2570',              // ปีการศึกษาที่รับสมัคร (ใช้ทำเลขประจำตัวสอบ) — แก้ทุกปี
  ID_PREFIX: { 'ปริญญาโท': 'M', 'ปริญญาเอก': 'D' }, // ตัวอักษรนำหน้าเลขประจำตัวสอบตามระดับ
  SEND_CONFIRMATION_EMAIL: true,      // ส่งอีเมลยืนยันพร้อมเลขประจำตัวสอบให้ผู้สมัคร
  NOTIFY_EMAIL: '',                   // อีเมลเจ้าหน้าที่ที่ต้องการให้แจ้งเตือนทุกครั้งที่มีผู้สมัคร (เว้นว่าง = ไม่แจ้ง)
  MAX_FILE_BYTES: 10 * 1024 * 1024,   // ขนาดไฟล์แนบสูงสุดต่อไฟล์
  MAX_FILES: 10
};

// ──────────────── ลำดับคอลัมน์ (ต้องตรงกับหัวตารางในชีต) ────────────────
// [key ที่หน้าเว็บส่งมา, หัวคอลัมน์ในชีต]
var COLUMNS = [
  ['timestamp', 'วันเวลาที่บันทึก (Timestamp)'],
  ['applicantId', 'เลขประจำตัวสอบ (Applicant ID)'],
  ['appType', 'แบบการสมัคร (Application Type)'],
  ['prefixTh', 'คำนำหน้า (TH)'],
  ['firstNameTh', 'ชื่อ (TH)'],
  ['lastNameTh', 'ฉายา/นามสกุล (TH)'],
  ['prefixEn', 'คำนำหน้า (EN)'],
  ['firstNameEn', 'First Name (EN)'],
  ['buddhistNameEn', 'Buddhist Name (EN)'],
  ['lastNameEn', 'Surname (EN)'],
  ['abbotTemple', 'เจ้าอาวาส/วัด (Abbot/Temple)'],
  ['idNumber', 'เลขบัตรประชาชน/หนังสือเดินทาง (ID/Passport)'],
  ['bloodType', 'หมู่เลือด (Blood Type)'],
  ['dobDay', 'วันเกิด (DOB)'],
  ['dobMonth', 'เดือน (Month)'],
  ['dobYear', 'พ.ศ. (Year)'],
  ['ethnicity', 'เชื้อชาติ (Ethnicity)'],
  ['nationality', 'สัญชาติ (Nationality)'],
  ['birthProvince', 'สถานที่เกิดจังหวัด (Birthplace Province)'],
  ['religion', 'ศาสนา (Religion)'],
  ['occupation', 'อาชีพ (Occupation)'],
  ['height', 'ส่วนสูง (Height cm)'],
  ['weight', 'น้ำหนัก (Weight kg)'],
  ['ordDay', 'บรรพชา/อุปสมบท วันที่ (Ordination Date)'],
  ['ordMonth', 'เดือน (Month)'],
  ['ordYear', 'พ.ศ. (Year)'],
  ['age', 'อายุ (Age)'],
  ['vassa', 'พรรษา (Vassa)'],
  ['sect', 'นิกาย (Sect)'],
  ['fatherName', 'บิดาชื่อ (Father Name)'],
  ['fatherSurname', 'นามสกุล (Father Surname)'],
  ['fatherOccupation', 'อาชีพ (Occupation)'],
  ['fatherIncome', 'รายได้/เดือน (Income/Mo)'],
  ['fatherStatus', 'สถานภาพบิดา (Father Status)'],
  ['motherName', 'มารดาชื่อ (Mother Name)'],
  ['motherSurname', 'นามสกุล (Mother Surname)'],
  ['motherOccupation', 'อาชีพ (Occupation)'],
  ['motherIncome', 'รายได้/เดือน (Income/Mo)'],
  ['motherStatus', 'สถานภาพมารดา (Mother Status)'],
  ['parentsStatus', 'สถานภาพพ่อแม่ (Parents Marriage Status)'],
  ['siblingsCount', 'จำนวนพี่น้อง (Siblings Count)'],
  ['childNo', 'เป็นลูกคนที่ (Child No)'],
  ['siblingsStudying', 'พี่น้องกำลังศึกษาอยู่ (Siblings Studying)'],
  ['talents', 'ความถนัด/สนใจพิเศษ (Talents/Interests)'],
  ['disability', 'ความพิการ (Disability Status)'],
  ['reg_no', 'ทะเบียนบ้าน: บ้านเลขที่'],
  ['reg_moo', 'หมู่ที่'],
  ['reg_village', 'วัด/หมู่บ้าน'],
  ['reg_soi', 'ซอย'],
  ['reg_road', 'ถนน'],
  ['reg_subdistrict', 'ตำบล/แขวง'],
  ['reg_district', 'อำเภอ/เขต'],
  ['reg_province', 'จังหวัด'],
  ['reg_zip', 'รหัสไปรษณีย์'],
  ['reg_phone', 'โทรศัพท์'],
  ['reg_fax', 'แฟกซ์'],
  ['reg_email', 'E-mail'],
  ['cur_no', 'ที่อยู่ปัจจุบัน: บ้านเลขที่'],
  ['cur_moo', 'หมู่ที่'],
  ['cur_village', 'วัด/หมู่บ้าน'],
  ['cur_soi', 'ซอย'],
  ['cur_road', 'ถนน'],
  ['cur_subdistrict', 'ตำบล/แขวง'],
  ['cur_district', 'อำเภอ/เขต'],
  ['cur_province', 'จังหวัด'],
  ['cur_zip', 'รหัสไปรษณีย์'],
  ['cur_phone', 'โทรศัพท์'],
  ['cur_fax', 'แฟกซ์'],
  ['cur_email', 'E-mail'],
  ['ref_name', 'บุคคลอ้างอิง: ชื่อ-นามสกุล'],
  ['ref_relation', 'ความสัมพันธ์'],
  ['ref_income', 'รายได้ต่อปี'],
  ['ref_occupation', 'อาชีพ'],
  ['ref_age', 'อายุ'],
  ['ref_no', 'บ้านเลขที่'],
  ['ref_moo', 'หมู่ที่'],
  ['ref_village', 'วัด/หมู่บ้าน'],
  ['ref_soi', 'ซอย'],
  ['ref_road', 'ถนน'],
  ['ref_subdistrict', 'ตำบล/แขวง'],
  ['ref_district', 'อำเภอ/เขต'],
  ['ref_province', 'จังหวัด'],
  ['ref_zip', 'รหัสไปรษณีย์'],
  ['ref_phone', 'โทรศัพท์'],
  ['ref_fax', 'แฟกซ์'],
  ['ref_email', 'E-mail'],
  ['edu_degree', 'ประวัติการศึกษา: วุฒิที่ใช้สมัคร'],
  ['edu_faculty', 'คณะ'],
  ['edu_department', 'ภาควิชา'],
  ['edu_major', 'สาขาวิชา'],
  ['edu_institution', 'สถาบันการศึกษา'],
  ['edu_gradDay', 'จบเมื่อ วันที่'],
  ['edu_gradMonth', 'เดือน'],
  ['edu_gradYear', 'พ.ศ.'],
  ['edu_docNo', 'เลขที่เอกสาร'],
  ['edu_address', 'ที่อยู่สถาบัน'],
  ['edu_road', 'ถนน'],
  ['edu_subdistrict', 'ตำบล/แขวง'],
  ['edu_district', 'อำเภอ/เขต'],
  ['edu_province', 'จังหวัด'],
  ['edu_zip', 'รหัสไปรษณีย์'],
  ['edu_phone', 'โทรศัพท์'],
  ['edu_fax', 'แฟกซ์'],
  ['edu_gpa', 'เกรดเฉลี่ย (GPA)'],
  ['edu_cgpa', 'เกรดเฉลี่ยสะสม (CGPA)'],
  ['edu_credits', 'หน่วยกิตสะสม (Credits)'],
  ['dham_level', 'ธรรมศึกษา: ชั้น'],
  ['dham_year', 'พ.ศ.'],
  ['dham_school', 'สำนักเรียน/คณะจังหวัด'],
  ['dham_docNo', 'เลขที่เอกสาร'],
  ['dham_affil', 'สังกัด'],
  ['dham_subdistrict', 'ตำบล/แขวง'],
  ['dham_district', 'อำเภอ/เขต'],
  ['dham_province', 'จังหวัด'],
  ['dham_zip', 'รหัสไปรษณีย์'],
  ['pali_level', 'บาลี: เปรียญธรรม'],
  ['pali_year', 'ประโยค พ.ศ.'],
  ['pali_school', 'สำนักเรียน/คณะจังหวัด'],
  ['pali_docNo', 'เลขที่เอกสาร'],
  ['pali_affil', 'สังกัด'],
  ['pali_subdistrict', 'ตำบล/แขวง'],
  ['pali_district', 'อำเภอ/เขต'],
  ['pali_province', 'จังหวัด'],
  ['pali_zip', 'รหัสไปรษณีย์'],
  ['newsSource', 'แหล่งข่าวสารที่ได้รับ (News Source)'],
  ['declaration', 'คำรับรอง (Declaration)'],
  ['photoLink', 'ลิงก์รูปถ่าย (Photo Link)'],
  ['docLink', 'ลิงก์เอกสารแนบ (Document Link)']
];

var REQUIRED = ['appType', 'prefixTh', 'firstNameTh', 'lastNameTh', 'idNumber',
  'dobDay', 'dobMonth', 'dobYear', 'cur_phone', 'cur_email', 'edu_degree', 'edu_institution', 'declaration'];

// ─────────────────────────── Web app ───────────────────────────

/** GET: ใช้ทดสอบว่า deploy แล้วทำงาน (หน้าเว็บเรียกเพื่อเช็กสถานะ) */
function doGet() {
  return json_({ ok: true, service: 'mcu-budpsych-apply', year: CONFIG.ACADEMIC_YEAR });
}

/** POST: รับใบสมัคร (body เป็น JSON ส่งแบบ text/plain เพื่อเลี่ยง CORS preflight) */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var f = payload.fields || {};

    // กันบอท: ช่อง honeypot ต้องว่าง
    if (payload.website) return json_({ ok: false, error: 'rejected' });

    var missing = REQUIRED.filter(function (k) { return !String(f[k] || '').trim(); });
    if (missing.length) return json_({ ok: false, error: 'กรอกข้อมูลไม่ครบ: ' + missing.join(', ') });
    if (!/^\S+@\S+\.\S+$/.test(String(f.cur_email))) return json_({ ok: false, error: 'อีเมลไม่ถูกต้อง' });

    var files = Array.isArray(payload.files) ? payload.files : [];
    if (files.length > CONFIG.MAX_FILES) return json_({ ok: false, error: 'แนบไฟล์ได้ไม่เกิน ' + CONFIG.MAX_FILES + ' ไฟล์' });

    lock.waitLock(30000);
    var sheet = getSheet_();
    var applicantId = nextApplicantId_(String(f.appType));

    // ไฟล์แนบ → โฟลเดอร์ย่อยของผู้สมัคร (สิทธิ์เข้าถึงตามโฟลเดอร์แม่ คือเฉพาะเจ้าของ/ผู้ที่แชร์ไว้)
    var photoLink = '', docLink = '';
    if (files.length) {
      var folder = getAttachRoot_().createFolder(applicantId + ' ' + f.firstNameTh + ' ' + f.lastNameTh);
      files.forEach(function (file) {
        var bytes = Utilities.base64Decode(String(file.data || ''));
        if (bytes.length > CONFIG.MAX_FILE_BYTES) throw new Error('ไฟล์ ' + file.name + ' ใหญ่เกินกำหนด');
        var name = (file.kind === 'photo' ? 'รูปถ่าย_' : '') + String(file.name || 'file').replace(/[\\\/]/g, '_');
        var saved = folder.createFile(Utilities.newBlob(bytes, file.mime || 'application/octet-stream', name));
        if (file.kind === 'photo' && !photoLink) photoLink = saved.getUrl();
      });
      docLink = folder.getUrl();
    }

    f.timestamp = new Date();
    f.applicantId = applicantId;
    f.photoLink = photoLink;
    f.docLink = docLink;

    // ใส่ ' นำหน้าค่าที่เป็นตัวเลขล้วน (เลขบัตร, เบอร์โทร, รหัสไปรษณีย์) ไม่ให้ Sheets ตัด 0 นำหน้า
    var row = COLUMNS.map(function (c) {
      var v = f[c[0]];
      if (v === undefined || v === null) return '';
      if (v instanceof Date) return v;
      v = String(v).trim();
      if (/^[=+\-@]/.test(v)) v = "'" + v;          // กันสูตรแปลกปลอม (formula injection)
      else if (/^0\d+$/.test(v) || /^\d{9,}$/.test(v)) v = "'" + v;
      return v;
    });
    sheet.appendRow(row);
    SpreadsheetApp.flush();
    lock.releaseLock();

    notify_(f);
    return json_({ ok: true, applicantId: applicantId });
  } catch (err) {
    try { lock.releaseLock(); } catch (ignore) {}
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

// ─────────────────────────── ตัวช่วย ───────────────────────────

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME) || ss.insertSheet(CONFIG.SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(COLUMNS.map(function (c) { return c[1]; }));
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getAttachRoot_() {
  var ssFile = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId());
  var parents = ssFile.getParents();
  var parent = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  var it = parent.getFoldersByName(CONFIG.ATTACH_FOLDER_NAME);
  return it.hasNext() ? it.next() : parent.createFolder(CONFIG.ATTACH_FOLDER_NAME);
}

/** เลขประจำตัวสอบ เช่น M70-001 (ป.โท) / D70-001 (ป.เอก) — นับต่อเนื่องแยกตามระดับและปี */
function nextApplicantId_(appType) {
  var level = appType.indexOf('เอก') >= 0 ? 'ปริญญาเอก' : 'ปริญญาโท';
  var prefix = CONFIG.ID_PREFIX[level] + CONFIG.ACADEMIC_YEAR.slice(-2);
  var props = PropertiesService.getScriptProperties();
  var key = 'seq_' + prefix;
  var n = Number(props.getProperty(key) || 0) + 1;
  props.setProperty(key, String(n));
  return prefix + '-' + ('00' + n).slice(-3);
}

function notify_(f) {
  var name = f.prefixTh + f.firstNameTh + ' ' + f.lastNameTh;
  try {
    if (CONFIG.SEND_CONFIRMATION_EMAIL && f.cur_email) {
      MailApp.sendEmail({
        to: String(f.cur_email),
        subject: 'ยืนยันการสมัคร หลักสูตรพุทธจิตวิทยา มจร — เลขประจำตัวสอบ ' + f.applicantId,
        body: 'เรียน ' + name + '\n\n' +
          'ระบบได้รับใบสมัครของท่านเรียบร้อยแล้ว\n' +
          'เลขประจำตัวสอบ: ' + f.applicantId + '\n' +
          'แบบการสมัคร: ' + f.appType + '\n\n' +
          'โปรดเก็บเลขนี้ไว้สำหรับติดต่อหลักสูตรและตรวจสอบรายชื่อผู้มีสิทธิ์สอบ\n\n' +
          'หลักสูตรพุทธจิตวิทยา บัณฑิตวิทยาลัย มหาวิทยาลัยมหาจุฬาลงกรณราชวิทยาลัย'
      });
    }
    if (CONFIG.NOTIFY_EMAIL) {
      MailApp.sendEmail(CONFIG.NOTIFY_EMAIL, 'มีผู้สมัครใหม่: ' + f.applicantId + ' ' + name,
        'แบบการสมัคร: ' + f.appType + '\nโทร: ' + f.cur_phone + '\nอีเมล: ' + f.cur_email +
        '\nไฟล์แนบ: ' + (f.docLink || '-') + '\n\nดูทั้งหมดในชีต: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl());
    }
  } catch (err) {
    console.warn('ส่งอีเมลไม่สำเร็จ: ' + err); // ไม่ให้การส่งอีเมลล้มทำให้ใบสมัครล้มตาม (บันทึกลงชีตแล้ว)
  }
}

/** รันครั้งเดียวจากหน้า Apps Script เพื่อขอสิทธิ์ (Sheets, Drive, Mail) และตรวจหัวตาราง */
function setup() {
  var sheet = getSheet_();
  var header = sheet.getRange(1, 1, 1, COLUMNS.length).getValues()[0];
  var diff = [];
  COLUMNS.forEach(function (c, i) { if (String(header[i]) !== c[1]) diff.push((i + 1) + ': "' + header[i] + '" ≠ "' + c[1] + '"'); });
  getAttachRoot_();
  Logger.log(diff.length ? 'หัวตารางไม่ตรง:\n' + diff.join('\n') : 'หัวตารางตรงทั้ง ' + COLUMNS.length + ' คอลัมน์ — พร้อมใช้งาน');
}
