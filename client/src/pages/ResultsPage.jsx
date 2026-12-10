import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Award, Download, Printer, Search } from 'lucide-react';
import { api, downloadPdf } from '../api';
import { SkeletonCards, SkeletonTable } from '../components/Skeleton';
import LoadingButton from '../components/LoadingButton';

export default function ResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [publishedExam, setPublishedExam] = useState(null);

  // Student lookup by Registration No + Date of Birth
  const [regNo, setRegNo] = useState(searchParams.get('regNo') || '');
  const [dob, setDob] = useState(searchParams.get('dob') || '');
  const [qrExamNameId] = useState(searchParams.get('examNameId') || '');

  const [studentResult, setStudentResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getPublishedExam()
      .then(setPublishedExam)
      .catch(() => {});
  }, []);

  async function lookupStudent(targetRegNo, targetDob, targetExamId = qrExamNameId) {
    const cleanRegNo = String(targetRegNo || '').trim();
    if (!cleanRegNo || !targetDob) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.getResultByLookup({
        regNo: cleanRegNo,
        dob: targetDob,
        ...(targetExamId ? { examNameId: targetExamId } : {}),
      });
      setStudentResult(data);
    } catch (err) {
      setStudentResult(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Auto-load when arriving via Hall Ticket QR code (?regNo=...&dob=...&examNameId=...)
  useEffect(() => {
    const qReg = searchParams.get('regNo');
    const qDob = searchParams.get('dob');
    const qExam = searchParams.get('examNameId') || '';
    if (qReg && qDob) {
      setRegNo(qReg);
      setDob(qDob);
      lookupStudent(qReg, qDob, qExam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleStudentSubmit(e) {
    e.preventDefault();
    if (!regNo.trim() || !dob) return;
    setSearchParams({
      regNo: regNo.trim(),
      dob,
    });
    lookupStudent(regNo, dob, '');
  }

  async function handleDownloadResultPdf() {
    if (!studentResult) return;
    setPdfLoading(true);
    setError('');
    try {
      await downloadPdf(
        `/public/result-lookup/pdf?${new URLSearchParams({
          regNo: regNo.trim(),
          dob,
          ...(studentResult.examName?._id ? { examNameId: studentResult.examName._id } : {}),
        }).toString()}`,
        `result-${studentResult.student.regNo}.pdf`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setPdfLoading(false);
    }
  }

  return (
    <div className="result-page-wrap">
      {/* Mobile-First Search Card */}
      <section className="result-hero no-print">
        <div className="result-hero-top">
          <div>
            <div className="result-exam-pill">
              <Award size={14} />
              <span>{publishedExam?.name || 'Examination Results'}</span>
            </div>
            <h1 style={{ margin: '0.45rem 0 0.2rem', fontSize: 'clamp(1.25rem, 3.5vw, 1.55rem)', lineHeight: 1.25 }}>
              Check Exam Result
            </h1>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Enter your Registration No and Date of Birth to view your marklist.
            </p>
          </div>
        </div>

        <search>
          <form onSubmit={handleStudentSubmit} className="result-search-card">
            <div className="field">
              <label htmlFor="res-regno">Registration No *</label>
              <input
                id="res-regno"
                name="regNo"
                type="text"
                required
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                placeholder="e.g. 53"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>

            <div className="field">
              <label htmlFor="res-dob">Date of Birth *</label>
              <input
                id="res-dob"
                name="dob"
                type="date"
                required
                value={dob}
                onChange={(e) => setDob(e.target.value)}
              />
            </div>

            <LoadingButton
              type="submit"
              className="btn btn-primary result-submit-btn"
              loading={loading}
              loadingText="Checking..."
              icon={Search}
            >
              View Result
            </LoadingButton>
          </form>
        </search>
      </section>

      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1rem' }}>
          <SkeletonCards count={3} />
          <SkeletonTable rows={5} cols={5} />
        </div>
      )}

      {error && (
        <div className="alert alert-error no-print" role="alert">
          {error}
        </div>
      )}

      {/* STUDENT RESULT CARD */}
      {studentResult && (
        <div>
          <div className="result-actions-bar no-print">
            <LoadingButton
              type="button"
              className="btn btn-primary"
              loading={pdfLoading}
              loadingText="Generating PDF..."
              icon={Download}
              onClick={handleDownloadResultPdf}
            >
              Download Result PDF
            </LoadingButton>
            <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
              <Printer size={17} />
              Print Result
            </button>
          </div>

          <article className="official-doc">
            <header className="official-header">
              <h2>Al Madrasathul Falahiyya Kalarundi</h2>
              <p>
                Official Statement of Marks — {studentResult.examName?.name || publishedExam?.name || 'Exam'}
              </p>
              <div className="official-doc-badge">Student Result Card</div>
            </header>

            {/* Responsive Student Profile */}
            <div className="result-profile-grid">
              <div className="result-profile-item">
                <span className="result-profile-label">Registration No</span>
                <strong>{studentResult.student.regNo}</strong>
              </div>
              <div className="result-profile-item">
                <span className="result-profile-label">Roll No</span>
                <strong>{studentResult.student.rollNo}</strong>
              </div>
              <div className="result-profile-item">
                <span className="result-profile-label">Student Name</span>
                <strong>{studentResult.student.name}</strong>
              </div>
              <div className="result-profile-item">
                <span className="result-profile-label">Class</span>
                <strong>{studentResult.student.classNumber?.classNumber || 'N/A'}</strong>
              </div>
              <div className="result-profile-item">
                <span className="result-profile-label">Guardian</span>
                <span>{studentResult.student.guardian || '—'}</span>
              </div>
              <div className="result-profile-item">
                <span className="result-profile-label">Attendance</span>
                <span>
                  {studentResult.attendance
                    ? `${studentResult.attendance.presentDays} / ${studentResult.attendance.totalDays} days`
                    : '—'}
                </span>
              </div>
            </div>

            {/* Mobile Subject Cards (< 680px) */}
            <div className="result-subject-cards">
              {studentResult.result.subjects.length === 0 ? (
                <div className="result-subject-card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                  No exam marks recorded for this student yet.
                </div>
              ) : (
                studentResult.result.subjects.map((sub, i) => (
                  <div key={sub._id} className="result-subject-card">
                    <div className="result-subject-card-top">
                      <strong>
                        {i + 1}. {sub.subjectName}
                      </strong>
                      <span className={`badge ${sub.passed ? 'badge-success' : 'badge-danger'}`}>
                        {sub.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <div className="result-subject-card-meta">
                      <span>
                        Marks: <strong>{sub.obtainedMark}</strong> / {sub.totalMark}
                      </span>
                      <span>
                        {sub.percentage}% &bull; Grade <strong>{sub.grade}</strong>
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop & Print Table (>= 680px) */}
            <div className="result-desktop-table">
              <table className="doc-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Subject</th>
                    <th>Max Marks</th>
                    <th>Obtained</th>
                    <th>%</th>
                    <th>Grade</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {studentResult.result.subjects.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', color: '#666' }}>
                        No exam marks recorded for this student yet.
                      </td>
                    </tr>
                  ) : (
                    studentResult.result.subjects.map((sub, i) => (
                      <tr key={sub._id}>
                        <td>{i + 1}</td>
                        <td>{sub.subjectName}</td>
                        <td>{sub.totalMark}</td>
                        <td>
                          <strong>{sub.obtainedMark}</strong>
                        </td>
                        <td>{sub.percentage}%</td>
                        <td>{sub.grade}</td>
                        <td>
                          <span className={`badge ${sub.passed ? 'badge-success' : 'badge-danger'}`}>
                            {sub.passed ? 'PASS' : 'FAIL'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {studentResult.result.subjects.length > 0 && (
                  <tfoot>
                    <tr>
                      <th colSpan={2}>Total</th>
                      <th>{studentResult.result.totalMax}</th>
                      <th>{studentResult.result.totalObtained}</th>
                      <th>{studentResult.result.overallPercentage}%</th>
                      <th>{studentResult.result.overallGrade}</th>
                      <th>
                        <span
                          className={`badge ${
                            studentResult.result.status === 'PASS' ? 'badge-success' : 'badge-danger'
                          }`}
                        >
                          {studentResult.result.status}
                        </span>
                      </th>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Summary Strip (Bottom of Table) */}
            <div className="result-summary-strip">
              <div className="result-stat-box">
                <div className="result-stat-label">Total Marks</div>
                <div className="result-stat-value">
                  {studentResult.result.totalObtained}
                  <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                    {' '}
                    / {studentResult.result.totalMax}
                  </span>
                </div>
              </div>

              <div className="result-stat-box">
                <div className="result-stat-label">Percentage &amp; Grade</div>
                <div className="result-stat-value">
                  {studentResult.result.overallPercentage}%{' '}
                  <span style={{ fontSize: '0.95rem', color: 'var(--primary)' }}>
                    ({studentResult.result.overallGrade})
                  </span>
                </div>
              </div>

              <div className="result-stat-box">
                <div className="result-stat-label">Class Rank</div>
                <div className="result-stat-value" style={{ color: 'var(--primary)' }}>
                  {studentResult.classRank ? `#${studentResult.classRank}` : '—'}
                  {studentResult.totalRanked ? (
                    <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                      {' '}
                      of {studentResult.totalRanked}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </article>
        </div>
      )}
    </div>
  );
}
