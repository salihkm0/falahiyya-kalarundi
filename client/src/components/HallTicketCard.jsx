import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function HallTicketCard({
  student,
  classInfo,
  examName,
  schedule,
  examController,
  examRegNo,
  qrDataUrl: initialQr,
  pageBreak = false,
}) {
  const cls = classInfo || student.classNumber || {};
  const fallbackSubjects = cls.classSubjects || [];
  const defaultTime =
    cls.classTime?.start && cls.classTime?.end
      ? `${cls.classTime.start} - ${cls.classTime.end}`
      : '—';

  const yearRaw = examName?.academicYear || String(new Date().getFullYear());
  const year2 = yearRaw.replace(/\D/g, '').slice(-2) || '26';
  const clsCode = String(cls.classNumber || 'CLS')
    .replace(/\s+/g, '')
    .toUpperCase();
  const regPadded = String(student?.regNo || '0').trim().padStart(3, '0');
  const computedExamRegNo =
    examRegNo || student.examRegNo || `EX${year2}-${clsCode}-${regPadded}`;

  const [qrSrc, setQrSrc] = useState(initialQr || student.qrDataUrl || '');

  useEffect(() => {
    if (initialQr || student.qrDataUrl) {
      setQrSrc(initialQr || student.qrDataUrl);
      return;
    }
    const params = new URLSearchParams();
    if (student?.regNo) params.set('regNo', String(student.regNo).trim());
    if (student?.dob) {
      const d = new Date(student.dob);
      if (!Number.isNaN(d.getTime())) params.set('dob', d.toISOString().slice(0, 10));
    }
    if (examName?._id) params.set('examNameId', String(examName._id));
    const url = `${window.location.origin}/results?${params.toString()}`;
    QRCode.toDataURL(url, {
      width: 140,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then(setQrSrc)
      .catch(() => {});
  }, [initialQr, student, cls]);

  const hasCustomTimetable = Array.isArray(schedule?.timetable) && schedule.timetable.length > 0;

  const paperRows = hasCustomTimetable
    ? schedule.timetable.map((item, idx) => {
        const subs =
          item.subjectIds && item.subjectIds.length > 0
            ? item.subjectIds
            : item.subjectId
            ? [item.subjectId]
            : [];
        const subjectNames = subs.map((s) => s.subjectName || 'Subject').join(' & ');
        const label = item.paperTitle?.trim()
          ? item.paperTitle.trim()
          : subjectNames || `Paper ${idx + 1}`;
        return {
          key: item._id || idx,
          label,
          date: item.date || 'As per timetable',
          time: item.time || defaultTime,
        };
      })
    : fallbackSubjects.map((sub) => ({
        key: String(sub._id || sub),
        label: sub.subjectName || 'Subject',
        date: 'As per timetable',
        time: defaultTime,
      }));

  const instructions = schedule?.instructions?.length
    ? schedule.instructions
    : [
        'Bring this Hall Ticket to the exam hall for every paper.',
        'Report to the exam hall at least 15 minutes before the scheduled time.',
        'Electronic gadgets and unauthorized materials are strictly prohibited.',
      ];

  const dobFormatted = student?.dob
    ? new Date(student.dob).toISOString().slice(0, 10)
    : '—';

  return (
    <article className={`official-doc official-doc-a4 bw-doc ${pageBreak ? 'page-break' : ''}`}>
      <div>
        <header className="official-header bw-header">
          <h2>Al Madrasathul Falahiyya Kalarundi</h2>
          <p>{schedule?.examCenter || examName?.examCenter || 'Falahiyya Madrasa Exam Hall'}</p>
          <div className="official-doc-badge bw-badge">
            Hall Ticket — {examName?.name || 'Final Exam'}
          </div>
        </header>

        <table className="doc-table bw-details-table" style={{ marginBottom: '1rem' }}>
          <tbody>
            <tr>
              <td className="bw-label">Registration No</td>
              <td><strong>{student.regNo}</strong></td>
              <td className="bw-label">Class</td>
              <td><strong>{cls.classNumber || 'N/A'}</strong></td>
            </tr>
            <tr>
              <td className="bw-label">Student Name</td>
              <td><strong>{student.name}</strong></td>
              <td className="bw-label">Roll No</td>
              <td><strong>{student.rollNo}</strong></td>
            </tr>
            <tr>
              <td className="bw-label">Guardian</td>
              <td>{student.guardian || '—'}</td>
              <td className="bw-label">Date of Birth</td>
              <td>{dobFormatted}</td>
            </tr>
            <tr>
              <td className="bw-label">Place</td>
              <td>{student.place || '—'}</td>
              <td className="bw-label">Phone No</td>
              <td>{student.mobile || '—'}</td>
            </tr>
          </tbody>
        </table>

        <table className="doc-table bw-timetable">
          <thead>
            <tr>
              <th style={{ width: '44px' }}>#</th>
              <th>Subject / Paper</th>
              <th style={{ width: '120px' }}>Exam Date</th>
              <th style={{ width: '130px' }}>Time</th>
              <th style={{ width: '115px' }}>Invigilator Sign</th>
            </tr>
          </thead>
          <tbody>
            {paperRows.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', color: '#555' }}>
                  No subjects assigned to this exam yet.
                </td>
              </tr>
            ) : (
              paperRows.map((row, idx) => (
                <tr key={row.key}>
                  <td>{idx + 1}</td>
                  <td><strong>{row.label}</strong></td>
                  <td>{row.date}</td>
                  <td>{row.time}</td>
                  <td></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div>
        <div className="bw-bottom-row">
          <div className="bw-instructions">
            <strong>Instructions / നിർദ്ദേശങ്ങൾ:</strong>
            <ul style={{ margin: '0.3rem 0 0 1.2rem', padding: 0 }}>
              {instructions.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
              <li>എല്ലാ പരീക്ഷകൾക്കും ഈ ഹാൾ ടിക്കറ്റ് നിർബന്ധമായും കൊണ്ടുവരേണ്ടതാണ്.</li>
              <li>പരീക്ഷാ സമയത്തിന് 15 മിനിറ്റ് മുമ്പ് പരീക്ഷാ ഹാളിൽ ഹാജരാകേണ്ടതാണ്.</li>
              <li>ഇലക്ട്രോണിക് ഉപകരണങ്ങളും അനുവദനീയമല്ലാത്ത വസ്തുക്കളും കർശനമായി നിരോധിച്ചിരിക്കുന്നു.</li>
            </ul>
            <div style={{ marginTop: '0.5rem', paddingTop: '0.4rem', borderTop: '1px dashed #999', fontWeight: 600 }}>
              <div>Result Info: Scan the QR code after the exam result is published. The result publishing date will be announced on WhatsApp.</div>
              <div style={{ marginTop: '0.2rem' }}>ഫലപ്രഖ്യാപന വിവരം: പരീക്ഷാ ഫലം പ്രസിദ്ധീകരിച്ചതിന് ശേഷം ഈ QR കോഡ് സ്കാൻ ചെയ്ത് ഫലം പരിശോധിക്കാവുന്നതാണ്. ഫലം പ്രസിദ്ധീകരിക്കുന്ന തീയതി വാട്സ്ആപ്പ് വഴി അറിയിക്കുന്നതാണ്.</div>
            </div>
          </div>

          {qrSrc && (
            <div className="bw-qr-box">
              <img src={qrSrc} alt="Scan After Result Publish" />
              <div>Scan After Result Publish</div>
            </div>
          )}
        </div>

        <div className="doc-signatures">
          <div className="doc-sign-col">
            {cls?.classTeacher?.signatureUrl && (
              <img className="doc-sign-img" src={cls.classTeacher.signatureUrl} alt="Class Teacher Sign" />
            )}
            <div className="doc-sign-box">Class Teacher</div>
          </div>
          <div className="doc-sign-col">
            <div className="doc-sign-box">Student Signature</div>
          </div>
          <div className="doc-sign-col">
            {examController?.signatureUrl && (
              <img className="doc-sign-img" src={examController.signatureUrl} alt="Exam Controller Sign" />
            )}
            <div className="doc-sign-box">Exam Controller</div>
          </div>
        </div>
      </div>
    </article>
  );
}
