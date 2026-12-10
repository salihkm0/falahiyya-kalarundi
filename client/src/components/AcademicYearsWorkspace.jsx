import React, { useRef, useState } from 'react';
import { CalendarRange, CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import LoadingButton from './LoadingButton';

export default function AcademicYearsWorkspace({
  academicYears,
  onYearsChanged,
  setBanner,
}) {
  const dialogRef = useRef(null);
  const deleteDialogRef = useRef(null);

  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [setAsActive, setSetAsActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);

  function openAdd() {
    setEditing(null);
    setName('');
    setSetAsActive(true);
    setFormError('');
    dialogRef.current?.showModal();
  }

  function openEdit(yr) {
    setEditing(yr);
    setName(yr.name || '');
    setFormError('');
    dialogRef.current?.showModal();
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setFormError('');
    setSaving(true);
    try {
      if (editing) {
        const updated = await api.updateAcademicYear(editing._id, { name: name.trim() });
        setBanner({ type: 'success', text: `Updated Academic Year "${updated.name}"` });
      } else {
        const created = await api.createAcademicYear({
          name: name.trim(),
          setAsActive,
        });
        setBanner({ type: 'success', text: `Created Academic Year "${created.name}"` });
      }
      dialogRef.current?.close();
      await onYearsChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleActivate(yr) {
    try {
      const updated = await api.activateAcademicYear(yr._id);
      await onYearsChanged();
      setBanner({
        type: 'success',
        text: `"${updated.name}" is now the Active Academic Year across Exams, Attendance, and Classes.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    try {
      await api.deleteAcademicYear(deleting._id);
      deleteDialogRef.current?.close();
      setBanner({ type: 'success', text: `Deleted Academic Year "${deleting.name}"` });
      await onYearsChanged();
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
            <h2 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CalendarRange size={20} color="var(--primary)" />
              Manage Academic Years ({academicYears.length})
            </h2>
            <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Create academic years and set the active year used in Exams, Attendance, and Classes.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={17} /> Add Academic Year
          </button>
        </div>
      </div>

      <div className="card">
        <div tabIndex={0} role="region" aria-label="Academic years table" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Academic Year</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {academicYears.length === 0 ? (
                <tr>
                  <td colSpan={3} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                    No academic years found.
                  </td>
                </tr>
              ) : (
                academicYears.map((yr) => (
                  <tr key={yr._id}>
                    <th>{yr.name}</th>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        {yr.isActive ? (
                          <span className="badge badge-success">Active</span>
                        ) : (
                          <span className="badge badge-neutral">Inactive</span>
                        )}
                        {yr.isLegacy && (
                          <span className="badge badge-neutral">Previous / Legacy Data</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {!yr.isActive && (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => handleActivate(yr)}
                          >
                            <CheckCircle2 size={14} /> Set Active
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          title="Edit Academic Year"
                          onClick={() => openEdit(yr)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          title="Delete Academic Year"
                          disabled={yr.isActive}
                          onClick={() => {
                            setDeleting(yr);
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

      {/* Add / Edit Academic Year Modal */}
      <dialog ref={dialogRef} aria-labelledby="ay-page-dialog-title">
        <div className="dialog-header">
          <h2 id="ay-page-dialog-title">
            {editing ? 'Edit Academic Year' : 'Add Academic Year'}
          </h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => dialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form onSubmit={handleSave}>
          <div className="dialog-body">
            {formError && <div className="alert alert-error">{formError}</div>}
            <div className="field">
              <label htmlFor="ay-page-name">Academic Year Name *</label>
              <input
                id="ay-page-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 2027 - 2028"
              />
            </div>
            {!editing && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={setAsActive}
                  onChange={(e) => setSetAsActive(e.target.checked)}
                />
                <span>Set as Active Academic Year</span>
              </label>
            )}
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
              {editing ? 'Save Changes' : 'Create Year'}
            </LoadingButton>
          </div>
        </form>
      </dialog>

      {/* Delete Confirm Modal */}
      <dialog ref={deleteDialogRef} aria-labelledby="del-ay-title">
        <div className="dialog-header">
          <h2 id="del-ay-title">Delete Academic Year?</h2>
        </div>
        <div className="dialog-body">
          <p style={{ margin: 0 }}>
            Are you sure you want to delete <strong>{deleting?.name}</strong>?
          </p>
        </div>
        <div className="dialog-footer">
          <button type="button" className="btn btn-secondary" onClick={() => deleteDialogRef.current?.close()}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleDelete}>
            Delete
          </button>
        </div>
      </dialog>
    </div>
  );
}
