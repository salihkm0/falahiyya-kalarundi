const QRCode = require('qrcode');

function generateExamRegNo(examName, classInfo, student) {
  const yearRaw = examName?.academicYear || String(new Date().getFullYear());
  const year2 = yearRaw.replace(/\D/g, '').slice(-2) || '26';
  const clsCode = String(classInfo?.classNumber || 'CLS')
    .replace(/\s+/g, '')
    .toUpperCase();
  const regPadded = String(student?.regNo || '0').trim().padStart(3, '0');
  return `EX${year2}-${clsCode}-${regPadded}`;
}

function formatDobYmd(dob) {
  if (!dob) return '';
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function getClientBaseUrl(req) {
  if (process.env.CLIENT_URL) return process.env.CLIENT_URL.replace(/\/$/, '');
  const origin = req.headers.origin;
  if (origin) return origin.replace(/\/$/, '');
  const referer = req.headers.referer;
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      // ignore
    }
  }
  return 'http://localhost:5173';
}

function buildResultUrl(req, student, _classInfo, examNameId) {
  const base = getClientBaseUrl(req);
  const params = new URLSearchParams();
  if (student?.regNo) params.set('regNo', String(student.regNo).trim());
  const dob = formatDobYmd(student?.dob);
  if (dob) params.set('dob', dob);
  if (examNameId) params.set('examNameId', String(examNameId));
  return `${base}/results?${params.toString()}`;
}

async function generateQrDataUrl(text) {
  return QRCode.toDataURL(text, {
    width: 140,
    margin: 1,
    color: { dark: '#000000', light: '#ffffff' },
  });
}

module.exports = {
  generateExamRegNo,
  formatDobYmd,
  buildResultUrl,
  generateQrDataUrl,
};
