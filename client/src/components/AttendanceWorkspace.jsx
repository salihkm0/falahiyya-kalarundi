import React, { useEffect, useState } from 'react';
import { CalendarCheck, CheckCircle2, Save } from 'lucide-react';
import { api } from '../api';
import { SkeletonTable } from './Skeleton';
import LoadingButton from './LoadingButton';

export default function AttendanceWorkspace({
  classes,
  academicYears,
  activeYearId,
  setBanner,
}) {
  const [academicYearId, setAcademicYearId] = useState(activeYearId || '');
  const [classId, setClassId] = useState('');
  const [totalDays, setTotalDays] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (activeYearId && !academicYearId) {
      setAcademicYearId(activeYearId);
    }
  }, [activeYearId, academicYearId]);

  useEffect(() => {
    if (!classId && classes.length > 0) {
      setClassId(classes[0]._id);
    }
  }, [classes, classId]);

  async function loadAttendance(targetClassId, targetYearId = academicYearId) {
    if (!targetClassId) return;
    setLoading(true);
    setBanner({ type: '', text: '' });
    try {
      const data = await api.getClassAttendance(targetClassId, targetYearId);
      setTotalDays(data.totalDays !== '' && data.totalDays !== undefined ? String(data.totalDays) : '');
      setRows(
        (data.rows || []).map((r) => ({
          student: r.student,
          presentDays: r.presentDays !== '' && r.presentDays !== undefined ? String(r.presentDays) : '',
        }))
      );
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (classId && academicYearId) {
      loadAttendance(classId, academicYearId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, academicYearId]);

  function handleMarkAllFull() {
    if (totalDays === '' || Number(totalDays) < 0) return;
    setRows((prev) => prev.map((r) => ({ ...r, presentDays: String(totalDays) })));
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!classId) return;
    const total = Number(totalDays);
    if (totalDays === '' || !Number.isFinite(total) || total < 0) {
      setBanner({ type: 'error', text: 'Please enter valid Total Working Days.' });
      return;
    }

    for (const r of rows) {
      const present = Number(r.presentDays || 0);
      if (!Number.isFinite(present) || present < 0 || present > total) {
        setBanner({
          type: 'error',
          text: `Present days for ${r.student.name} (${present}) cannot exceed Total Working Days (${total}).`,
        });
        return;
      }
    }

    setSaving(true);
    setBanner({ type: '', text: '' });
    try {
      const res = await api.saveClassAttendance({
        classId,
        academicYearId,
        totalDays: total,
        entries: rows.map((r) => ({
          studentId: r.student._id,
          presentDays: Number(r.presentDays || 0),
        })),
      });
      setBanner({ type: 'success', text: res.message });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  const totalNum = Number(totalDays);
  const selectedYearObj = academicYears.find((y) => String(y._id) === String(academicYearId));

  return (
    <div>
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CalendarCheck size={20} color="var(--primary)" />
              Class Attendance Entry {selectedYearObj ? `(${selectedYearObj.name})` : ''}
            </h2>
            <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Select Academic Year and Class, set Total Working Days, and enter each student&apos;s Present Days.
            </p>
          </div>
        </div>

        <form onSubmit={handleSave}>
          <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '1.1rem' }}>
            <div className="field" style={{ flex: '1 1 180px', marginBlockEnd: 0 }}>
              <label htmlFor="att-year">Academic Year *</label>
              <select
                id="att-year"
                value={academicYearId}
                onChange={(e) => setAcademicYearId(e.target.value)}
                required
              >
                {academicYears.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name} {y.isActive ? '(Active)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ flex: '1 1 170px', marginBlockEnd: 0 }}>
              <label htmlFor="att-class">Select Class *</label>
              <select
                id="att-class"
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

            <div className="field" style={{ flex: '1 1 190px', marginBlockEnd: 0 }}>
              <label htmlFor="att-total">Total Working Days (Class) *</label>
              <input
                id="att-total"
                type="number"
                min="0"
                required
                value={totalDays}
                onChange={(e) => setTotalDays(e.target.value)}
                placeholder="e.g. 220"
              />
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={totalDays === '' || rows.length === 0}
              onClick={handleMarkAllFull}
            >
              <CheckCircle2 size={16} />
              Fill All ({totalDays || 0})
            </button>

            <LoadingButton
              type="submit"
              className="btn btn-primary"
              loading={saving}
              loadingText="Saving..."
              icon={Save}
              disabled={loading || rows.length === 0}
            >
              Save Attendance
            </LoadingButton>
          </div>

          {loading ? (
            <SkeletonTable rows={8} cols={6} />
          ) : (
            <div tabIndex={0} role="region" aria-label="Class attendance table" className="table-wrapper">
              <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '64px' }}>Roll</th>
                  <th style={{ width: '90px' }}>Reg No</th>
                  <th>Student Name</th>
                  <th style={{ width: '160px' }}>Present Days</th>
                  <th style={{ width: '120px' }}>Working Days</th>
                  <th style={{ width: '110px' }}>%</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem' }}>
                      Loading class attendance...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                      No students enrolled in this class.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const presentNum = Number(row.presentDays);
                    const pct =
                      totalNum > 0 && row.presentDays !== ''
                        ? Math.round((presentNum / totalNum) * 1000) / 10
                        : null;
                    return (
                      <tr key={row.student._id}>
                        <td>{row.student.rollNo}</td>
                        <td>
                          <span className="badge badge-primary">{row.student.regNo}</span>
                        </td>
                        <th>{row.student.name}</th>
                        <td>
                          <input
                            type="number"
                            min="0"
                            max={totalDays !== '' ? totalDays : undefined}
                            aria-label={`Present days for ${row.student.name}`}
                            value={row.presentDays}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, presentDays: val } : r))
                              );
                            }}
                            placeholder="0"
                            style={{
                              width: '110px',
                              padding: '0.4rem 0.6rem',
                              borderRadius: '6px',
                              border: '1px solid var(--border-strong)',
                            }}
                          />
                        </td>
                        <td>{totalDays !== '' ? totalDays : '—'}</td>
                        <td>
                          {pct !== null ? (
                            <span className={`badge ${pct >= 75 ? 'badge-success' : 'badge-neutral'}`}>
                              {pct}%
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
