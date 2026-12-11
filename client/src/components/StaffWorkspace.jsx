import React, { useEffect, useRef, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import { SkeletonTable } from './Skeleton';
import LoadingButton from './LoadingButton';

const EMPTY_STAFF = {
  name: '',
  mobile: '',
  email: '',
  role: 'staff',
  signatureUrl: '',
  isExamController: false,
  password: '',
};

export default function StaffWorkspace({ currentUser, setBanner, onStaffChanged }) {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(false);

  const dialogRef = useRef(null);
  const deleteDialogRef = useRef(null);

  const [editing, setEditing] = useState(null);
  const [formState, setFormState] = useState(EMPTY_STAFF);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);

  async function loadStaff() {
    setLoading(true);
    try {
      const list = await api.getStaff();
      setStaff(list);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStaff();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openAdd() {
    setEditing(null);
    setFormError('');
    setFormState(EMPTY_STAFF);
    dialogRef.current?.showModal();
  }

  function openEdit(member) {
    setEditing(member);
    setFormError('');
    setFormState({
      name: member.name || '',
      mobile: member.mobile ?? '',
      email: member.email || '',
      role: member.role || 'staff',
      signatureUrl: member.signatureUrl || '',
      isExamController: Boolean(member.isExamController),
      password: '',
    });
    dialogRef.current?.showModal();
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        name: formState.name.trim(),
        mobile: formState.mobile ? String(formState.mobile).trim() : '',
        email: formState.email ? formState.email.trim() : '',
        role: formState.role,
        signatureUrl: formState.signatureUrl ? formState.signatureUrl.trim() : '',
        isExamController: Boolean(formState.isExamController),
        ...(formState.password.trim() ? { password: formState.password } : {}),
      };

      if (editing) {
        const updated = await api.updateStaff(editing._id, payload);
        setBanner({ type: 'success', text: `Updated staff member "${updated.name}"` });
      } else {
        const created = await api.createStaff(payload);
        setBanner({ type: 'success', text: `Added staff member "${created.name}"` });
      }
      dialogRef.current?.close();
      await loadStaff();
      if (onStaffChanged) onStaffChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    try {
      await api.deleteStaff(deleting._id);
      deleteDialogRef.current?.close();
      setBanner({ type: 'success', text: `Deleted "${deleting.name}"` });
      await loadStaff();
      if (onStaffChanged) onStaffChanged();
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
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Manage Staff &amp; Admins ({staff.length})</h2>
            <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Add or update teachers, staff, and admin accounts for login and class teacher assignments.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={17} /> Add Staff / Admin
          </button>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <SkeletonTable rows={5} cols={5} />
        ) : (
          <div tabIndex={0} role="region" aria-label="Staff directory" className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Mobile</th>
                  <th>Signature</th>
                  <th style={{ width: '130px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {staff.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                      No staff members found.
                    </td>
                  </tr>
                ) : (
                  staff.map((m) => (
                  <tr key={m._id}>
                    <th>
                      {m.name}
                      {m.isExamController && (
                        <span className="badge badge-primary" style={{ marginLeft: '0.4rem', fontSize: '0.7rem' }}>
                          Exam Controller
                        </span>
                      )}
                    </th>
                    <td>
                      <span className={`badge ${m.role === 'admin' ? 'badge-primary' : 'badge-neutral'}`}>
                        {m.role}
                      </span>
                    </td>
                    <td>{m.mobile || '—'}</td>
                    <td>
                      {m.signatureUrl ? (
                        <img
                          src={m.signatureUrl}
                          alt={`${m.name} signature`}
                          style={{ maxHeight: '28px', maxWidth: '90px', objectFit: 'contain', display: 'block' }}
                        />
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          title="Edit Staff"
                          onClick={() => openEdit(m)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          title="Delete Staff"
                          disabled={String(currentUser?.id) === String(m._id)}
                          onClick={() => {
                            setDeleting(m);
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
        )}
      </div>

      {/* Add / Edit Staff Modal */}
      <dialog ref={dialogRef} aria-labelledby="staff-dialog-title">
        <div className="dialog-header">
          <h2 id="staff-dialog-title">{editing ? 'Edit Staff / Admin' : 'Add Staff / Admin'}</h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => dialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form onSubmit={handleSave}>
          <div className="dialog-body">
            {formError && <div className="alert alert-error">{formError}</div>}

            <div className="grid-2">
              <div className="field">
                <label htmlFor="stf-name">Full Name *</label>
                <input
                  id="stf-name"
                  required
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  placeholder="e.g. Abdushukoor Yamani"
                />
              </div>
              <div className="field">
                <label htmlFor="stf-role">Role *</label>
                <select
                  id="stf-role"
                  value={formState.role}
                  onChange={(e) => setFormState({ ...formState, role: e.target.value })}
                >
                  <option value="staff">Staff (Teacher)</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="stf-mobile">Mobile Number</label>
                <input
                  id="stf-mobile"
                  type="tel"
                  inputMode="numeric"
                  value={formState.mobile}
                  onChange={(e) => setFormState({ ...formState, mobile: e.target.value })}
                  placeholder="10-digit mobile"
                />
              </div>
              <div className="field">
                <label htmlFor="stf-email">Email</label>
                <input
                  id="stf-email"
                  type="email"
                  value={formState.email}
                  onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                  placeholder="name@example.com"
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="stf-sign">Signature Image Link (URL)</label>
              <input
                id="stf-sign"
                type="url"
                value={formState.signatureUrl}
                onChange={(e) => setFormState({ ...formState, signatureUrl: e.target.value })}
                placeholder="https://example.com/signature.png"
              />
              {formState.signatureUrl && (
                <div style={{ marginTop: '0.4rem', padding: '0.4rem', border: '1px dashed var(--border-strong)', borderRadius: '6px', background: '#fff', display: 'inline-block' }}>
                  <img
                    src={formState.signatureUrl}
                    alt="Signature preview"
                    style={{ maxHeight: '42px', maxWidth: '160px', objectFit: 'contain', display: 'block' }}
                  />
                </div>
              )}
            </div>

            <div className="field" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}>
              <input
                id="stf-controller"
                type="checkbox"
                checked={formState.isExamController}
                onChange={(e) => setFormState({ ...formState, isExamController: e.target.checked })}
                style={{ width: 'auto', margin: 0 }}
              />
              <label htmlFor="stf-controller" style={{ margin: 0, cursor: 'pointer', fontWeight: 600 }}>
                Set as Exam Controller (signature appears on Hall Tickets)
              </label>
            </div>

            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="stf-pw">
                {editing ? 'New Password (leave blank to keep current)' : 'Password *'}
              </label>
              <input
                id="stf-pw"
                type="password"
                required={!editing}
                value={formState.password}
                onChange={(e) => setFormState({ ...formState, password: e.target.value })}
                placeholder={editing ? 'Leave blank to keep existing password' : 'Enter login password'}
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
              {editing ? 'Save Changes' : 'Add Staff'}
            </LoadingButton>
          </div>
        </form>
      </dialog>

      {/* Delete Confirm Modal */}
      <dialog ref={deleteDialogRef} aria-labelledby="del-staff-title">
        <div className="dialog-header">
          <h2 id="del-staff-title">Delete Staff Member?</h2>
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
            Delete Staff
          </button>
        </div>
      </dialog>
    </div>
  );
}
