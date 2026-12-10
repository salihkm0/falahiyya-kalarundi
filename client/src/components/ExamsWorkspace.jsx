import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  Pencil,
  Plus,
  Save,
  Ticket,
  Trash2,
  X,
  Loader2,
} from 'lucide-react';
import { api, downloadPdf } from '../api';
import { SkeletonTable } from './Skeleton';
import LoadingButton from './LoadingButton';

const DEFAULT_INSTRUCTIONS = [
  'Bring this Hall Ticket to the exam hall for every paper.',
  'Report to the exam hall at least 15 minutes before the scheduled time.',
  'Electronic gadgets and unauthorized materials are strictly prohibited.',
];

export default function ExamsWorkspace({
  examNames,
  setExamNames,
  classes,
  subjects,
  academicYears = [],
  activeYearId = '',
  setBanner,
  onJumpToHallTickets,
  onJumpToClassSlips,
}) {
  const [selectedExam, setSelectedExam] = useState(null);
  const [detailMode, setDetailMode] = useState('timetable'); // 'timetable' | 'marks'
  const [examSchedules, setExamSchedules] = useState([]);
  const [activeClassId, setActiveClassId] = useState('');
  const [ttRows, setTtRows] = useState([]);
  const [ttExamCenter, setTtExamCenter] = useState('Falahiyya Madrasa Exam Hall');
  const [ttInstructions, setTtInstructions] = useState(DEFAULT_INSTRUCTIONS.join('\n'));
  const [saving, setSaving] = useState(false);
  const [pdfLoading, setPdfLoading] = useState('');

  // Marks entry state (inside selected exam + class)
  const [classStudents, setClassStudents] = useState([]);
  const [loadingMarksList, setLoadingMarksList] = useState(false);
  const marksDialogRef = useRef(null);
  const [marksStudent, setMarksStudent] = useState(null);
  const [studentMarks, setStudentMarks] = useState([]);
  const [marksError, setMarksError] = useState('');
  const [newMark, setNewMark] = useState({ subjectId: '', totalMark: 50, obtainedMark: '' });

  // Create / Edit Exam Modal
  const examDialogRef = useRef(null);
  const [editingExam, setEditingExam] = useState(null);
  const [examForm, setExamForm] = useState({
    name: '',
    academicYear: '',
    examCenter: 'Falahiyya Madrasa Exam Hall',
    instructions: DEFAULT_INSTRUCTIONS.join('\n'),
  });

  // Delete Exam Confirm
  const deleteExamDialogRef = useRef(null);
  const [deletingExam, setDeletingExam] = useState(null);

  // Subject lookup map
  const subjectMap = new Map(subjects.map((s) => [String(s._id), s.subjectName]));

  function formatSubjectsTitle(subIds) {
    return subIds.map((id) => subjectMap.get(String(id))).filter(Boolean).join(' & ');
  }

  async function loadSchedulesForExam(examId) {
    try {
      const list = await api.getSchedules(examId, '');
      setExamSchedules(list);
      return list;
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
      return [];
    }
  }

  async function openExamDetails(exam) {
    setSelectedExam(exam);
    setDetailMode('timetable');
    setBanner({ type: '', text: '' });
    const list = await loadSchedulesForExam(exam._id);
    const firstClassId = classes[0]?._id || '';
    setActiveClassId(firstClassId);
    if (firstClassId) {
      syncClassTabState(exam, firstClassId, list);
    }
  }

  function syncClassTabState(exam, classId, schedulesList = examSchedules) {
    const cls = classes.find((c) => c._id === classId);
    const clsSubjects = cls?.classSubjects || [];
    const defaultTime =
      cls?.classTime?.start && cls?.classTime?.end
        ? `${cls.classTime.start} - ${cls.classTime.end}`
        : '';

    const existing = schedulesList.find((s) => String(s.classId) === String(classId));

    setTtExamCenter(
      existing?.examCenter || exam?.examCenter || 'Falahiyya Madrasa Exam Hall'
    );
    const instrList = existing?.instructions?.length
      ? existing.instructions
      : exam?.instructions?.length
      ? exam.instructions
      : DEFAULT_INSTRUCTIONS;
    setTtInstructions(instrList.join('\n'));

    if (existing && Array.isArray(existing.timetable) && existing.timetable.length > 0) {
      setTtRows(
        existing.timetable.map((item) => {
          const subs =
            item.subjectIds && item.subjectIds.length > 0
              ? item.subjectIds.map((s) => String(s._id || s))
              : item.subjectId
              ? [String(item.subjectId._id || item.subjectId)]
              : [];
          return {
            paperTitle: item.paperTitle || formatSubjectsTitle(subs),
            subjectIds: subs,
            date: item.date || '',
            time: item.time || defaultTime,
          };
        })
      );
    } else {
      setTtRows(
        clsSubjects.map((sub) => ({
          paperTitle: sub.subjectName || '',
          subjectIds: [String(sub._id)],
          date: '',
          time: defaultTime,
        }))
      );
    }
  }

  function handleSelectClassTab(classId) {
    setActiveClassId(classId);
    syncClassTabState(selectedExam, classId);
    if (detailMode === 'marks') {
      loadClassStudentsForMarks(classId);
    }
  }

  async function loadClassStudentsForMarks(classId, examId = selectedExam?._id) {
    if (!classId) return;
    setLoadingMarksList(true);
    try {
      const data = await api.getClassResults(classId, examId);
      setClassStudents(data.rows || []);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoadingMarksList(false);
    }
  }

  async function openMarksModal(student) {
    setMarksStudent(student);
    setStudentMarks([]);
    setMarksError('');
    const cls = classes.find((c) => c._id === activeClassId);
    const clsSubs = cls?.classSubjects?.length ? cls.classSubjects : subjects;
    marksDialogRef.current?.showModal();
    try {
      const list = await api.getStudentExams(student._id, selectedExam?._id);
      setStudentMarks(list);
      const gradedIds = new Set(
        list.flatMap((m) => (m.subjects || []).map((s) => String(s._id || s)))
      );
      const nextSub = clsSubs.find((s) => !gradedIds.has(String(s._id)));
      setNewMark({
        subjectId: nextSub ? nextSub._id : '',
        totalMark: 50,
        obtainedMark: '',
      });
    } catch (err) {
      setMarksError(err.message);
    }
  }

  async function handleAddMark(e) {
    e.preventDefault();
    setMarksError('');
    if (!marksStudent || !newMark.subjectId) return;
    const total = Number(newMark.totalMark);
    const obtained = Number(newMark.obtainedMark);
    if (total <= 0) {
      setMarksError('Max mark must be greater than 0.');
      return;
    }
    if (obtained < 0 || obtained > total) {
      setMarksError(`Obtained mark cannot exceed Max mark (${total}).`);
      return;
    }
    try {
      const created = await api.addStudentExam({
        studentId: marksStudent._id,
        examNameId: selectedExam?._id,
        subjectId: newMark.subjectId,
        totalMark: total,
        obtainedMark: obtained,
      });
      const nextList = [...studentMarks, created];
      setStudentMarks(nextList);

      const cls = classes.find((c) => c._id === activeClassId);
      const clsSubs = cls?.classSubjects?.length ? cls.classSubjects : subjects;
      const gradedIds = new Set(
        nextList.flatMap((m) => (m.subjects || []).map((s) => String(s._id || s)))
      );
      const nextSub = clsSubs.find((s) => !gradedIds.has(String(s._id)));
      setNewMark((m) => ({
        ...m,
        subjectId: nextSub ? nextSub._id : '',
        obtainedMark: '',
      }));
      await loadClassStudentsForMarks(activeClassId, selectedExam?._id);
    } catch (err) {
      setMarksError(err.message);
    }
  }

  async function handleDeleteMark(id) {
    setMarksError('');
    try {
      await api.deleteStudentExam(id);
      const nextList = studentMarks.filter((m) => m._id !== id);
      setStudentMarks(nextList);

      const cls = classes.find((c) => c._id === activeClassId);
      const clsSubs = cls?.classSubjects?.length ? cls.classSubjects : subjects;
      const gradedIds = new Set(
        nextList.flatMap((m) => (m.subjects || []).map((s) => String(s._id || s)))
      );
      if (!newMark.subjectId) {
        const nextSub = clsSubs.find((s) => !gradedIds.has(String(s._id)));
        if (nextSub) setNewMark((m) => ({ ...m, subjectId: nextSub._id }));
      }
      await loadClassStudentsForMarks(activeClassId, selectedExam?._id);
    } catch (err) {
      setMarksError(err.message);
    }
  }

  function openCreateExamModal() {
    setEditingExam(null);
    const activeYr = academicYears.find((y) => String(y._id) === String(activeYearId));
    setExamForm({
      name: '',
      academicYearId: activeYr?._id || '',
      academicYear: activeYr?.name || String(new Date().getFullYear()),
      examCenter: 'Falahiyya Madrasa Exam Hall',
      instructions: DEFAULT_INSTRUCTIONS.join('\n'),
    });
    examDialogRef.current?.showModal();
  }

  function openEditExamModal(exam) {
    setEditingExam(exam);
    setExamForm({
      name: exam.name || '',
      academicYearId: exam.academicYearId || activeYearId || '',
      academicYear: exam.academicYear || '',
      examCenter: exam.examCenter || 'Falahiyya Madrasa Exam Hall',
      instructions: (exam.instructions?.length ? exam.instructions : DEFAULT_INSTRUCTIONS).join('\n'),
    });
    examDialogRef.current?.showModal();
  }

  async function handleSaveExam(e) {
    e.preventDefault();
    if (!examForm.name.trim()) return;
    const yrObj = academicYears.find((y) => String(y._id) === String(examForm.academicYearId));
    const payload = {
      name: examForm.name.trim(),
      academicYearId: examForm.academicYearId || undefined,
      academicYear: yrObj?.name || examForm.academicYear.trim(),
      examCenter: examForm.examCenter.trim() || 'Falahiyya Madrasa Exam Hall',
      instructions: examForm.instructions
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    try {
      if (editingExam) {
        const updated = await api.updateExamName(editingExam._id, payload);
        setExamNames((prev) => prev.map((ex) => (ex._id === updated._id ? updated : ex)));
        if (selectedExam?._id === updated._id) {
          setSelectedExam(updated);
          setTtExamCenter(updated.examCenter || ttExamCenter);
        }
        setBanner({ type: 'success', text: `Updated exam "${updated.name}"` });
      } else {
        const created = await api.createExamName(payload);
        setExamNames((prev) => [...prev, created]);
        setBanner({ type: 'success', text: `Created exam "${created.name}"` });
        examDialogRef.current?.close();
        await openExamDetails(created);
        return;
      }
      examDialogRef.current?.close();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  async function handleDeleteExam() {
    if (!deletingExam) return;
    try {
      await api.deleteExamName(deletingExam._id);
      setExamNames((prev) => prev.filter((ex) => ex._id !== deletingExam._id));
      if (selectedExam?._id === deletingExam._id) setSelectedExam(null);
      deleteExamDialogRef.current?.close();
      setBanner({ type: 'success', text: `Deleted exam "${deletingExam.name}"` });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  function handleAddPaperRow() {
    const cls = classes.find((c) => c._id === activeClassId);
    const defaultTime =
      cls?.classTime?.start && cls?.classTime?.end
        ? `${cls.classTime.start} - ${cls.classTime.end}`
        : '';
    setTtRows((prev) => [...prev, { paperTitle: '', subjectIds: [], date: '', time: defaultTime }]);
  }

  function handleLoadClassSubjects() {
    const cls = classes.find((c) => c._id === activeClassId);
    const clsSubjects = cls?.classSubjects || [];
    const defaultTime =
      cls?.classTime?.start && cls?.classTime?.end
        ? `${cls.classTime.start} - ${cls.classTime.end}`
        : '';
    setTtRows(
      clsSubjects.map((sub) => ({
        paperTitle: sub.subjectName || '',
        subjectIds: [String(sub._id)],
        date: '',
        time: defaultTime,
      }))
    );
  }

  function addSubjectToRow(rowIdx, subId) {
    if (!subId) return;
    setTtRows((prev) =>
      prev.map((row, idx) => {
        if (idx !== rowIdx) return row;
        if (row.subjectIds.includes(subId)) return row;
        const prevAuto = formatSubjectsTitle(row.subjectIds);
        const nextIds = [...row.subjectIds, subId];
        const shouldAutoUpdate = !row.paperTitle.trim() || row.paperTitle.trim() === prevAuto;
        return {
          ...row,
          subjectIds: nextIds,
          paperTitle: shouldAutoUpdate ? formatSubjectsTitle(nextIds) : row.paperTitle,
        };
      })
    );
  }

  function removeSubjectFromRow(rowIdx, subId) {
    setTtRows((prev) =>
      prev.map((row, idx) => {
        if (idx !== rowIdx) return row;
        const prevAuto = formatSubjectsTitle(row.subjectIds);
        const nextIds = row.subjectIds.filter((id) => id !== subId);
        const shouldAutoUpdate = !row.paperTitle.trim() || row.paperTitle.trim() === prevAuto;
        return {
          ...row,
          subjectIds: nextIds,
          paperTitle: shouldAutoUpdate ? formatSubjectsTitle(nextIds) : row.paperTitle,
        };
      })
    );
  }

  async function handleSaveClassTimetable(e) {
    e.preventDefault();
    if (!selectedExam || !activeClassId) return;
    setSaving(true);
    setBanner({ type: '', text: '' });
    try {
      const instructions = ttInstructions
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const saved = await api.saveSchedule({
        examNameId: selectedExam._id,
        classId: activeClassId,
        examCenter: ttExamCenter.trim() || 'Falahiyya Madrasa Exam Hall',
        instructions,
        timetable: ttRows.map((r) => ({
          paperTitle: r.paperTitle.trim(),
          subjectIds: r.subjectIds,
          date: r.date.trim(),
          time: r.time.trim(),
        })),
      });

      setExamSchedules((prev) => {
        const idx = prev.findIndex((s) => String(s.classId) === String(activeClassId));
        if (idx >= 0) {
          return prev.map((s, i) => (i === idx ? saved : s));
        }
        return [...prev, saved];
      });

      const clsName = classes.find((c) => c._id === activeClassId)?.classNumber || '';
      setBanner({
        type: 'success',
        text: `Saved timetable for ${selectedExam.name} — Class ${clsName}`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function handlePublishExam(exam) {
    try {
      const updated = await api.publishExamResult(exam._id);
      setExamNames((prev) =>
        prev.map((ex) => ({
          ...ex,
          isPublishedResult: String(ex._id) === String(updated._id),
        }))
      );
      if (selectedExam?._id === updated._id) {
        setSelectedExam(updated);
      }
      setBanner({
        type: 'success',
        text: `"${updated.name}" is now set as the active Exam on the Public Results page.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }

  // Load schedule counts on mount for Exams list
  const [allSchedules, setAllSchedules] = useState([]);
  useEffect(() => {
    api.getSchedules('', '').then(setAllSchedules).catch(() => {});
  }, [examSchedules]);

  // =========================================================
  // LEVEL 1: EXAMS LIST
  // =========================================================
  if (!selectedExam) {
    return (
      <div>
        <div className="card" style={{ marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Examinations</h2>
              <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Create an exam or select an existing exam to configure class-wise timetables, hall tickets, and class slips.
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={openCreateExamModal}>
              <Plus size={17} /> Create Exam
            </button>
          </div>
        </div>

        <div className="grid-3">
          {examNames.map((ex) => {
            const configuredCount = allSchedules.filter(
              (s) => String(s.examNameId) === String(ex._id) && (s.timetable?.length || 0) > 0
            ).length;

            return (
              <div key={ex._id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{ex.name}</h3>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      {ex.academicYear ? `Year: ${ex.academicYear} • ` : ''}
                      {ex.examCenter || 'Falahiyya Madrasa Exam Hall'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                    <span className="badge badge-primary">
                      {configuredCount} / {classes.length} Classes
                    </span>
                    {ex.isPublishedResult && (
                      <span className="badge badge-success">Public Result Active</span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: 'auto', paddingTop: '0.4rem', borderTop: '1px solid var(--border)' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ flex: 1 }}
                    onClick={() => openExamDetails(ex)}
                  >
                    <CalendarClock size={15} /> Manage Timetable
                  </button>
                  {!ex.isPublishedResult && (
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      title="Set as Active Public Result Exam"
                      onClick={() => handlePublishExam(ex)}
                    >
                      <Award size={14} /> Set Result
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    title="Edit Exam Details"
                    onClick={() => openEditExamModal(ex)}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    title="Delete Exam"
                    onClick={() => {
                      setDeletingExam(ex);
                      deleteExamDialogRef.current?.showModal();
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Create / Edit Exam Modal */}
        <dialog ref={examDialogRef} aria-labelledby="exam-dialog-title">
          <div className="dialog-header">
            <h2 id="exam-dialog-title">{editingExam ? 'Edit Exam Details' : 'Create New Exam'}</h2>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => examDialogRef.current?.close()}>
              Close
            </button>
          </div>
          <form onSubmit={handleSaveExam}>
            <div className="dialog-body">
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="ex-name">Exam Name *</label>
                  <input
                    id="ex-name"
                    required
                    value={examForm.name}
                    onChange={(e) => setExamForm({ ...examForm, name: e.target.value })}
                    placeholder="e.g. Midterm Exam 2026"
                  />
                </div>
                <div className="field">
                  <label htmlFor="ex-year">Academic Year</label>
                  <select
                    id="ex-year"
                    value={examForm.academicYearId || ''}
                    onChange={(e) => {
                      const yObj = academicYears.find((y) => String(y._id) === String(e.target.value));
                      setExamForm({
                        ...examForm,
                        academicYearId: e.target.value,
                        academicYear: yObj?.name || '',
                      });
                    }}
                  >
                    {academicYears.map((y) => (
                      <option key={y._id} value={y._id}>
                        {y.name} {y.isActive ? '(Active)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="ex-center">Default Exam Center</label>
                <input
                  id="ex-center"
                  value={examForm.examCenter}
                  onChange={(e) => setExamForm({ ...examForm, examCenter: e.target.value })}
                />
              </div>
              <div className="field" style={{ marginBlockEnd: 0 }}>
                <label htmlFor="ex-instr">Default Instructions (one per line)</label>
                <textarea
                  id="ex-instr"
                  rows={3}
                  value={examForm.instructions}
                  onChange={(e) => setExamForm({ ...examForm, instructions: e.target.value })}
                />
              </div>
            </div>
            <div className="dialog-footer">
              <button type="button" className="btn btn-secondary" onClick={() => examDialogRef.current?.close()}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                {editingExam ? 'Save Changes' : 'Create Exam'}
              </button>
            </div>
          </form>
        </dialog>

        {/* Delete Exam Modal */}
        <dialog ref={deleteExamDialogRef} aria-labelledby="del-exam-title">
          <div className="dialog-header">
            <h2 id="del-exam-title">Delete Exam?</h2>
          </div>
          <div className="dialog-body">
            <p style={{ margin: 0 }}>
              Delete <strong>{deletingExam?.name}</strong> and all its saved class timetables?
            </p>
          </div>
          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => deleteExamDialogRef.current?.close()}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={handleDeleteExam}>
              Delete Exam
            </button>
          </div>
        </dialog>
      </div>
    );
  }

  // =========================================================
  // LEVEL 2: EXAM DETAILS -> CLASS-BY-CLASS TIMETABLE
  // =========================================================
  const activeClass = classes.find((c) => c._id === activeClassId);
  const classSubjectsOnly = activeClass?.classSubjects || [];
  const usedSubjectIds = new Set(ttRows.flatMap((r) => r.subjectIds.map(String)));
  const availableSubjects = classSubjectsOnly.filter((s) => !usedSubjectIds.has(String(s._id)));

  return (
    <div>
      {/* Breadcrumb + Exam Details Header */}
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setSelectedExam(null)}
            >
              <ArrowLeft size={15} /> All Exams
            </button>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{selectedExam.name}</h2>
              <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                {selectedExam.academicYear ? `Year ${selectedExam.academicYear} • ` : ''}
                {selectedExam.examCenter || 'Falahiyya Madrasa Exam Hall'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${detailMode === 'timetable' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setDetailMode('timetable')}
            >
              <CalendarClock size={15} /> Timetable
            </button>
            <button
              type="button"
              className={`btn btn-sm ${detailMode === 'marks' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setDetailMode('marks');
                loadClassStudentsForMarks(activeClassId);
              }}
            >
              <BookOpen size={15} /> Add / Manage Marks
            </button>
            <button
              type="button"
              className={`btn btn-sm ${selectedExam.isPublishedResult ? 'btn-secondary' : 'btn-primary'}`}
              disabled={selectedExam.isPublishedResult}
              onClick={() => handlePublishExam(selectedExam)}
            >
              <Award size={15} />
              {selectedExam.isPublishedResult ? 'Public Result Active' : 'Set as Public Result'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => openEditExamModal(selectedExam)}
            >
              <Pencil size={14} /> Edit Exam
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => onJumpToHallTickets(selectedExam._id, activeClassId)}
            >
              <Ticket size={15} /> Hall Tickets
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => onJumpToClassSlips(selectedExam._id, activeClassId)}
            >
              <ClipboardList size={15} /> Class Slips
            </button>
          </div>
        </div>
      </div>

      {/* Class Selector Tabs (Every Class) */}
      <div className="card" style={{ marginBottom: '1.25rem', padding: '0.9rem 1.1rem' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.55rem' }}>
          Select Class Timetable
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {classes.map((c) => {
            const isConfigured = examSchedules.some(
              (s) => String(s.classId) === String(c._id) && (s.timetable?.length || 0) > 0
            );
            const isActive = c._id === activeClassId;
            return (
              <button
                key={c._id}
                type="button"
                className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleSelectClassTab(c._id)}
              >
                <span>Class {c.classNumber}</span>
                {isConfigured && (
                  <CheckCircle2
                    size={14}
                    color={isActive ? '#a7f3d0' : 'var(--success)'}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Timetable Builder for Selected Class */}
      {activeClass && detailMode === 'timetable' && (
        <form onSubmit={handleSaveClassTimetable} className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.08rem' }}>
                Class {activeClass.classNumber} — Timetable
              </h3>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Add multiple subjects to the same row when two subjects share one paper on the same day.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-sm btn-secondary" onClick={handleLoadClassSubjects}>
                Reset to Class Subjects
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleAddPaperRow}>
                <Plus size={15} /> Add Paper Row
              </button>
            </div>
          </div>

          <div className="grid-2" style={{ marginBottom: '1rem' }}>
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="cls-tt-center">Exam Center (for Class {activeClass.classNumber})</label>
              <input
                id="cls-tt-center"
                value={ttExamCenter}
                onChange={(e) => setTtExamCenter(e.target.value)}
              />
            </div>
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="cls-tt-instr">Instructions (one per line)</label>
              <textarea
                id="cls-tt-instr"
                rows={2}
                value={ttInstructions}
                onChange={(e) => setTtInstructions(e.target.value)}
              />
            </div>
          </div>

          <div tabIndex={0} role="region" aria-label="Class timetable table" className="table-wrapper" style={{ marginBottom: '1rem', maxBlockSize: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '44px' }}>#</th>
                  <th style={{ width: '155px' }}>Exam Date</th>
                  <th style={{ width: '175px' }}>Exam Time</th>
                  <th style={{ minWidth: '280px' }}>Subject(s) in Paper</th>
                  <th style={{ width: '210px' }}>Paper Title</th>
                  <th style={{ width: '64px' }}></th>
                </tr>
              </thead>
              <tbody>
                {ttRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                      No papers yet. Click &ldquo;Add Paper Row&rdquo; or &ldquo;Reset to Class Subjects&rdquo;.
                    </td>
                  </tr>
                ) : (
                  ttRows.map((row, idx) => (
                    <tr key={idx}>
                      <td>{idx + 1}</td>
                      <td>
                        <input
                          type="date"
                          aria-label={`Paper ${idx + 1} date`}
                          value={row.date}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTtRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, date: val } : r))
                            );
                          }}
                          style={{ padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--border-strong)', width: '100%' }}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          aria-label={`Paper ${idx + 1} time`}
                          value={row.time}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTtRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, time: val } : r))
                            );
                          }}
                          placeholder="09:30 - 11:30"
                          style={{ padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--border-strong)', width: '100%' }}
                        />
                      </td>
                      <td style={{ whiteSpace: 'normal' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
                          {row.subjectIds.map((sid) => (
                            <span
                              key={sid}
                              className="badge badge-primary"
                              style={{ gap: '0.3rem', padding: '0.25rem 0.5rem' }}
                            >
                              {subjectMap.get(sid) || 'Subject'}
                              <button
                                type="button"
                                aria-label={`Remove ${subjectMap.get(sid) || 'subject'}`}
                                onClick={() => removeSubjectFromRow(idx, sid)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  color: 'inherit',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                }}
                              >
                                <X size={13} />
                              </button>
                            </span>
                          ))}

                          {availableSubjects.length > 0 && (
                            <select
                              aria-label={`Add subject to paper ${idx + 1}`}
                              value=""
                              onChange={(e) => addSubjectToRow(idx, e.target.value)}
                              style={{
                                padding: '0.28rem 0.5rem',
                                borderRadius: '6px',
                                border: '1px dashed var(--border-strong)',
                                fontSize: '0.8rem',
                                background: '#fff',
                              }}
                            >
                              <option value="">+ Add Subject</option>
                              {availableSubjects.map((s) => (
                                <option key={s._id} value={s._id}>
                                  {s.subjectName}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>
                      <td>
                        <input
                          type="text"
                          aria-label={`Paper ${idx + 1} title`}
                          value={row.paperTitle}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTtRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, paperTitle: val } : r))
                            );
                          }}
                          placeholder="Auto from subject(s)"
                          style={{ padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--border-strong)', width: '100%' }}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          title="Remove Paper Row"
                          onClick={() => setTtRows((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <LoadingButton
              type="submit"
              className="btn btn-primary"
              loading={saving}
              loadingText="Saving..."
              icon={Save}
            >
              {`Save Class ${activeClass.classNumber} Timetable`}
            </LoadingButton>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={pdfLoading === 'ht'}
                onClick={async () => {
                  setPdfLoading('ht');
                  try {
                    await downloadPdf(
                      `/admin/hall-tickets/class/${encodeURIComponent(activeClassId)}/pdf?examNameId=${encodeURIComponent(selectedExam._id)}`,
                      `hall-tickets-${activeClass.classNumber.replace(/\s+/g, '-')}.pdf`
                    );
                  } catch (err) {
                    setBanner({ type: 'error', text: err.message });
                  } finally {
                    setPdfLoading('');
                  }
                }}
              >
                {pdfLoading === 'ht' ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
                {pdfLoading === 'ht' ? 'Generating PDF...' : 'Hall Tickets PDF'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={pdfLoading === 'slip'}
                onClick={async () => {
                  setPdfLoading('slip');
                  try {
                    await downloadPdf(
                      `/public/class-slip/${encodeURIComponent(activeClassId)}/pdf?examNameId=${encodeURIComponent(selectedExam._id)}`,
                      `class-slip-${activeClass.classNumber.replace(/\s+/g, '-')}.pdf`
                    );
                  } catch (err) {
                    setBanner({ type: 'error', text: err.message });
                  } finally {
                    setPdfLoading('');
                  }
                }}
              >
                {pdfLoading === 'slip' ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
                {pdfLoading === 'slip' ? 'Generating PDF...' : 'Class Slip PDF'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Marks Entry for Selected Class */}
      {activeClass && detailMode === 'marks' && (
        <div className="card">
          <div style={{ marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.08rem' }}>
              Class {activeClass.classNumber} — Exam Marks Entry
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Add or update subject marks for students in Class {activeClass.classNumber}.
            </p>
          </div>

          {loadingMarksList ? (
            <SkeletonTable rows={6} cols={7} />
          ) : (
            <div tabIndex={0} role="region" aria-label="Class marks table" className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Roll</th>
                    <th>Reg No</th>
                    <th>Student Name</th>
                    <th>Subjects Graded</th>
                    <th>Total Marks</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {classStudents.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                        No students in this class.
                      </td>
                    </tr>
                  ) : (
                    classStudents.map((row) => (
                    <tr key={row.student._id}>
                      <td>{row.student.rollNo}</td>
                      <td>
                        <span className="badge badge-primary">{row.student.regNo}</span>
                      </td>
                      <th>{row.student.name}</th>
                      <td>{row.subjects.length}</td>
                      <td>
                        <strong>{row.totalObtained}</strong> / {row.totalMax}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            row.status === 'PASS'
                              ? 'badge-success'
                              : row.status === 'FAIL'
                              ? 'badge-danger'
                              : 'badge-neutral'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => openMarksModal(row.student)}
                        >
                          <BookOpen size={14} /> Add / Edit Marks
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
          )}
        </div>
      )}

      {/* Manage Student Marks Modal */}
      <dialog ref={marksDialogRef} aria-labelledby="exam-marks-dialog-title" style={{ maxWidth: '640px' }}>
        <div className="dialog-header">
          <h2 id="exam-marks-dialog-title">
            Marks — {marksStudent?.name} (Reg {marksStudent?.regNo})
          </h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => marksDialogRef.current?.close()}>
            Close
          </button>
        </div>
        <div className="dialog-body">
          {marksError && <div className="alert alert-error">{marksError}</div>}

          {(() => {
            const clsSubs = activeClass?.classSubjects?.length ? activeClass.classSubjects : subjects;
            const gradedIds = new Set(
              studentMarks.flatMap((m) => (m.subjects || []).map((s) => String(s._id || s)))
            );
            const ungradedSubs = clsSubs.filter((s) => !gradedIds.has(String(s._id)));

            if (ungradedSubs.length === 0) {
              return (
                <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
                  All class subjects have been graded for this student. Delete a row below if you want to re-enter it.
                </div>
              );
            }

            return (
              <form onSubmit={handleAddMark} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '1rem' }}>
                <div className="field" style={{ flex: '1 1 180px', marginBlockEnd: 0 }}>
                  <label htmlFor="ex-mk-sub">Subject</label>
                  <select
                    id="ex-mk-sub"
                    required
                    value={newMark.subjectId}
                    onChange={(e) => setNewMark({ ...newMark, subjectId: e.target.value })}
                  >
                    {ungradedSubs.map((s) => (
                      <option key={s._id} value={s._id}>{s.subjectName}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ width: '90px', marginBlockEnd: 0 }}>
                  <label htmlFor="ex-mk-max">Max</label>
                  <input
                    id="ex-mk-max"
                    type="number"
                    required
                    min="1"
                    value={newMark.totalMark}
                    onChange={(e) => setNewMark({ ...newMark, totalMark: e.target.value })}
                  />
                </div>
                <div className="field" style={{ width: '100px', marginBlockEnd: 0 }}>
                  <label htmlFor="ex-mk-obt">Obtained</label>
                  <input
                    id="ex-mk-obt"
                    type="number"
                    required
                    min="0"
                    max={newMark.totalMark || undefined}
                    value={newMark.obtainedMark}
                    onChange={(e) => setNewMark({ ...newMark, obtainedMark: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn btn-primary">
                  <Plus size={16} /> Add Mark
                </button>
              </form>
            );
          })()}

          <table className="doc-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Obtained</th>
                <th>Total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {studentMarks.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No marks recorded yet.
                  </td>
                </tr>
              ) : (
                studentMarks.map((m) => (
                  <tr key={m._id}>
                    <td>{m.subjects?.[0]?.subjectName || 'Subject'}</td>
                    <td><strong>{m.marks?.obtainedMark}</strong></td>
                    <td>{m.marks?.totalMark}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => handleDeleteMark(m._id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </dialog>

      {/* Edit Exam Modal (reused in Level 2) */}
      <dialog ref={examDialogRef} aria-labelledby="exam-dialog-title-2">
        <div className="dialog-header">
          <h2 id="exam-dialog-title-2">Edit Exam Details</h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => examDialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form onSubmit={handleSaveExam}>
          <div className="dialog-body">
            <div className="grid-2">
              <div className="field">
                <label htmlFor="ex-name-2">Exam Name *</label>
                <input
                  id="ex-name-2"
                  required
                  value={examForm.name}
                  onChange={(e) => setExamForm({ ...examForm, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="ex-year-2">Academic Year</label>
                <input
                  id="ex-year-2"
                  value={examForm.academicYear}
                  onChange={(e) => setExamForm({ ...examForm, academicYear: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="ex-center-2">Default Exam Center</label>
              <input
                id="ex-center-2"
                value={examForm.examCenter}
                onChange={(e) => setExamForm({ ...examForm, examCenter: e.target.value })}
              />
            </div>
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="ex-instr-2">Default Instructions (one per line)</label>
              <textarea
                id="ex-instr-2"
                rows={3}
                value={examForm.instructions}
                onChange={(e) => setExamForm({ ...examForm, instructions: e.target.value })}
              />
            </div>
          </div>
          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => examDialogRef.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
