/*************************************************************
 *  MCU – Buddhist Psychology Graduate Admission
 *  Google Apps Script backend  (Google Sheets + Google Drive)
 *  ระบบรับสมัครนิสิต — สคริปต์ฝั่งเซิร์ฟเวอร์
 *
 *  หน้าใบสมัครอยู่บน GitHub Pages (index.html ใน repo นี้)
 *  สคริปต์นี้ทำหน้าที่เป็น API: รับใบสมัคร → บันทึกชีต + Drive
 *
 *  วิธีใช้ / How to use  →  ดูไฟล์ README.md
 *************************************************************/

/* ====================== ตั้งค่า / SETTINGS ====================== */
// รหัสแอดมิน "ไม่เก็บในโค้ด" อีกต่อไป (โค้ดนี้อยู่ใน repo สาธารณะ)
// ตั้งรหัสจากเมนูในชีต: MCU Admission → ④ ตั้งรหัสแอดมิน  (เก็บใน Script Properties)
const SHEET_NAME  = 'Applications';            // ชื่อชีตเก็บใบสมัคร
const FOLDER_NAME = 'MCU Admission Files';     // โฟลเดอร์ Drive เก็บไฟล์แนบ
const NOTIFY_EMAIL = '';                       // อีเมลเจ้าหน้าที่ที่จะได้รับแจ้งเตือน (เว้นว่าง = ไม่ส่ง)
const MAIL_APPLICANT = true;                   // ส่งอีเมลยืนยันให้ผู้สมัคร (ถ้ากรอกอีเมลมา)
const PROGRAM_NAME = 'Buddhist Psychology, MCU';
const PUBLIC_FORM_URL = 'https://humaiteam-collab.github.io/mcu-budpsych-apply/'; // หน้าใบสมัครบน GitHub Pages
// false = ไฟล์แนบ (รูป/สำเนาบัตร/สลิป) เปิดได้เฉพาะเจ้าของ Drive และผู้ที่แชร์โฟลเดอร์ให้
// true  = ใครมีลิงก์ก็เปิดได้ (แบบเดิม) — ไม่แนะนำ เพราะเป็นเอกสารส่วนบุคคล
const FILES_PUBLIC_LINK = false;
/* =============================================================== */

const FIXED = [
  { k: '_ts',     h: 'วันเวลาที่ส่ง / Submitted' },
  { k: '_id',     h: 'รหัสใบสมัคร / App ID' },
  { k: '_status', h: 'สถานะ / Status' },
  { k: '_photo',  h: 'รูปถ่าย / Photo' },
  { k: '_sign',   h: 'ลายเซ็น / Signature' },
  { k: '_files',  h: 'เอกสารแนบ / Attachments' },
  { k: '_folder', h: 'โฟลเดอร์ / Folder' }
];

/* ---------- Web App entry points ---------- */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.action === 'ping')   return json({ ok: true, msg: 'connected', sheet: SHEET_NAME });
    if (p.action === 'list')   { requireKey(p.key); return json({ ok: true, rows: listRows() }); }
    if (p.action === 'count')  return json({ ok: true, count: Math.max(0, sheet().getLastRow() - 1) });
    if (p.action === 'getcfg') return json({ ok: true, cfg: getConfig() });
    if (p.action === 'api')    return json({ ok: true, msg: 'MCU Admission API is running.' });
    return serveForm();                    // ไม่ใส่ action = ส่งผู้สมัครไปหน้าใบสมัครบน GitHub Pages
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    return json(handle(JSON.parse(e.postData.contents)));
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

/* เรียกผ่าน google.script.run (กรณีเปิดหน้าใบสมัครจาก Apps Script เอง) */
function apiCallJson(str) {
  try {
    return JSON.stringify(handle(JSON.parse(str)));
  } catch (err) {
    return JSON.stringify({ ok: false, error: String(err) });
  }
}

function handle(d) {
  switch (d.action) {
    case 'ping':   return { ok: true, msg: 'connected' };
    case 'auth':   requireKey(d.key); return { ok: true };
    case 'submit': return saveApplication(d);
    case 'list':   requireKey(d.key); return { ok: true, rows: listRows() };
    case 'update': requireKey(d.key); return updateStatus(d.id, d.status);
    case 'getcfg': return { ok: true, cfg: getConfig() };
    case 'setcfg': requireKey(d.key); return saveConfig(d.cfg);
    default:       return { ok: false, error: 'unknown action: ' + d.action };
  }
}

/* ---------- ลิงก์ Apps Script เดิม → พาไปหน้าใบสมัครบน GitHub Pages ---------- */

