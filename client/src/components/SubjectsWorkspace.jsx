import React, { useRef, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import LoadingButton from './LoadingButton';

export default function SubjectsWorkspace({
  subjects,
  classes,
  onSubjectsChanged,
  setBanner,
}) {
  const [search, setSearch] = useState('');
  const dialogRef = useRef(null);
  const deleteDialogRef = useRef(null);

  const [editing, setEditing] = useState(null);
  const [subjectName, setSubjectName] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const classCountMap = new Map();
  for (const cls of classes) {
    for (const sub of cls.classSubjects || []) {
      const sid = String(sub._id || sub);
      classCountMap.set(sid, (classCountMap.get(sid) || 0) + 1);
    }
  }

  const filtered = subjects.filter((s) =>
    s.subjectName.toLowerCase().includes(search.trim().toLowerCase())
  );

  function openAdd() {
    setEditing(null);
    setSubjectName('');
    setFormError('');
    dialogRef.current?.showModal();
  }

  function openEdit(sub) {
    setEditing(sub);
    setSubjectName(sub.subjectName || '');
    setFormError('');
    dialogRef.current?.showModal();
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editing) {
        const updated = await api.updateSubject(editing._id, { subjectName: subjectName.trim() });
        setBanner({ type: 'success', text: `Updated subject "${updated.subjectName}"` });
      } else {
        const created = await api.createSubject({ subjectName: subjectName.trim() });
        setBanner({ type: 'success', text: `Added subject "${created.subjectName}"` });
      }
      dialogRef.current?.close();
      await onSubjectsChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    try {
      await api.deleteSubject(deleting._id);
      deleteDialogRef.current?.close();
      setBanner({ type: 'success', text: `Deleted subject "${deleting.subjectName}"` });
      await onSubjectsChanged();
    } catch (err) {
      deleteDialogRef.current?.close();
      setBanner({ type: 'error', text: err.message });
    }
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Manage Subjects ({subjects.length})</h2>
            <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Add, rename, or remove subjects used across classes, timetables, and exams.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={17} /> Add Subject
          </button>
        </div>
      </div>

      <div className="card">
        <div style={{ marginBottom: '1rem' }}>
          <input
            type="search"
            aria-label="Search subjects"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects..."
            style={{
              padding: '0.5rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid var(--border-strong)',
              minWidth: '260px',
            }}
          />
        </div>

        <div tabIndex={0} role="region" aria-label="Subjects directory" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '56px' }}>#</th>
                <th>Subject Name</th>
                <th>Assigned Classes</th>
                <th style={{ width: '130px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                    No subjects found.
                  </td>
                </tr>
              ) : (
                filtered.map((sub, idx) => (
                  <tr key={sub._id}>
                    <td>{idx + 1}</td>
                    <th>{sub.subjectName}</th>
                    <td>
                      <span className="badge badge-neutral">
                        {classCountMap.get(String(sub._id)) || 0} class(es)
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          title="Edit Subject"
                          onClick={() => openEdit(sub)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          title="Delete Subject"
                          onClick={() => {
                            setDeleting(sub);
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

      {/* Add / Edit Subject Modal */}
      <dialog ref={dialogRef} aria-labelledby="sub-dialog-title">
        <div className="dialog-header">
          <h2 id="sub-dialog-title">{editing ? 'Edit Subject' : 'Add New Subject'}</h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => dialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form onSubmit={handleSave}>
          <div className="dialog-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="sub-name">Subject Name *</label>
              <input
                id="sub-name"
                required
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="e.g. Fiqh, Thajveed, Arabic"
              />
            </div>
          </div>
          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => dialogRef.current?.close()}>
              Cancel
            </button>
            <LoadingButton
              type="submit"
              className="btn btn-primary"
              loading={saving}
              loadingText="Saving..."
            >
              {editing ? 'Save Changes' : 'Add Subject'}
            </LoadingButton>
          </div>
        </form>
      </dialog>

      {/* Delete Confirm Modal */}
      <dialog ref={deleteDialogRef} aria-labelledby="del-sub-title">
        <div className="dialog-header">
          <h2 id="del-sub-title">Delete Subject?</h2>
        </div>
        <div className="dialog-body">
          <p style={{ margin: 0 }}>
            Delete <strong>{deleting?.subjectName}</strong>? It will also be unassigned from any classes using it.
          </p>
        </div>
        <div className="dialog-footer">
          <button type="button" className="btn btn-secondary" onClick={() => deleteDialogRef.current?.close()}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleDelete}>
            Delete Subject
          </button>
        </div>
      </dialog>
    </div>
  );
}
