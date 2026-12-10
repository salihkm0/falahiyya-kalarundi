import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { api } from '../api';
import LoadingButton from './LoadingButton';

const EMPTY_CLASS = {
  classNumber: '',
  classTeacher: '',
  startTime: '',
  endTime: '',
  classSubjects: [],
};

export default function ClassesWorkspace({
  classes,
  subjects,
  stats,
  onClassesChanged,
  onOpenClassStudents,
  setBanner,
}) {
  const [staff, setStaff] = useState([]);
  const [selectedDetails, setSelectedDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Add / Edit Class dialog
  const classDialogRef = useRef(null);
  const [editingClass, setEditingClass] = useState(null);
  const [formState, setFormState] = useState(EMPTY_CLASS);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirm dialog
  const deleteDialogRef = useRef(null);
  const [deletingClass, setDeletingClass] = useState(null);

  useEffect(() => {
    api.getStaff().then(setStaff).catch(() => {});
  }, []);

  const studentCountMap = new Map(
    (stats?.classBreakdown || []).map((b) => [String(b._id), b.studentCount])
  );

  function openAddClass() {
    setEditingClass(null);
    setFormError('');
    setFormState({
      ...EMPTY_CLASS,
      classTeacher: staff[0]?._id || '',
    });
    classDialogRef.current?.showModal();
  }

  function openEditClass(cls) {
    setEditingClass(cls);
    setFormError('');
    setFormState({
      classNumber: cls.classNumber || '',
      classTeacher: cls.classTeacher?._id || cls.classTeacher || '',
      startTime: cls.classTime?.start || '',
      endTime: cls.classTime?.end || '',
      classSubjects: (cls.classSubjects || []).map((s) => String(s._id || s)),
    });
    classDialogRef.current?.showModal();
  }

  function toggleSubject(subId) {
    const idStr = String(subId);
    setFormState((prev) => {
      const exists = prev.classSubjects.includes(idStr);
      return {
        ...prev,
        classSubjects: exists
          ? prev.classSubjects.filter((x) => x !== idStr)
          : [...prev.classSubjects, idStr],
      };
    });
  }

  async function handleSaveClass(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        classNumber: formState.classNumber.trim(),
        classTeacher: formState.classTeacher || null,
        classTime: {
          start: formState.startTime.trim(),
          end: formState.endTime.trim(),
        },
        classSubjects: formState.classSubjects,
      };

      if (editingClass) {
        const updated = await api.updateClass(editingClass._id, payload);
        setBanner({ type: 'success', text: `Updated Class ${updated.classNumber}` });
        if (selectedDetails?.classInfo?._id === updated._id) {
          await openViewDetails(updated._id);
        }
      } else {
        const created = await api.createClass(payload);
        setBanner({ type: 'success', text: `Created Class ${created.classNumber}` });
      }
      classDialogRef.current?.close();
      await onClassesChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function openViewDetails(classId) {
    setLoadingDetails(true);
    setBanner({ type: '', text: '' });
    try {
      const data = await api.getClassDetails(classId);
      setSelectedDetails(data);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoadingDetails(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deletingClass) return;
    try {
      await api.deleteClass(deletingClass._id);
      deleteDialogRef.current?.close();
      setBanner({ type: 'success', text: `Deleted Class ${deletingClass.classNumber}` });
      if (selectedDetails?.classInfo?._id === deletingClass._id) {
        setSelectedDetails(null);
      }
      await onClassesChanged();
    } catch (err) {
      deleteDialogRef.current?.close();
      setBanner({ type: 'error', text: err.message });
    }
  }

  // =========================================================
  // VIEW CLASS DETAILS
  // =========================================================
  if (selectedDetails) {
    const { classInfo, students } = selectedDetails;
    return (
      <div>
        <div className="card" style={{ marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setSelectedDetails(null)}
              >
                <ArrowLeft size={15} /> All Classes
              </button>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Class {classInfo.classNumber}</h2>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Teacher: <strong>{classInfo.classTeacher?.name || 'Unassigned'}</strong>
                  {classInfo.classTeacher?.mobile ? ` (${classInfo.classTeacher.mobile})` : ''}
                  {' • '}
                  Timing:{' '}
                  <strong>
                    {classInfo.classTime?.start && classInfo.classTime?.end
                      ? `${classInfo.classTime.start} - ${classInfo.classTime.end}`
                      : 'Not set'}
                  </strong>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => openEditClass(classInfo)}
              >
                <Pencil size={14} /> Edit Class
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => onOpenClassStudents(classInfo._id)}
              >
                <Users size={15} /> Manage Students ({students.length})
              </button>
            </div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>
            Assigned Subjects ({classInfo.classSubjects?.length || 0})
          </h3>
          {!classInfo.classSubjects || classInfo.classSubjects.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              No subjects assigned yet. Click &ldquo;Edit Class&rdquo; to assign subjects.
            </p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              {classInfo.classSubjects.map((sub) => (
                <span key={sub._id} className="badge badge-primary" style={{ padding: '0.3rem 0.7rem', fontSize: '0.82rem' }}>
                  {sub.subjectName}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>
            Enrolled Students ({students.length})
          </h3>
          <div tabIndex={0} role="region" aria-label="Class students" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Roll No</th>
                  <th>Reg No</th>
                  <th>Student Name</th>
                  <th>Guardian</th>
                  <th>Mobile</th>
                  <th>Place</th>
                </tr>
              </thead>
              <tbody>
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '1.25rem', color: 'var(--text-muted)' }}>
                      No students enrolled in this class.
                    </td>
                  </tr>
                ) : (
                  students.map((st) => (
                    <tr key={st._id}>
                      <td>{st.rollNo}</td>
                      <td>
                        <span className="badge badge-primary">{st.regNo}</span>
                      </td>
                      <th>{st.name}</th>
                      <td>{st.guardian || '—'}</td>
                      <td>{st.mobile || '—'}</td>
                      <td>{st.place || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Edit Class Modal */}
        <dialog ref={classDialogRef} aria-labelledby="class-dialog-title">
          <div className="dialog-header">
            <h2 id="class-dialog-title">{editingClass ? 'Edit Class' : 'Add New Class'}</h2>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => classDialogRef.current?.close()}>
              Close
            </button>
          </div>
          <form onSubmit={handleSaveClass}>
            <div className="dialog-body">
              {formError && <div className="alert alert-error">{formError}</div>}
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="cls-num">Class Name / Number *</label>
                  <input
                    id="cls-num"
                    required
                    value={formState.classNumber}
                    onChange={(e) => setFormState({ ...formState, classNumber: e.target.value })}
                    placeholder="e.g. 8 A"
                  />
                </div>
                <div className="field">
                  <label htmlFor="cls-teacher">Class Teacher</label>
                  <select
                    id="cls-teacher"
                    value={formState.classTeacher}
                    onChange={(e) => setFormState({ ...formState, classTeacher: e.target.value })}
                  >
                    <option value="">-- Unassigned --</option>
                    {staff.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.name} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="cls-start">Start Time</label>
                  <input
                    id="cls-start"
                    type="text"
                    value={formState.startTime}
                    onChange={(e) => setFormState({ ...formState, startTime: e.target.value })}
                    placeholder="e.g. 07:45"
                  />
                </div>
                <div className="field">
                  <label htmlFor="cls-end">End Time</label>
                  <input
                    id="cls-end"
                    type="text"
                    value={formState.endTime}
                    onChange={(e) => setFormState({ ...formState, endTime: e.target.value })}
                    placeholder="e.g. 09:45"
                  />
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.86rem', fontWeight: 600, marginBottom: '0.45rem' }}>
                  Assign Subjects ({formState.classSubjects.length} selected)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {subjects.map((sub) => {
                    const checked = formState.classSubjects.includes(String(sub._id));
                    return (
                      <label
                        key={sub._id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.28rem 0.6rem',
                          borderRadius: '999px',
                          border: `1px solid ${checked ? 'var(--primary)' : 'var(--border-strong)'}`,
                          background: checked ? 'var(--primary-light)' : '#fff',
                          color: checked ? 'var(--primary)' : 'var(--text)',
                          fontSize: '0.8rem',
                          fontWeight: checked ? 600 : 500,
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSubject(sub._id)}
                        />
                        <span>{sub.subjectName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="dialog-footer">
              <button type="button" className="btn btn-secondary" onClick={() => classDialogRef.current?.close()}>
                Cancel
              </button>
              <LoadingButton
                type="submit"
                className="btn btn-primary"
                loading={saving}
                loadingText="Saving..."
              >
                {editingClass ? 'Save Changes' : 'Create Class'}
              </LoadingButton>
            </div>
          </form>
        </dialog>
      </div>
    );
  }

  // =========================================================
  // CLASSES LIST
  // =========================================================
  return (
    <div>
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Manage Classes ({classes.length})</h2>
            <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Add, edit, delete classes, assign class teachers &amp; subjects, and view enrolled students.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openAddClass}>
            <Plus size={17} /> Add Class
          </button>
        </div>
      </div>

      <div className="card">
        <div tabIndex={0} role="region" aria-label="Classes directory" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Class Teacher</th>
                <th>Timing</th>
                <th>Subjects</th>
                <th>Students</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {classes.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                    No classes found.
                  </td>
                </tr>
              ) : (
                classes.map((cls) => (
                  <tr key={cls._id}>
                    <th>Class {cls.classNumber}</th>
                    <td>{cls.classTeacher?.name || 'Unassigned'}</td>
                    <td>
                      {cls.classTime?.start && cls.classTime?.end
                        ? `${cls.classTime.start} - ${cls.classTime.end}`
                        : '—'}
                    </td>
                    <td>{cls.classSubjects?.length || 0}</td>
                    <td>
                      <span className="badge badge-primary">
                        {studentCountMap.get(String(cls._id)) ?? 0}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          title="View Class Details"
                          disabled={loadingDetails}
                          onClick={() => openViewDetails(cls._id)}
                        >
                          <Eye size={14} /> View
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          title="Edit Class"
                          onClick={() => openEditClass(cls)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          title="Delete Class"
                          onClick={() => {
                            setDeletingClass(cls);
                            deleteDialogRef.current?.showModal();
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Class Modal */}
      <dialog ref={classDialogRef} aria-labelledby="class-dialog-title">
        <div className="dialog-header">
          <h2 id="class-dialog-title">{editingClass ? 'Edit Class' : 'Add New Class'}</h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => classDialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form onSubmit={handleSaveClass}>
          <div className="dialog-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="grid-2">
              <div className="field">
                <label htmlFor="cls-num-list">Class Name / Number *</label>
                <input
                  id="cls-num-list"
                  required
                  value={formState.classNumber}
                  onChange={(e) => setFormState({ ...formState, classNumber: e.target.value })}
                  placeholder="e.g. 8 A"
                />
              </div>
              <div className="field">
                <label htmlFor="cls-teacher-list">Class Teacher</label>
                <select
                  id="cls-teacher-list"
                  value={formState.classTeacher}
                  onChange={(e) => setFormState({ ...formState, classTeacher: e.target.value })}
                >
                  <option value="">-- Unassigned --</option>
                  {staff.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="cls-start-list">Start Time</label>
                <input
                  id="cls-start-list"
                  type="text"
                  value={formState.startTime}
                  onChange={(e) => setFormState({ ...formState, startTime: e.target.value })}
                  placeholder="e.g. 07:45"
                />
              </div>
              <div className="field">
                <label htmlFor="cls-end-list">End Time</label>
                <input
                  id="cls-end-list"
                  type="text"
                  value={formState.endTime}
                  onChange={(e) => setFormState({ ...formState, endTime: e.target.value })}
                  placeholder="e.g. 09:45"
                />
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.86rem', fontWeight: 600, marginBottom: '0.45rem' }}>
                Assign Subjects ({formState.classSubjects.length} selected)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {subjects.map((sub) => {
                  const checked = formState.classSubjects.includes(String(sub._id));
                  return (
                    <label
                      key={sub._id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.28rem 0.6rem',
                        borderRadius: '999px',
                        border: `1px solid ${checked ? 'var(--primary)' : 'var(--border-strong)'}`,
                        background: checked ? 'var(--primary-light)' : '#fff',
                        color: checked ? 'var(--primary)' : 'var(--text)',
                        fontSize: '0.8rem',
                        fontWeight: checked ? 600 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSubject(sub._id)}
                      />
                      <span>{sub.subjectName}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => classDialogRef.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingClass ? 'Save Changes' : 'Create Class'}
            </button>
          </div>
        </form>
      </dialog>

      {/* Delete Class Confirm Modal */}
      <dialog ref={deleteDialogRef} aria-labelledby="del-cls-title">
        <div className="dialog-header">
          <h2 id="del-cls-title">Delete Class?</h2>
        </div>
        <div className="dialog-body">
          <p style={{ margin: 0 }}>
            Are you sure you want to delete <strong>Class {deletingClass?.classNumber}</strong>?
          </p>
        </div>
        <div className="dialog-footer">
          <button type="button" className="btn btn-secondary" onClick={() => deleteDialogRef.current?.close()}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleDeleteConfirm}>
            Delete Class
          </button>
        </div>
      </dialog>
    </div>
  );
}
