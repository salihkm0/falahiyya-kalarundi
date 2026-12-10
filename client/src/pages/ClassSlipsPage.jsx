import React, { useEffect, useState } from 'react';
import { Printer, ClipboardList, Download } from 'lucide-react';
import { api, downloadPdf } from '../api';
import ClassSlipDoc from '../components/ClassSlipDoc';

export default function ClassSlipsPage() {
  const [classes, setClasses] = useState([]);
  const [examNames, setExamNames] = useState([]);
  const [classId, setClassId] = useState('');
  const [examNameId, setExamNameId] = useState('');
  const [slipData, setSlipData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getClasses(), api.getExamNames()])
      .then(([clsList, exList]) => {
        setClasses(clsList);
        setExamNames(exList);
        if (clsList.length > 0) setClassId(clsList[0]._id);
        if (exList.length > 0) setExamNameId(exList[exList.length - 1]._id);
      })
      .catch(() => {});
  }, []);

  async function handleGenerate(e) {
    e.preventDefault();
    if (!classId) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.getClassSlip(classId, examNameId);
      setSlipData(data);
    } catch (err) {
      setSlipData(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="card no-print" style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ margin: '0 0 0.35rem', fontSize: '1.35rem' }}>Exam Class Slips</h1>
        <p style={{ margin: '0 0 1.1rem', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
          Select a class and examination to generate a printable invigilation &amp; attendance class slip.
        </p>

        <form onSubmit={handleGenerate} style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: '1 1 220px', marginBlockEnd: 0 }}>
            <label htmlFor="cs-class">Class *</label>
            <select
              id="cs-class"
              name="classId"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              required
            >
              {classes.map((c) => (
                <option key={c._id} value={c._id}>
                  Class {c.classNumber}
                </option>
              ))}
            </select>
          </div>

          {examNames.length > 0 && (
            <div className="field" style={{ flex: '1 1 220px', marginBlockEnd: 0 }}>
              <label htmlFor="cs-exam">Examination</label>
              <select
                id="cs-exam"
                name="examNameId"
                value={examNameId}
                onChange={(e) => setExamNameId(e.target.value)}
              >
                {examNames.map((ex) => (
                  <option key={ex._id} value={ex._id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading || !classId}>
            <ClipboardList size={17} />
            {loading ? 'Generating...' : 'Generate Class Slip'}
          </button>

          {slipData && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  downloadPdf(
                    `/public/class-slip/${encodeURIComponent(classId)}/pdf${
                      examNameId ? `?examNameId=${encodeURIComponent(examNameId)}` : ''
                    }`,
                    `class-slip-${slipData.classInfo.classNumber.replace(/\s+/g, '-')}.pdf`
                  ).catch((err) => setError(err.message))
                }
              >
                <Download size={17} />
                Download PDF
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                <Printer size={17} />
                Print Class Slip
              </button>
            </>
          )}
        </form>
      </div>

      {error && <div className="alert alert-error no-print">{error}</div>}

      {slipData && (
        <ClassSlipDoc
          classInfo={slipData.classInfo}
          examName={slipData.examName}
          schedule={slipData.schedule}
          students={slipData.students}
        />
      )}
    </div>
  );
}