function serveForm() {
  const url = PUBLIC_FORM_URL;
  const html =
    '<!DOCTYPE html><html lang="th"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"></head>' +
    '<body style="font-family:Sarabun,Tahoma,sans-serif;text-align:center;padding:48px 16px;color:#1d5a3b">' +
    '<h2>ใบสมัครนิสิต สาขาวิชาพุทธจิตวิทยา มจร</h2>' +
    '<p>ระบบรับสมัครย้ายไปที่ลิงก์ใหม่แล้ว / The application form has moved.</p>' +
    '<p><a href="' + url + '" target="_top" style="display:inline-block;background:#25714a;color:#fff;' +
    'padding:12px 26px;border-radius:999px;text-decoration:none;font-size:17px">เปิดใบสมัคร / Open the form</a></p>' +
    '<p style="color:#6b7f74;font-size:13px">' + url + '</p></body></html>';
  return HtmlService.createHtmlOutput(html)
    .setTitle('ใบสมัครนิสิต สาขาวิชาพุทธจิตวิทยา | MCU Admission')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- การตั้งค่าส่วนกลาง (โลโก้ / ข้อความทุกช่อง / รายละเอียดหลักสูตร) ----------
   เก็บเป็น JSON ในชีตซ่อน `_Config` แบ่งเป็นก้อนละ 40,000 ตัวอักษร
   ทำให้ทุกเครื่องที่เปิดลิงก์เห็นเนื้อหาชุดเดียวกับที่แอดมินแก้ไว้            */

const CONFIG_SHEET = '_Config';

function cfgSheet() {
  let s = ss().getSheetByName(CONFIG_SHEET);
  if (!s) { s = ss().insertSheet(CONFIG_SHEET); s.hideSheet(); }
  return s;
}

function getConfig() {
  const s = cfgSheet();
  const last = s.getLastRow();
  if (last < 1) return '';
  return s.getRange(1, 1, last, 1).getValues().map(function (r) { return r[0]; }).join('');
}

function saveConfig(str) {
  const s = cfgSheet();
  s.clear();
  str = String(str || '');
  const size = 40000, rows = [];
  // ใส่ ' นำหน้าทุกก้อน กันชีตตีความเป็นสูตร/ตัวเลข แล้วตัดออกตอนอ่าน (getValues ไม่คืน ')
  for (let i = 0; i < str.length; i += size) rows.push(["'" + str.substr(i, size)]);
  if (rows.length) s.getRange(1, 1, rows.length, 1).setValues(rows);
  return { ok: true, len: str.length, chunks: rows.length };
}

/* ---------- บันทึกใบสมัคร / Save one application ---------- */

function saveApplication(d) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sh     = sheet();
    const id     = String(d.id || ('APP' + Date.now())).replace(/[^\w-]/g, '').slice(0, 40);
    const values = d.values || {};
    const labels = d.labels || {};
    const files  = d.files  || {};

    // โฟลเดอร์ของผู้สมัครรายนี้
    const person = [values.pre_th, values.fname_th, values.lname_th].filter(String).join(' ').trim();
    const folder = getFolder().createFolder(id + (person ? ' - ' + person : ''));
    if (FILES_PUBLIC_LINK) folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    const photoUrl = saveDataUrl(folder, id + '_photo.jpg', files.photo);
    const signUrl  = saveDataUrl(folder, id + '_signature.jpg', files.sign);
    const attaches = (files.attach || []).map(function (f, i) {
      return saveDataUrl(folder, (i + 1) + '_' + String(f.name || 'file').replace(/[\\\/]/g, '_'), f.data);
    }).filter(String);

    // จัดคอลัมน์ (เพิ่มคอลัมน์ใหม่อัตโนมัติเมื่อแอดมินเพิ่มช่องในฟอร์ม)
    const keys = Object.keys(values).filter(function (k) { return /^[\w-]{1,60}$/.test(k); });
    const cols = ensureColumns(sh, keys, labels);

    const row = cols.map(function (k) {
      if (k === '_ts')     return d.ts ? new Date(d.ts) : new Date();
      if (k === '_id')     return id;
      if (k === '_status') return 'ใหม่ / New';
      if (k === '_photo')  return photoUrl;
      if (k === '_sign')   return signUrl;
      if (k === '_files')  return attaches.join('\n');
      if (k === '_folder') return folder.getUrl();
      const v = values[k];
      return cell(Array.isArray(v) ? v.join(' | ') : (v == null ? '' : v));
    });
    sh.appendRow(row);
    sh.getRange(sh.getLastRow(), 1, 1, row.length).setVerticalAlignment('top');

    try { notify(id, values, folder.getUrl(), attaches.length); }
    catch (mailErr) { console.warn('ส่งอีเมลไม่สำเร็จ: ' + mailErr); } // บันทึกลงชีตแล้ว อีเมลล้มไม่ทำให้ใบสมัครล้ม
    return { ok: true, id: id, folder: folder.getUrl(), files: attaches.length };
  } finally {
    lock.releaseLock();
  }
}

