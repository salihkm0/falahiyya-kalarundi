import React, { useEffect, useState } from 'react';
import { Armchair, ClipboardCheck, Download, Printer, Sparkles } from 'lucide-react';
import { api, downloadPdf } from '../api';
import { SkeletonCards, SkeletonTable } from './Skeleton';
import LoadingButton from './LoadingButton';

export default function SeatAllocationWorkspace({ examNames, classes, setBanner }) {
  const [examNameId, setExamNameId] = useState('');
  const [hallCount, setHallCount] = useState(4);
  const [hallsConfig, setHallsConfig] = useState([
    { name: 'Exam Hall 1', totalSeats: 30 },
    { name: 'Exam Hall 2', totalSeats: 30 },
    { name: 'Exam Hall 3', totalSeats: 30 },
    { name: 'Exam Hall 4', totalSeats: 30 },
  ]);
  const [seatsPerBench, setSeatsPerBench] = useState(2);
  const [includedClassIds, setIncludedClassIds] = useState([]);
  const [noAdjacentClassIds, setNoAdjacentClassIds] = useState([]);
  const [spreadClassIds, setSpreadClassIds] = useState([]);

  const [allocation, setAllocation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [attendancePdfLoading, setAttendancePdfLoading] = useState(false);

  useEffect(() => {
    if (!examNameId && examNames.length > 0) {
      setExamNameId(examNames[examNames.length - 1]._id);
    }
  }, [examNames, examNameId]);

  useEffect(() => {
    if (classes.length > 0 && includedClassIds.length === 0) {
      const allIds = classes.map((c) => String(c._id));
      setIncludedClassIds(allIds);
      setNoAdjacentClassIds(allIds);
      setSpreadClassIds([]);
    }
  }, [classes, includedClassIds.length]);

  useEffect(() => {
    if (!examNameId) return;
    setLoading(true);
    api
      .getSeatAllocation(examNameId)
      .then((doc) => {
        setAllocation(doc);
        if (doc) {
          if (doc.hallsConfig?.length) {
            setHallCount(doc.hallsConfig.length);
            setHallsConfig(doc.hallsConfig.map((h) => ({ name: h.name, totalSeats: h.totalSeats })));
          }
          if (doc.seatsPerBench) setSeatsPerBench(doc.seatsPerBench);
          const incSet = doc.includedClassIds?.length
            ? new Set(doc.includedClassIds.map(String))
            : null;
          if (doc.includedClassIds?.length) {
            setIncludedClassIds(doc.includedClassIds.map(String));
          }
          if (doc.spreadClassIds) {
            const spreadIds = doc.spreadClassIds
              .map(String)
              .filter((id) => !incSet || incSet.has(id));
            setSpreadClassIds(spreadIds);
            if (doc.noAdjacentClassIds) {
              const spreadSet = new Set(spreadIds);
              setNoAdjacentClassIds(
                doc.noAdjacentClassIds
                  .map(String)
                  .filter((id) => !spreadSet.has(id) && (!incSet || incSet.has(id)))
              );
            }
          } else if (doc.noAdjacentClassIds) {
            setNoAdjacentClassIds(
              doc.noAdjacentClassIds.map(String).filter((id) => !incSet || incSet.has(id))
            );
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [examNameId]);

  function handleHallCountChange(val) {
    const count = Math.max(1, Math.min(20, Number(val) || 1));
    setHallCount(count);
    setHallsConfig((prev) => {
      const next = [];
      for (let i = 0; i < count; i++) {
        next.push(prev[i] || { name: `Exam Hall ${i + 1}`, totalSeats: 30 });
      }
      return next;
    });
  }

  function toggleIncludedClass(id) {
    const sid = String(id);
    setIncludedClassIds((prev) => {
      const exists = prev.includes(sid);
      if (exists) {
        setNoAdjacentClassIds((na) => na.filter((x) => x !== sid));
        setSpreadClassIds((sp) => sp.filter((x) => x !== sid));
        return prev.filter((x) => x !== sid);
      }
      return [...prev, sid];
    });
  }

  function toggleExclusiveRule(targetSetter, otherSetter, id) {
    const sid = String(id);
    targetSetter((prev) => {
      const exists = prev.includes(sid);
      if (exists) {
        return prev.filter((x) => x !== sid);
      }
      otherSetter((otherPrev) => otherPrev.filter((x) => x !== sid));
      return [...prev, sid];
    });
  }

  function selectAllExclusive(targetSetter, otherSetter) {
    targetSetter([...includedClassIds]);
    otherSetter([]);
  }

  async function handleGenerate(e) {
    e.preventDefault();
    if (!examNameId) return;
    setGenerating(true);
    setBanner({ type: '', text: '' });
    try {
      const doc = await api.generateSeatAllocation({
        examNameId,
        hallsConfig: hallsConfig.map((h, i) => ({
          name: h.name.trim() || `Exam Hall ${i + 1}`,
          totalSeats: Number(h.totalSeats) || 0,
        })),
        seatsPerBench: Number(seatsPerBench) || 2,
        includedClassIds,
        noAdjacentClassIds,
        spreadClassIds,
      });
      setAllocation(doc);
      setBanner({
        type: doc.unseatedCount > 0 || doc.conflictCount > 0 ? 'error' : 'success',
        text: `Generated seat allocation across ${doc.halls.length} hall(s) (Girls Side & Boys Side in each hall).${
          doc.unseatedCount > 0 ? ` ${doc.unseatedCount} student(s) could not be seated (increase hall seats).` : ''
        }${
          doc.conflictCount > 0 ? ` ${doc.conflictCount} same-class adjacent fallback(s) due to class size.` : ''
        }`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setGenerating(false);
    }
  }

  async function handleDownloadPdf() {
    if (!examNameId) return;
    setPdfLoading(true);
    try {
      await downloadPdf(
        `/admin/seat-allocation/pdf?examNameId=${encodeURIComponent(examNameId)}`,
        'exam-seat-allocation.pdf'
      );
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setPdfLoading(false);
    }
  }

  async function handleDownloadAttendancePdf() {
    if (!examNameId) return;
    setAttendancePdfLoading(true);
    try {
      await downloadPdf(
        `/admin/seat-allocation/attendance-pdf?examNameId=${encodeURIComponent(examNameId)}`,
        'exam-hall-attendance.pdf'
      );
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setAttendancePdfLoading(false);
    }
  }

  const totalCapacity = hallsConfig.reduce((s, h) => s + (Number(h.totalSeats) || 0), 0);
  const includedClasses = classes.filter((c) => includedClassIds.includes(String(c._id)));

  return (
    <div>
      <div className="card no-print" style={{ marginBottom: '1.25rem' }}>
        <div style={{ marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Armchair size={20} color="var(--primary)" />
            Automatic Exam Seat Allocation
          </h2>
          <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Every hall is split into <strong>Girls Side</strong> (left) and <strong>Boys Side</strong> (right) on separate benches. Configure anti-adjacent and cross-hall spread rules per class.
          </p>
        </div>

        <form onSubmit={handleGenerate}>
          <div className="grid-3" style={{ marginBottom: '1rem' }}>
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="sa-exam">Examination *</label>
              <select
                id="sa-exam"
                value={examNameId}
                onChange={(e) => setExamNameId(e.target.value)}
                required
              >
                {examNames.map((ex) => (
                  <option key={ex._id} value={ex._id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="sa-halls">Number of Exam Halls *</label>
              <input
                id="sa-halls"
                type="number"
                min="1"
                max="20"
                required
                value={hallCount}
                onChange={(e) => handleHallCountChange(e.target.value)}
              />
            </div>

            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="sa-per-bench">Seats per Bench (Desk) *</label>
              <select
                id="sa-per-bench"
                value={seatsPerBench}
                onChange={(e) => setSeatsPerBench(Number(e.target.value))}
              >
                <option value={1}>1 Seat per Bench</option>
                <option value={2}>2 Seats per Bench</option>
                <option value={3}>3 Seats per Bench</option>
                <option value={4}>4 Seats per Bench</option>
              </select>
            </div>
          </div>

          {/* Per-Hall Seats Config */}
          <div style={{ marginBottom: '1rem' }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: '0.45rem' }}>
              Hall Capacity Configuration (Total Capacity: {totalCapacity} seats)
            </div>
            <div className="grid-3">
              {hallsConfig.map((hall, idx) => (
                <div
                  key={idx}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    padding: '0.65rem 0.75rem',
                    background: 'var(--surface-alt)',
                    display: 'flex',
                    gap: '0.5rem',
                    alignItems: 'center',
                  }}
                >
                  <input
                    type="text"
                    aria-label={`Hall ${idx + 1} name`}
                    value={hall.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHallsConfig((prev) =>
                        prev.map((h, i) => (i === idx ? { ...h, name: val } : h))
                      );
                    }}
                    style={{
                      flex: 1,
                      padding: '0.4rem 0.55rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-strong)',
                      minWidth: '80px',
                    }}
                  />
                  <input
                    type="number"
                    min="1"
                    aria-label={`Hall ${idx + 1} total seats`}
                    value={hall.totalSeats}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHallsConfig((prev) =>
                        prev.map((h, i) => (i === idx ? { ...h, totalSeats: val } : h))
                      );
                    }}
                    style={{
                      width: '80px',
                      padding: '0.4rem 0.55rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-strong)',
                    }}
                  />
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>seats</span>
                </div>
              ))}
            </div>
          </div>

          {/* Mixing & Spread Rules */}
          <div className="grid-3" style={{ marginBottom: '1rem' }}>
            <div style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                  Classes to Include ({includedClassIds.length} / {classes.length})
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '0.15rem 0.45rem', fontSize: '0.72rem' }}
                    onClick={() => setIncludedClassIds(classes.map((c) => String(c._id)))}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '0.15rem 0.45rem', fontSize: '0.72rem' }}
                    onClick={() => {
                      setIncludedClassIds([]);
                      setNoAdjacentClassIds([]);
                      setSpreadClassIds([]);
                    }}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {classes.map((c) => {
                  const checked = includedClassIds.includes(String(c._id));
                  return (
                    <label
                      key={c._id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.22rem 0.5rem',
                        borderRadius: '999px',
                        border: `1px solid ${checked ? 'var(--primary)' : 'var(--border-strong)'}`,
                        background: checked ? 'var(--primary-light)' : '#fff',
                        color: checked ? 'var(--primary)' : 'var(--text)',
                        fontSize: '0.78rem',
                        fontWeight: checked ? 600 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleIncludedClass(c._id)}
                      />
                      <span>{c.classNumber}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                  Do NOT Sit Next to Same Class ({noAdjacentClassIds.length})
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '0.15rem 0.45rem', fontSize: '0.72rem' }}
                    onClick={() => selectAllExclusive(setNoAdjacentClassIds, setSpreadClassIds)}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '0.15rem 0.45rem', fontSize: '0.72rem' }}
                    onClick={() => setNoAdjacentClassIds([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <p style={{ margin: '0 0 0.4rem', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Uncheck if same class can share a bench. Selecting here removes from Spread Across Halls.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {includedClasses.length === 0 ? (
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Select classes in &ldquo;Classes to Include&rdquo; first.
                  </span>
                ) : includedClasses.map((c) => {
                  const checked = noAdjacentClassIds.includes(String(c._id));
                  return (
                    <label
                      key={c._id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.22rem 0.5rem',
                        borderRadius: '999px',
                        border: `1px solid ${checked ? 'var(--primary)' : 'var(--border-strong)'}`,
                        background: checked ? 'var(--primary-light)' : '#fff',
                        color: checked ? 'var(--primary)' : 'var(--text)',
                        fontSize: '0.78rem',
                        fontWeight: checked ? 600 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleExclusiveRule(setNoAdjacentClassIds, setSpreadClassIds, c._id)}
                      />
                      <span>{c.classNumber}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                  Spread Across Halls (More Gap) ({spreadClassIds.length})
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '0.15rem 0.45rem', fontSize: '0.72rem' }}
                    onClick={() => selectAllExclusive(setSpreadClassIds, setNoAdjacentClassIds)}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '0.15rem 0.45rem', fontSize: '0.72rem' }}
                    onClick={() => setSpreadClassIds([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <p style={{ margin: '0 0 0.4rem', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Places students 1-by-1 across halls. Selecting here removes from Do NOT Sit Next to Same Class.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {includedClasses.length === 0 ? (
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Select classes in &ldquo;Classes to Include&rdquo; first.
                  </span>
                ) : includedClasses.map((c) => {
                  const checked = spreadClassIds.includes(String(c._id));
                  return (
                    <label
                      key={c._id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.22rem 0.5rem',
                        borderRadius: '999px',
                        border: `1px solid ${checked ? 'var(--primary)' : 'var(--border-strong)'}`,
                        background: checked ? 'var(--primary-light)' : '#fff',
                        color: checked ? 'var(--primary)' : 'var(--text)',
                        fontSize: '0.78rem',
                        fontWeight: checked ? 600 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleExclusiveRule(setSpreadClassIds, setNoAdjacentClassIds, c._id)}
                      />
                      <span>{c.classNumber}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <LoadingButton
              type="submit"
              className="btn btn-primary"
              loading={generating}
              loadingText="Allocating Seats..."
              icon={Sparkles}
              disabled={!examNameId || includedClassIds.length === 0}
            >
              Generate Seat Allocation
            </LoadingButton>

            {allocation && (
              <>
                <LoadingButton
                  type="button"
                  className="btn btn-secondary"
                  loading={pdfLoading}
                  loadingText="Generating PDF..."
                  icon={Download}
                  onClick={handleDownloadPdf}
                >
                  Download Seating PDF
                </LoadingButton>
                <LoadingButton
                  type="button"
                  className="btn btn-secondary"
                  loading={attendancePdfLoading}
                  loadingText="Generating Attendance..."
                  icon={ClipboardCheck}
                  onClick={handleDownloadAttendancePdf}
                >
                  Download Hall Attendance PDF
                </LoadingButton>
                <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                  <Printer size={16} /> Print
                </button>
              </>
            )}
          </div>
        </form>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <SkeletonCards count={3} />
          <SkeletonTable rows={6} cols={4} />
        </div>
      ) : allocation && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {allocation.halls.map((hall, hIdx) => {
            const girlsBenches = hall.girlsBenches || [];
            const boysBenches = hall.boysBenches || [];
            const girlsCount = girlsBenches.reduce((a, b) => a + b.seats.length, 0);
            const boysCount = boysBenches.reduce((a, b) => a + b.seats.length, 0);

            return (
              <div key={hIdx} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem', flexWrap: 'wrap', gap: '0.5rem', borderBottom: '2px solid var(--border)', paddingBottom: '0.6rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.12rem' }}>{hall.name}</h3>
                  <span className="badge badge-primary">
                    {girlsCount + boysCount} / {hall.totalSeats} Seats &bull; Girls: {girlsCount} | Boys: {boysCount}
                  </span>
                </div>

                <div className="grid-2" style={{ alignItems: 'start' }}>
                  {/* GIRLS SIDE (LEFT) */}
                  <div style={{ border: '1px solid var(--border-strong)', borderRadius: '8px', padding: '0.75rem', background: 'var(--surface-alt)' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', textAlign: 'center', paddingBottom: '0.5rem', marginBottom: '0.6rem', borderBottom: '1px solid var(--border)' }}>
                      Girls Side ({girlsCount})
                    </div>
                    {girlsBenches.length === 0 ? (
                      <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1rem' }}>
                        No girls assigned
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {girlsBenches.map((bench) => (
                          <div
                            key={bench.benchNumber}
                            style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: '6px', padding: '0.5rem 0.65rem' }}
                          >
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
                              Bench #{bench.benchNumber}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${allocation.seatsPerBench}, 1fr)`, gap: '0.5rem' }}>
                              {Array.from({ length: allocation.seatsPerBench }, (_, s) => {
                                const st = bench.seats.find(
                                  (x, idx) => (typeof x.seatSlot === 'number' ? x.seatSlot : idx) === s
                                );
                                return (
                                  <div key={s} style={{ fontSize: '0.84rem' }}>
                                    {st ? (
                                      <>
                                        <strong>{st.name}</strong>
                                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                                          Reg: <strong>{st.regNo}</strong> &bull; {st.classNumber}
                                        </div>
                                      </>
                                    ) : (
                                      '—'
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* BOYS SIDE (RIGHT) */}
                  <div style={{ border: '1px solid var(--border-strong)', borderRadius: '8px', padding: '0.75rem', background: 'var(--surface-alt)' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', textAlign: 'center', paddingBottom: '0.5rem', marginBottom: '0.6rem', borderBottom: '1px solid var(--border)' }}>
                      Boys Side ({boysCount})
                    </div>
                    {boysBenches.length === 0 ? (
                      <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1rem' }}>
                        No boys assigned
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {boysBenches.map((bench) => (
                          <div
                            key={bench.benchNumber}
                            style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: '6px', padding: '0.5rem 0.65rem' }}
                          >
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
                              Bench #{bench.benchNumber}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${allocation.seatsPerBench}, 1fr)`, gap: '0.5rem' }}>
                              {Array.from({ length: allocation.seatsPerBench }, (_, s) => {
                                const st = bench.seats.find(
                                  (x, idx) => (typeof x.seatSlot === 'number' ? x.seatSlot : idx) === s
                                );
                                return (
                                  <div key={s} style={{ fontSize: '0.84rem' }}>
                                    {st ? (
                                      <>
                                        <strong>{st.name}</strong>
                                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                                          Reg: <strong>{st.regNo}</strong> &bull; {st.classNumber}
                                        </div>
                                      </>
                                    ) : (
                                      '—'
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
