import React from 'react';

export default function ClassSlipDoc({ classInfo, examName, students }) {
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(students.length / pageSize));
  const pages = Array.from({ length: totalPages }, (_, p) =>
    students.slice(p * pageSize, (p + 1) * pageSize)
  );

  if (students.length === 0) {
    return (
      <article className="official-doc bw-doc">
        <p style={{ textAlign: 'center', color: '#555', margin: 0 }}>
          No students enrolled in Class {classInfo?.classNumber}.
        </p>
      </article>
    );
  }

  return (
    <div className="seat-slips-container">
      {pages.map((chunk, pIdx) => (
        <div
          key={pIdx}
          className={`seat-a4-page bw-doc ${pIdx < pages.length - 1 ? 'page-break' : ''}`}
        >
          {chunk.map((st) => (
            <div key={st._id} className="seat-slip-card">
              <div className="seat-slip-header">
                <div className="seat-madrasa-name">Al Madrasathul Falahiyya Kalarundi</div>
                <div className="seat-exam-name">{examName?.name || 'Final Exam'}</div>
              </div>

              <div className="seat-box-row-2">
                <div className="seat-box-cell">
                  <span className="seat-lbl">Class:</span>
                  <span className="seat-val">{classInfo?.classNumber}</span>
                </div>
                <div className="seat-box-cell">
                  <span className="seat-lbl">Reg No:</span>
                  <span className="seat-val">{st.regNo}</span>
                </div>
              </div>

              <div className="seat-box-single seat-row-name">
                <span className="seat-lbl">Name:</span>
                <span className="seat-val">{st.name}</span>
              </div>

              <div className="seat-box-single seat-row-father">
                <span className="seat-lbl">Father:</span>
                <span className="seat-val">{st.guardian || '—'}</span>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