/* ข้อความจากผู้สมัคร → ค่าในเซลล์ที่ปลอดภัย
   - ขึ้นต้นด้วย = + @ (หรือ - ตามด้วยตัวอักษร) → ใส่ ' นำหน้า กันถูกตีความเป็นสูตร
   - ตัวเลขที่ขึ้นต้นด้วย 0 หรือยาว ≥ 10 หลัก (เลขบัตร, เบอร์โทร, รหัสไปรษณีย์) → เก็บเป็นข้อความ ไม่ให้ 0 นำหน้าหาย */
function cell(v) {
  v = String(v);
  if (/^[=+@]/.test(v) || /^-[^\d]/.test(v)) return "'" + v;
  if (/^0\d+$/.test(v) || /^\d{10,}$/.test(v)) return "'" + v;
  return v;
}

/* ---------- helpers ---------- */

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}

function requireKey(k) {
  const real = props().getProperty('ADMIN_KEY');
  if (!real) throw new Error('ยังไม่ได้ตั้งรหัสแอดมิน — เปิดชีต → เมนู MCU Admission → ตั้งรหัสแอดมิน');
  if (String(k || '') !== real) throw new Error('unauthorized: wrong admin key');
}

function ss() { return SpreadsheetApp.getActiveSpreadsheet(); }

function sheet() {
  const s = ss().getSheetByName(SHEET_NAME) || ss().insertSheet(SHEET_NAME);
  if (s.getLastRow() === 0) {
    s.appendRow(FIXED.map(function (f) { return f.h; }));
    props().setProperty('COLS', JSON.stringify(FIXED.map(function (f) { return f.k; })));
    s.getRange(1, 1, 1, FIXED.length).setFontWeight('bold').setBackground('#e4f3e9');
    s.setFrozenRows(1);
  }
  return s;
}

function props() { return PropertiesService.getScriptProperties(); }

function ensureColumns(sh, keys, labels) {
  let cols = JSON.parse(props().getProperty('COLS') || 'null');
  if (!cols) cols = FIXED.map(function (f) { return f.k; });
  const add = keys.filter(function (k) { return cols.indexOf(k) === -1; });
  if (add.length) {
    const head = add.map(function (k) { return cell(String(labels[k] || k).slice(0, 200) + '\n[' + k + ']'); });
    sh.getRange(1, cols.length + 1, 1, add.length)
      .setValues([head]).setFontWeight('bold').setBackground('#e4f3e9').setWrap(true);
    cols = cols.concat(add);
    props().setProperty('COLS', JSON.stringify(cols));
  }
  return cols;
}

function getFolder() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function saveDataUrl(folder, name, dataUrl) {
  if (!dataUrl) return '';
  const m = /^data:([^;]+);base64,(.*)$/.exec(dataUrl);
  if (!m) return '';
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name);
  const file = folder.createFile(blob);
  if (FILES_PUBLIC_LINK) file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function listRows() {
  const sh = sheet();
  if (sh.getLastRow() < 2) return [];
  const data = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  const cols = JSON.parse(props().getProperty('COLS') || '[]');
  return data.slice(1).map(function (r) {
    const o = {};
    cols.forEach(function (k, i) { o[k] = r[i] instanceof Date ? r[i].toISOString() : r[i]; });
    return o;
  });
}

function updateStatus(id, status) {
  const sh = sheet();
  const cols = JSON.parse(props().getProperty('COLS') || '[]');
  const ci = cols.indexOf('_id') + 1, si = cols.indexOf('_status') + 1;
  const ids = sh.getRange(2, ci, Math.max(1, sh.getLastRow() - 1), 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sh.getRange(i + 2, si).setValue(cell(status || ''));
      return { ok: true, id: id, status: status };
    }
  }
  return { ok: false, error: 'id not found: ' + id };
}

function h_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

function notify(id, v, folderUrl, nFiles) {
  const name = [v.pre_th, v.fname_th, v.chaya, v.lname_th].filter(String).join(' ');
  const nameEn = [v.name_en, v.surname].filter(String).join(' ');
  const sheetUrl = ss().getUrl();

  if (NOTIFY_EMAIL) {
    MailApp.sendEmail({
      to: NOTIFY_EMAIL,
      subject: '[ใบสมัครใหม่] ' + id + ' — ' + (name || nameEn),
      htmlBody:
        '<h3>มีใบสมัครใหม่ / New application</h3>' +
        '<p><b>รหัส:</b> ' + h_(id) + '<br><b>ชื่อ:</b> ' + h_(name || '-') + ' (' + h_(nameEn || '-') + ')' +
        '<br><b>วุฒิที่ใช้สมัคร:</b> ' + h_(v.ed_level || '-') + ' — ' + h_(v.ed_inst || '-') +
        '<br><b>ติดต่อ:</b> ' + h_(v.c_tel || v.r_tel || '-') + ' / ' + h_(v.c_email || v.r_email || '-') +
        '<br><b>ไฟล์แนบ:</b> ' + nFiles + ' ไฟล์</p>' +
        '<p><a href="' + folderUrl + '">📁 เปิดโฟลเดอร์เอกสาร</a> &nbsp;|&nbsp; ' +
        '<a href="' + sheetUrl + '">📊 เปิดชีตใบสมัคร</a></p>'
    });
  }

  const mail = String(v.c_email || v.r_email || '').trim();
  if (MAIL_APPLICANT && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
    MailApp.sendEmail({
      to: mail,
      subject: 'ได้รับใบสมัครแล้ว / Application received — ' + id,
      htmlBody:
        '<p>เรียน ' + h_(name || nameEn) + '</p>' +
        '<p>มหาวิทยาลัยได้รับใบสมัครของท่านเรียบร้อยแล้ว<br>' +
        'We have received your application for <b>' + PROGRAM_NAME + '</b>.</p>' +
        '<p><b>รหัสใบสมัคร / Application ID:</b> ' + h_(id) + '</p>' +
        '<p>เจ้าหน้าที่จะตรวจสอบเอกสารและติดต่อกลับ<br>' +
        'The admissions team will review your documents and contact you.</p>' +
        '<p style="color:#888">ภาควิชาจิตวิทยา คณะมนุษยศาสตร์ มหาวิทยาลัยมหาจุฬาลงกรณราชวิทยาลัย</p>'
    });
  }
}

/* ---------- เมนูในชีต / Spreadsheet menu ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('MCU Admission')
    .addItem('① ตั้งค่าเริ่มต้น / Setup', 'setup')
    .addItem('② แสดงลิงก์ Web App / Show URL', 'showUrl')
    .addItem('③ ส่งออกใบสมัคร (JSON)', 'exportJson')
    .addItem('④ ตั้งรหัสแอดมิน / Set admin key', 'setAdminKey')
    .addToUi();
}

function setup() {
  sheet();
  getFolder();
  SpreadsheetApp.getUi().alert(
    'ตั้งค่าเรียบร้อย ✓\n\n' +
    '• ชีต: ' + SHEET_NAME + '\n' +
    '• โฟลเดอร์ไฟล์แนบ: ' + FOLDER_NAME + '\n' +
    '• รหัสแอดมิน: ' + (props().getProperty('ADMIN_KEY') ? 'ตั้งแล้ว' : 'ยังไม่ได้ตั้ง → เมนู ④') + '\n\n' +
    'ขั้นต่อไป: Deploy → Manage deployments → ✏️ → Version: New version\n' +
    '(Execute as: Me  |  Who has access: Anyone)'
  );
}

function setAdminKey() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('ตั้งรหัสแอดมิน', 'ใส่รหัสใหม่ (อย่างน้อย 8 ตัวอักษร ไม่ควรใช้รหัสเดิม 1991):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const k = r.getResponseText().trim();
  if (k.length < 8) return ui.alert('รหัสสั้นเกินไป — ต้องยาวอย่างน้อย 8 ตัวอักษร');
  props().setProperty('ADMIN_KEY', k);
  ui.alert('ตั้งรหัสแอดมินแล้ว ✓\nใช้รหัสนี้กดปุ่ม 🔐 แอดมิน ในหน้าใบสมัคร');
}

function showUrl() {
  const url = ScriptApp.getService().getUrl();
  SpreadsheetApp.getUi().alert(url ? ('Web App URL (API):\n\n' + url + '\n\nหน้าใบสมัคร:\n' + PUBLIC_FORM_URL)
    : 'ยังไม่ได้ Deploy — ไปที่ Deploy → New deployment → Web app');
}

function exportJson() {
  const rows = listRows();
  const file = getFolder().createFile('applications-' + new Date().toISOString().slice(0, 10) + '.json',
    JSON.stringify(rows, null, 2), MimeType.PLAIN_TEXT);
  SpreadsheetApp.getUi().alert('ส่งออกแล้ว / Exported:\n' + file.getUrl());
}

/* ---------- ทดสอบ / self-test (รันจาก Editor ได้) ---------- */
function testSubmit() {
  const r = saveApplication({
    id: 'APPTEST' + Date.now(),
    ts: new Date().toISOString(),
    labels: { fname_th: 'ชื่อ', lname_th: 'นามสกุล', ed_level: 'วุฒิที่ใช้สมัคร' },
    values: { fname_th: 'ทดสอบ', lname_th: 'ระบบ', ed_level: 'ปริญญาโท', c_email: '' },
    files: {}
  });
  Logger.log(r);
}
