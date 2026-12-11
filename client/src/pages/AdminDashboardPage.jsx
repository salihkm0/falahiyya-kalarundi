import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Plus,
  Pencil,
  Trash2,
  ArrowUpRight,
  Ticket,
  ClipboardList,
  Printer,
  LogOut,
  CheckSquare,
  Download,
  ExternalLink,
  Menu,
  X,
  CalendarClock,
  GraduationCap,
  BookMarked,
  UserCog,
  Loader2,
  CalendarCheck,
  CalendarRange,
  Armchair,
} from 'lucide-react';
import { api, downloadPdf } from '../api';
import { SkeletonCards, SkeletonTable } from '../components/Skeleton';
import LoadingButton from '../components/LoadingButton';

const HallTicketCard = lazy(() => import('../components/HallTicketCard'));
const ClassSlipDoc = lazy(() => import('../components/ClassSlipDoc'));
const ExamsWorkspace = lazy(() => import('../components/ExamsWorkspace'));
const ClassesWorkspace = lazy(() => import('../components/ClassesWorkspace'));
const SubjectsWorkspace = lazy(() => import('../components/SubjectsWorkspace'));
const StaffWorkspace = lazy(() => import('../components/StaffWorkspace'));
const AttendanceWorkspace = lazy(() => import('../components/AttendanceWorkspace'));
const AcademicYearsWorkspace = lazy(() => import('../components/AcademicYearsWorkspace'));
const SeatAllocationWorkspace = lazy(() => import('../components/SeatAllocationWorkspace'));

const EMPTY_STUDENT = {
  name: '',
  regNo: '',
  rollNo: '',
  classNumber: '',
  mobile: '',
  guardian: '',
  place: '',
  gender: 'male',
  dob: '',
};

const TAB_TITLES = {
  overview: 'Dashboard Overview',
  'academic-years': 'Manage Academic Years',
  classes: 'Manage Classes',
  subjects: 'Manage Subjects',
  staff: 'Manage Staff & Admins',
  students: 'Students & Class Promotion',
  attendance: 'Class Attendance',
  exams: 'Exams & Timetables',
  'seat-allocation': 'Exam Seat Allocation',
  'hall-tickets': 'Generate Hall Tickets',
  'class-slips': 'Generate Class Slips',
};

export default function AdminDashboardPage({ user, onLogout }) {
  const [tab, setTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [academicYears, setAcademicYears] = useState([]);
  const [activeYearId, setActiveYearId] = useState('');
  const yearDialogRef = useRef(null);
  const [newYearName, setNewYearName] = useState('');
  const [setNewYearActive, setSetNewYearActive] = useState(true);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [examNames, setExamNames] = useState([]);
  const [students, setStudents] = useState([]);
  const [activeStudentClass, setActiveStudentClass] = useState(null);
  const [filterClass, setFilterClass] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });

  // Student add/edit modal
  const studentDialogRef = useRef(null);
  const [editingStudent, setEditingStudent] = useState(null);
  const [formState, setFormState] = useState(EMPTY_STUDENT);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Promote modal (single or bulk)
  const promoteDialogRef = useRef(null);
  const [promoteIds, setPromoteIds] = useState([]);
  const [targetClassId, setTargetClassId] = useState('');
  const [resetRollNo, setResetRollNo] = useState(true);
  const [promoting, setPromoting] = useState(false);

  // Delete confirm modal
  const deleteDialogRef = useRef(null);
  const [deletingStudent, setDeletingStudent] = useState(null);

  // Hall ticket & Class slip generator state
  const [genClassId, setGenClassId] = useState('');
  const [genExamId, setGenExamId] = useState('');
  const [genRegNo, setGenRegNo] = useState('');
  const [bulkTickets, setBulkTickets] = useState(null);
  const [singleTicket, setSingleTicket] = useState(null);
  const [classSlip, setClassSlip] = useState(null);
  const [newExamName, setNewExamName] = useState('');
  const [genBulkLoading, setGenBulkLoading] = useState(false);
  const [genSingleLoading, setGenSingleLoading] = useState(false);
  const [genSlipLoading, setGenSlipLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState('');

  // Exam timetable setup state
  const [ttExamId, setTtExamId] = useState('');
  const [ttClassId, setTtClassId] = useState('');
  const [ttExamCenter, setTtExamCenter] = useState('Falahiyya Madrasa Exam Hall');
  const [ttInstructions, setTtInstructions] = useState(
    'Bring this Hall Ticket to the exam hall for every paper.\nReport to the exam hall at least 15 minutes before the scheduled time.\nElectronic gadgets and unauthorized materials are strictly prohibited.'
  );
  const [ttRows, setTtRows] = useState([]);
  const [ttSaving, setTtSaving] = useState(false);

  async function refreshAcademicYears() {
    const yrs = await api.getAcademicYears();
    setAcademicYears(yrs);
    const activeYr = yrs.find((y) => y.isActive) || yrs[yrs.length - 1];
    if (activeYr) setActiveYearId(activeYr._id);
  }

  async function refreshStats() {
    const st = await api.getStats();
    setStats(st);
  }

  async function refreshClasses() {
    const cls = await api.getClasses();
    setClasses(cls);
    if (cls.length > 0) {
      setGenClassId((prev) => prev || cls[0]._id);
      setTargetClassId((prev) => prev || cls[0]._id);
    }
  }

  async function refreshSubjects() {
    const subs = await api.getSubjects();
    setSubjects(subs);
  }

  async function refreshExamNames() {
    const exs = await api.getExamNames();
    setExamNames(exs);
    if (exs.length > 0) {
      setGenExamId((prev) => prev || exs[exs.length - 1]._id);
    }
  }

  async function loadTabData(targetTab) {
    try {
      if (targetTab === 'overview') {
        await Promise.all([refreshStats(), refreshAcademicYears()]);
      } else if (targetTab === 'academic-years') {
        await refreshAcademicYears();
      } else if (targetTab === 'classes') {
        await Promise.all([refreshClasses(), refreshSubjects(), refreshStats()]);
      } else if (targetTab === 'subjects') {
        await Promise.all([refreshSubjects(), refreshClasses()]);
      } else if (targetTab === 'students') {
        await Promise.all([refreshClasses(), refreshStats()]);
      } else if (targetTab === 'attendance') {
        await Promise.all([refreshClasses(), refreshAcademicYears()]);
      } else if (targetTab === 'exams') {
        await Promise.all([refreshExamNames(), refreshClasses(), refreshSubjects(), refreshAcademicYears()]);
      } else if (targetTab === 'hall-tickets' || targetTab === 'class-slips' || targetTab === 'seat-allocation') {
        await Promise.all([refreshClasses(), refreshExamNames()]);
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setInitialLoading(false);
    }
  }

  async function loadInitial() {
    await loadTabData(tab);
  }

  useEffect(() => {
    loadTabData(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function handleCreateAcademicYear(e) {
    e.preventDefault();
    if (!newYearName.trim()) return;
    try {
      const created = await api.createAcademicYear({
        name: newYearName.trim(),
        setAsActive: setNewYearActive,
      });
      setNewYearName('');
      yearDialogRef.current?.close();
      await loadInitial();
      setBanner({ type: 'success', text: `Created Academic Year "${created.name}"` });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setInitialLoading(false);
    }
  }

  async function handleSwitchActiveYear(id) {
    try {
      const updated = await api.activateAcademicYear(id);
      await loadInitial();
      setBanner({ type: 'success', text: `Active Academic Year switched to "${updated.name}"` });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setInitialLoading(false);
    }
  }

  async function loadStudents(cls = filterClass, q = search) {
    if (!cls) return;
    setLoading(true);
    try {
      const list = await api.getStudents({ classId: cls, search: q });
      setStudents(list);
      setSelectedIds([]);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!ttExamId || !ttClassId || classes.length === 0) return;
    const cls = classes.find((c) => c._id === ttClassId);
    const clsSubjects = cls?.classSubjects || [];
    const defaultTime =
      cls?.classTime?.start && cls?.classTime?.end
        ? `${cls.classTime.start} - ${cls.classTime.end}`
        : '';

    api
      .getSchedules(ttExamId, ttClassId)
      .then((list) => {
        const existing = list[0];
        if (existing) {
          setTtExamCenter(existing.examCenter || 'Falahiyya Madrasa Exam Hall');
          setTtInstructions(
            (existing.instructions || []).join('\n') ||
              'Bring this Hall Ticket to the exam hall for every paper.\nReport to the exam hall at least 15 minutes before the scheduled time.'
          );
        } else {
          setTtExamCenter('Falahiyya Madrasa Exam Hall');
        }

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
                paperTitle: item.paperTitle || '',
                subjectIds: subs,
                date: item.date || '',
                time: item.time || defaultTime,
              };
            })
          );
        } else {
          setTtRows(
            clsSubjects.map((sub) => ({
              paperTitle: '',
              subjectIds: [String(sub._id)],
              date: '',
              time: defaultTime,
            }))
          );
        }
      })
      .catch(() => {});
  }, [ttExamId, ttClassId, classes]);

  function handleAddPaperRow() {
    const cls = classes.find((c) => c._id === ttClassId);
    const defaultTime =
      cls?.classTime?.start && cls?.classTime?.end
        ? `${cls.classTime.start} - ${cls.classTime.end}`
        : '';
    setTtRows((prev) => [
      ...prev,
      { paperTitle: '', subjectIds: [], date: '', time: defaultTime },
    ]);
  }

  function handleLoadClassSubjects() {
    const cls = classes.find((c) => c._id === ttClassId);
    const clsSubjects = cls?.classSubjects || [];
    const defaultTime =
      cls?.classTime?.start && cls?.classTime?.end
        ? `${cls.classTime.start} - ${cls.classTime.end}`
        : '';
    setTtRows(
      clsSubjects.map((sub) => ({
        paperTitle: '',
        subjectIds: [String(sub._id)],
        date: '',
        time: defaultTime,
      }))
    );
  }

  function toggleRowSubject(rowIdx, subId) {
    const idStr = String(subId);
    setTtRows((prev) =>
      prev.map((row, idx) => {
        if (idx !== rowIdx) return row;
        const exists = row.subjectIds.includes(idStr);
        return {
          ...row,
          subjectIds: exists
            ? row.subjectIds.filter((id) => id !== idStr)
            : [...row.subjectIds, idStr],
        };
      })
    );
  }

  async function handleSaveTimetable(e) {
    e.preventDefault();
    if (!ttExamId || !ttClassId) return;
    setTtSaving(true);
    setBanner({ type: '', text: '' });
    try {
      const instructions = ttInstructions
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.saveSchedule({
        examNameId: ttExamId,
        classId: ttClassId,
        examCenter: ttExamCenter.trim() || 'Falahiyya Madrasa Exam Hall',
        instructions,
        timetable: ttRows.map((r) => ({
          paperTitle: r.paperTitle.trim(),
          subjectIds: r.subjectIds,
          date: r.date.trim(),
          time: r.time.trim(),
        })),
      });
      setBanner({
        type: 'success',
        text: 'Exam timetable saved! Hall Tickets and PDFs will now use this schedule.',
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setTtSaving(false);
    }
  }

  function switchTab(nextTab) {
    setTab(nextTab);
    setSidebarOpen(false);
    setBanner({ type: '', text: '' });
  }

  async function openAddStudent() {
    setEditingStudent(null);
    setFormError('');
    let nextReg = '';
    try {
      const res = await api.getNextRegNo();
      nextReg = res.nextRegNo;
    } catch {
      nextReg = '';
    }
    setFormState({
      ...EMPTY_STUDENT,
      regNo: nextReg,
      classNumber: filterClass || (classes[0]?._id || ''),
    });
    studentDialogRef.current?.showModal();
  }

  function openEditStudent(st) {
    setEditingStudent(st);
    setFormError('');
    setFormState({
      name: st.name || '',
      regNo: st.regNo || '',
      rollNo: st.rollNo ?? '',
      classNumber: st.classNumber?._id || st.classNumber || '',
      mobile: st.mobile ?? '',
      guardian: st.guardian || '',
      place: st.place || '',
      gender: st.gender || 'male',
      dob: st.dob ? String(st.dob).slice(0, 10) : '',
    });
    studentDialogRef.current?.showModal();
  }

  async function handleSaveStudent(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...formState,
        rollNo: Number(formState.rollNo),
        mobile: formState.mobile ? Number(formState.mobile) : undefined,
      };
      if (editingStudent) {
        await api.updateStudent(editingStudent._id, payload);
        setBanner({ type: 'success', text: `Updated ${formState.name} (Reg No: ${formState.regNo})` });
      } else {
        await api.createStudent(payload);
        setBanner({ type: 'success', text: `Added ${formState.name} (Reg No: ${formState.regNo})` });
      }
      studentDialogRef.current?.close();
      await Promise.all([loadStudents(), loadInitial()]);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function openPromote(ids) {
    const selectedDocs = students.filter((s) => ids.includes(s._id));
    const distinctClasses = new Set(
      selectedDocs.map((s) => String(s.classNumber?._id || s.classNumber || ''))
    );
    if (distinctClasses.size > 1) {
      setBanner({
        type: 'error',
        text: 'Promotion only allows students from the same class. Please filter by a single class or select students from one class.',
      });
      return;
    }
    const [srcClassId] = [...distinctClasses];
    const nextClass = classes.find((c) => String(c._id) !== srcClassId);
    if (nextClass) setTargetClassId(nextClass._id);
    setPromoteIds(ids);
    setPromoting(false);
    promoteDialogRef.current?.showModal();
  }

  async function handlePromoteSubmit(e) {
    e.preventDefault();
    if (!targetClassId || promoteIds.length === 0) return;
    setPromoting(true);
    try {
      const res = await api.promoteStudents({
        studentIds: promoteIds,
        targetClassId,
        resetRollNo,
      });
      promoteDialogRef.current?.close();
      setBanner({ type: 'success', text: res.message });
      await Promise.all([loadStudents(), loadInitial()]);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setPromoting(false);
    }
  }

  function openDeleteConfirm(st) {
    setDeletingStudent(st);
    deleteDialogRef.current?.showModal();
  }

  async function handleDeleteConfirm() {
    if (!deletingStudent) return;
    try {
      await api.deleteStudent(deletingStudent._id);
      deleteDialogRef.current?.close();
      setBanner({ type: 'success', text: `Deleted ${deletingStudent.name}` });
      await Promise.all([loadStudents(), loadInitial()]);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setInitialLoading(false);
    }
  }

  function openClassStudents(clsObj) {
    setActiveStudentClass(clsObj);
    setFilterClass(clsObj._id);
    setSearch('');
    setBanner({ type: '', text: '' });
    loadStudents(clsObj._id, '');
  }

  function backToStudentClasses() {
    setActiveStudentClass(null);
    setFilterClass('');
    setSearch('');
    setSelectedIds([]);
  }
  function toggleSelect(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleSelectAll() {
    if (!filterClass) {
      setBanner({
        type: 'error',
        text: 'Please filter by a single class before selecting all students for bulk promotion.',
      });
      return;
    }
    if (selectedIds.length === students.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(students.map((s) => s._id));
    }
  }

  async function handleGenerateBulkHallTickets() {
    if (!genClassId) return;
    setBanner({ type: '', text: '' });
    setSingleTicket(null);
    setGenBulkLoading(true);
    try {
      const data = await api.getBulkHallTickets(genClassId, genExamId);
      setBulkTickets(data);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setGenBulkLoading(false);
    }
  }

  async function handleGenerateSingleHallTicket(e) {
    e.preventDefault();
    if (!genRegNo.trim()) return;
    setBanner({ type: '', text: '' });
    setBulkTickets(null);
    setGenSingleLoading(true);
    try {
      const data = await api.getHallTicket(genRegNo.trim(), genExamId);
      setSingleTicket(data);
    } catch (err) {
      setSingleTicket(null);
      setBanner({ type: 'error', text: err.message });
    } finally {
      setGenSingleLoading(false);
    }
  }

  async function handleGenerateClassSlip() {
    if (!genClassId) return;
    setBanner({ type: '', text: '' });
    setGenSlipLoading(true);
    try {
      const data = await api.getClassSlip(genClassId, genExamId);
      setClassSlip(data);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setGenSlipLoading(false);
    }
  }

  async function handleDownloadPdf(key, path, filename) {
    setPdfLoading(key);
    try {
      await downloadPdf(path, filename);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setPdfLoading('');
    }
  }

  async function handleCreateExamName(e) {
    e.preventDefault();
    if (!newExamName.trim()) return;
    try {
      const created = await api.createExamName(newExamName.trim());
      setExamNames((prev) => [...prev, created]);
      setGenExamId(created._id);
      setTtExamId(created._id);
      setNewExamName('');
      setBanner({ type: 'success', text: `Created exam "${created.name}"` });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setInitialLoading(false);
    }
  }

  return (
    <div className="admin-layout">
      {/* LEFT SIDEBAR */}
      <aside className={`admin-sidebar no-print ${sidebarOpen ? 'open' : ''}`} aria-label="Admin navigation">
        <div className="admin-sidebar-brand">
          <div className="brand-badge">F</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: '0.98rem', lineHeight: 1.2 }}>Falahiyya Admin</div>
            <div style={{ fontSize: '0.75rem', color: '#8db3a4' }}>Examination Portal</div>
          </div>
          <button
            type="button"
            className="admin-mobile-menu-btn btn btn-sm"
            style={{ background: 'transparent', color: '#fff', padding: '0.25rem' }}
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="admin-sidebar-nav">
          <div className="sidebar-section-label">Management</div>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'overview' ? 'active' : ''}`}
            onClick={() => switchTab('overview')}
          >
            <LayoutDashboard size={18} />
            Overview
          </button>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'academic-years' ? 'active' : ''}`}
            onClick={() => switchTab('academic-years')}
          >
            <CalendarRange size={18} />
            Academic Years
          </button>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'classes' ? 'active' : ''}`}
            onClick={() => switchTab('classes')}
          >
            <GraduationCap size={18} />
            Manage Classes
          </button>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'subjects' ? 'active' : ''}`}
            onClick={() => switchTab('subjects')}
          >
            <BookMarked size={18} />
            Manage Subjects
          </button>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'staff' ? 'active' : ''}`}
            onClick={() => switchTab('staff')}
          >
            <UserCog size={18} />
            Manage Staff
          </button>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'students' ? 'active' : ''}`}
            onClick={() => switchTab('students')}
          >
            <Users size={18} />
            Students &amp; Promotion
          </button>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'attendance' ? 'active' : ''}`}
            onClick={() => switchTab('attendance')}
          >
            <CalendarCheck size={18} />
            Attendance
          </button>

          <div className="sidebar-section-label">Exam Documents</div>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'exams' ? 'active' : ''}`}
            onClick={() => switchTab('exams')}
          >
            <CalendarClock size={18} />
            Exams &amp; Timetables
          </button>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'seat-allocation' ? 'active' : ''}`}
            onClick={() => switchTab('seat-allocation')}
          >
            <Armchair size={18} />
            Seat Allocation
          </button>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'hall-tickets' ? 'active' : ''}`}
            onClick={() => switchTab('hall-tickets')}
          >
            <Ticket size={18} />
            Hall Tickets
          </button>
          <button
            type="button"
            className={`sidebar-btn ${tab === 'class-slips' ? 'active' : ''}`}
            onClick={() => switchTab('class-slips')}
          >
            <ClipboardList size={18} />
            Class Slips
          </button>

          <div className="sidebar-section-label">Public Portal</div>
          <Link to="/" className="sidebar-btn">
            <ExternalLink size={18} />
            Public Results Page
          </Link>
        </nav>

        <div className="admin-sidebar-footer">
          <div style={{ fontSize: '0.82rem', color: '#a7c7ba' }}>
            Signed in as <strong style={{ color: '#fff' }}>{user?.name}</strong>
            <div style={{ fontSize: '0.74rem', textTransform: 'uppercase', color: '#7ea395' }}>
              Role: {user?.role}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{
              background: 'rgba(255,255,255,0.1)',
              color: '#fff',
              justifyContent: 'flex-start',
            }}
            onClick={onLogout}
          >
            <LogOut size={16} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* RIGHT MAIN WORKSPACE */}
      <div className="admin-main">
        <header className="admin-topbar no-print">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              type="button"
              className="btn btn-sm btn-secondary admin-mobile-menu-btn"
              aria-label="Open menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={18} />
            </button>
            <h1 style={{ margin: 0, fontSize: '1.2rem' }}>{TAB_TITLES[tab]}</h1>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {academicYears.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <label htmlFor="global-ay-select" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                  Academic Year:
                </label>
                <select
                  id="global-ay-select"
                  value={activeYearId}
                  onChange={(e) => handleSwitchActiveYear(e.target.value)}
                  style={{ padding: '0.35rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border-strong)', fontSize: '0.84rem', fontWeight: 600 }}
                >
                  {academicYears.map((y) => (
                    <option key={y._id} value={y._id}>
                      {y.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  title="Create New Academic Year"
                  onClick={() => yearDialogRef.current?.showModal()}
                >
                  <Plus size={14} /> Year
                </button>
              </div>
            )}
            {tab === 'students' && (
              <button type="button" className="btn btn-sm btn-primary" onClick={openAddStudent}>
                <Plus size={16} /> Add Student
              </button>
            )}
          </div>
        </header>

        <div className="admin-workspace">
          {banner.text && (
            <div
              className={`alert no-print ${banner.type === 'error' ? 'alert-error' : 'alert-success'}`}
              role="status"
            >
              {banner.text}
            </div>
          )}

          <Suspense
            fallback={
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <SkeletonCards count={4} />
                <SkeletonTable rows={6} cols={5} />
              </div>
            }
          >

          {/* OVERVIEW TAB */}
          {tab === 'overview' && (
            <div>
              {initialLoading && !stats ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <SkeletonCards count={4} />
                  <SkeletonTable rows={6} cols={4} />
                </div>
              ) : stats && (
                <>
                  <div className="grid-4" style={{ marginBottom: '1.25rem' }}>
                    <div className="card">
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>TOTAL STUDENTS</div>
                      <div style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--primary)' }}>{stats.totalStudents}</div>
                    </div>
                    <div className="card">
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>CLASSES</div>
                      <div style={{ fontSize: '1.85rem', fontWeight: 800 }}>{stats.totalClasses}</div>
                    </div>
                    <div className="card">
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>SUBJECTS</div>
                      <div style={{ fontSize: '1.85rem', fontWeight: 800 }}>{stats.totalSubjects}</div>
                    </div>
                    <div className="card">
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>EXAM MARK RECORDS</div>
                      <div style={{ fontSize: '1.85rem', fontWeight: 800 }}>{stats.totalExamRecords}</div>
                    </div>
                  </div>

                  <div className="card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                      <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Class-wise Summary</h2>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => switchTab('students')}>
                        Manage Students
                      </button>
                    </div>
                    <div tabIndex={0} role="region" aria-label="Class breakdown" className="table-wrapper">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Class</th>
                            <th>Students</th>
                            <th>Subjects</th>
                            <th>Quick Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.classBreakdown.map((c) => (
                            <tr key={c._id}>
                              <th>Class {c.classNumber}</th>
                              <td><strong>{c.studentCount}</strong></td>
                              <td>{c.subjectCount}</td>
                              <td>
                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-secondary"
                                    onClick={() => {
                                      setFilterClass(c._id);
                                      loadStudents(c._id, search);
                                      switchTab('students');
                                    }}
                                  >
                                    View Students
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-secondary"
                                    onClick={() => {
                                      setGenClassId(c._id);
                                      switchTab('hall-tickets');
                                    }}
                                  >
                                    Hall Tickets
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-secondary"
                                    onClick={() => {
                                      setGenClassId(c._id);
                                      switchTab('class-slips');
                                    }}
                                  >
                                    Class Slip
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ACADEMIC YEARS TAB */}
          {tab === 'academic-years' && (
            <AcademicYearsWorkspace
              academicYears={academicYears}
              onYearsChanged={loadInitial}
              setBanner={setBanner}
            />
          )}

          {/* MANAGE CLASSES TAB */}
          {tab === 'classes' && (
            <ClassesWorkspace
              classes={classes}
              subjects={subjects}
              stats={stats}
              onClassesChanged={loadInitial}
              onOpenClassStudents={(clsId) => {
                const found = classes.find((c) => String(c._id) === String(clsId));
                if (found) {
                  openClassStudents(found);
                } else {
                  setFilterClass(clsId);
                  loadStudents(clsId, '');
                }
                switchTab('students');
              }}
              setBanner={setBanner}
            />
          )}

          {/* MANAGE SUBJECTS TAB */}
          {tab === 'subjects' && (
            <SubjectsWorkspace
              subjects={subjects}
              classes={classes}
              onSubjectsChanged={loadInitial}
              setBanner={setBanner}
            />
          )}

          {/* MANAGE STAFF TAB */}
          {tab === 'staff' && (
            <StaffWorkspace
              currentUser={user}
              setBanner={setBanner}
              onStaffChanged={loadInitial}
            />
          )}

          {/* ATTENDANCE TAB */}
          {tab === 'attendance' && (
            <AttendanceWorkspace
              classes={classes}
              academicYears={academicYears}
              activeYearId={activeYearId}
              setBanner={setBanner}
            />
          )}

          {/* STUDENTS & PROMOTION TAB */}
          {tab === 'students' && !activeStudentClass && (
            <div>
              <div className="card" style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Select a Class</h2>
                    <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      Click any class card to view its students, add or update details, and run single or bulk promotion.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid-3">
                {classes.map((cls) => {
                  const breakdown = (stats?.classBreakdown || []).find(
                    (b) => String(b._id) === String(cls._id)
                  );
                  const count = breakdown?.studentCount ?? 0;
                  return (
                    <button
                      key={cls._id}
                      type="button"
                      className="card"
                      onClick={() => openClassStudents(cls)}
                      style={{
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.65rem',
                        transition: 'border-color 0.15s, box-shadow 0.15s',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                        <h3 style={{ margin: 0, fontSize: '1.12rem', color: 'var(--text)' }}>
                          Class {cls.classNumber}
                        </h3>
                        <span className="badge badge-primary">{count} Students</span>
                      </div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                        Teacher: <strong>{cls.classTeacher?.name || 'Unassigned'}</strong>
                      </div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary)', marginTop: '0.2rem' }}>
                        View Students &rarr;
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'students' && activeStudentClass && (
            <div className="card no-print">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm btn-secondary" onClick={backToStudentClasses}>
                    &larr; All Classes
                  </button>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                      Class {activeStudentClass.classNumber} — Students ({students.length})
                    </h2>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Teacher: {activeStudentClass.classTeacher?.name || 'Unassigned'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => openPromote(selectedIds)}
                    >
                      <ArrowUpRight size={17} />
                      Bulk Promote ({selectedIds.length})
                    </button>
                  )}
                </div>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <search style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <input
                    type="search"
                    aria-label="Search students in class"
                    value={search}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearch(val);
                      loadStudents(activeStudentClass._id, val);
                    }}
                    placeholder={`Search in Class ${activeStudentClass.classNumber} by name, Reg No, guardian...`}
                    style={{
                      flex: '1 1 260px',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border-strong)',
                    }}
                  />
                </search>
              </div>

              {loading ? (
                <SkeletonTable rows={6} cols={8} />
              ) : students.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                  No students found.
                </div>
              ) : (
                [
                  {
                    title: 'Boys',
                    list: students.filter((s) => s.gender === 'male'),
                  },
                  {
                    title: 'Girls',
                    list: students.filter((s) => s.gender === 'female'),
                  },
                  {
                    title: 'Other',
                    list: students.filter((s) => s.gender !== 'male' && s.gender !== 'female'),
                  },
                ]
                  .filter((group) => group.title !== 'Other' || group.list.length > 0)
                  .map((group) => {
                    const groupIds = group.list.map((s) => s._id);
                    const allGroupSelected =
                      groupIds.length > 0 && groupIds.every((id) => selectedIds.includes(id));

                    function toggleGroupSelectAll() {
                      if (allGroupSelected) {
                        setSelectedIds((prev) => prev.filter((id) => !groupIds.includes(id)));
                      } else {
                        setSelectedIds((prev) => Array.from(new Set([...prev, ...groupIds])));
                      }
                    }

                    return (
                      <div key={group.title} style={{ marginBottom: '1.35rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                          <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span>{group.title}</span>
                            <span className="badge badge-neutral">{group.list.length}</span>
                          </h3>
                        </div>

                        <div tabIndex={0} role="region" aria-label={`${group.title} directory`} className="table-wrapper">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th style={{ width: '40px' }}>
                                  <input
                                    type="checkbox"
                                    aria-label={`Select all ${group.title.toLowerCase()}`}
                                    checked={allGroupSelected}
                                    onChange={toggleGroupSelectAll}
                                  />
                                </th>
                                <th>Reg No</th>
                                <th>Roll</th>
                                <th>Name</th>
                                <th>Class</th>
                                <th>Guardian</th>
                                <th>Mobile</th>
                                <th>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {group.list.length === 0 ? (
                                <tr>
                                  <td colSpan={8} style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)' }}>
                                    No {group.title.toLowerCase()} in this class.
                                  </td>
                                </tr>
                              ) : (
                                group.list.map((st) => (
                                  <tr key={st._id}>
                                    <td>
                                      <input
                                        type="checkbox"
                                        aria-label={`Select ${st.name}`}
                                        checked={selectedIds.includes(st._id)}
                                        onChange={() => toggleSelect(st._id)}
                                      />
                                    </td>
                                    <td>
                                      <span className="badge badge-primary">{st.regNo}</span>
                                    </td>
                                    <td>{st.rollNo}</td>
                                    <th>{st.name}</th>
                                    <td>{st.classNumber?.classNumber || '—'}</td>
                                    <td>{st.guardian || '—'}</td>
                                    <td>{st.mobile || '—'}</td>
                                    <td>
                                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-secondary"
                                          title="Edit Student"
                                          onClick={() => openEditStudent(st)}
                                        >
                                          <Pencil size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-secondary"
                                          title="Promote Student"
                                          onClick={() => openPromote([st._id])}
                                        >
                                          <ArrowUpRight size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-danger"
                                          title="Delete Student"
                                          onClick={() => openDeleteConfirm(st)}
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
                    );
                  })
              )}
            </div>
          )}

          {/* EXAMS & TIMETABLES TAB */}
          {tab === 'exams' && (
            <ExamsWorkspace
              examNames={examNames}
              setExamNames={setExamNames}
              classes={classes}
              subjects={subjects}
              academicYears={academicYears}
              activeYearId={activeYearId}
              setBanner={setBanner}
              onJumpToHallTickets={(examId, clsId) => {
                if (examId) setGenExamId(examId);
                if (clsId) setGenClassId(clsId);
                switchTab('hall-tickets');
              }}
              onJumpToClassSlips={(examId, clsId) => {
                if (examId) setGenExamId(examId);
                if (clsId) setGenClassId(clsId);
                switchTab('class-slips');
              }}
            />
          )}

          {/* SEAT ALLOCATION TAB */}
          {tab === 'seat-allocation' && (
            <SeatAllocationWorkspace
              examNames={examNames}
              classes={classes}
              setBanner={setBanner}
            />
          )}

          {/* HALL TICKETS TAB */}
          {tab === 'hall-tickets' && (
            <div>
              <div className="card no-print" style={{ marginBottom: '1.25rem' }}>
                <form onSubmit={handleCreateExamName} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    aria-label="New exam name"
                    value={newExamName}
                    onChange={(e) => setNewExamName(e.target.value)}
                    placeholder="Add new exam name (e.g. Midterm 2026)"
                    style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-strong)', minWidth: '240px' }}
                  />
                  <button type="submit" className="btn btn-sm btn-secondary">
                    <Plus size={15} /> Add Exam Name
                  </button>
                </form>

                <div className="grid-2">
                  <div style={{ border: '1px solid var(--border)', borderRadius: '10px', padding: '1rem' }}>
                    <h2 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>Bulk Class Hall Tickets</h2>
                    <div className="field">
                      <label htmlFor="bulk-ht-exam">Examination</label>
                      <select id="bulk-ht-exam" value={genExamId} onChange={(e) => setGenExamId(e.target.value)}>
                        {examNames.map((ex) => (
                          <option key={ex._id} value={ex._id}>{ex.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="bulk-ht-class">Class</label>
                      <select id="bulk-ht-class" value={genClassId} onChange={(e) => setGenClassId(e.target.value)}>
                        {classes.map((c) => (
                          <option key={c._id} value={c._id}>Class {c.classNumber}</option>
                        ))}
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary" disabled={genBulkLoading} onClick={handleGenerateBulkHallTickets}>
                        {genBulkLoading ? <Loader2 size={16} className="spin" /> : <Ticket size={16} />}
                        {genBulkLoading ? 'Generating...' : 'Generate All in Class'}
                      </button>
                      {bulkTickets && (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={pdfLoading === 'bulk-ht'}
                            onClick={() =>
                              handleDownloadPdf(
                                'bulk-ht',
                                `/admin/hall-tickets/class/${encodeURIComponent(genClassId)}/pdf${
                                  genExamId ? `?examNameId=${encodeURIComponent(genExamId)}` : ''
                                }`,
                                `hall-tickets-${bulkTickets.classInfo.classNumber.replace(/\s+/g, '-')}.pdf`
                              )
                            }
                          >
                            {pdfLoading === 'bulk-ht' ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
                            {pdfLoading === 'bulk-ht' ? 'Generating PDF...' : 'Download Bulk PDF'}
                          </button>
                          <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                            <Printer size={16} /> Print All ({bulkTickets.students.length})
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <form onSubmit={handleGenerateSingleHallTicket} style={{ border: '1px solid var(--border)', borderRadius: '10px', padding: '1rem' }}>
                    <h2 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>Single Student Hall Ticket</h2>
                    <div className="field">
                      <label htmlFor="single-ht-reg">Register No *</label>
                      <input
                        id="single-ht-reg"
                        type="text"
                        required
                        value={genRegNo}
                        onChange={(e) => setGenRegNo(e.target.value)}
                        placeholder="Enter unique Register No"
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button type="submit" className="btn btn-primary" disabled={genSingleLoading}>
                        {genSingleLoading ? <Loader2 size={16} className="spin" /> : <Ticket size={16} />}
                        {genSingleLoading ? 'Generating...' : 'Generate Ticket'}
                      </button>
                      {singleTicket && (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={pdfLoading === 'single-ht'}
                            onClick={() =>
                              handleDownloadPdf(
                                'single-ht',
                                `/public/hall-ticket/${encodeURIComponent(singleTicket.student.regNo)}/pdf${
                                  genExamId ? `?examNameId=${encodeURIComponent(genExamId)}` : ''
                                }`,
                                `hall-ticket-${singleTicket.student.regNo}.pdf`
                              )
                            }
                          >
                            {pdfLoading === 'single-ht' ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
                            {pdfLoading === 'single-ht' ? 'Generating...' : 'PDF'}
                          </button>
                          <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                            <Printer size={16} /> Print
                          </button>
                        </>
                      )}
                    </div>
                  </form>
                </div>
              </div>

              {singleTicket && (
                <HallTicketCard
                  student={singleTicket.student}
                  classInfo={singleTicket.student.classNumber}
                  examName={singleTicket.examName}
                  schedule={singleTicket.schedule}
                  examController={singleTicket.examController}
                  examRegNo={singleTicket.examRegNo}
                  qrDataUrl={singleTicket.qrDataUrl}
                />
              )}

              {bulkTickets && (
                <div>
                  {bulkTickets.students.map((st, idx) => (
                    <div key={st._id} style={{ marginBottom: '1.5rem' }}>
                      <HallTicketCard
                        student={st}
                        classInfo={bulkTickets.classInfo}
                        examName={bulkTickets.examName}
                        schedule={bulkTickets.schedule}
                        examController={bulkTickets.examController}
                        pageBreak={idx < bulkTickets.students.length - 1}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CLASS SLIPS TAB */}
          {tab === 'class-slips' && (
            <div>
              <div className="card no-print" style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <div className="field" style={{ flex: '1 1 220px', marginBlockEnd: 0 }}>
                    <label htmlFor="adm-cs-class">Class</label>
                    <select id="adm-cs-class" value={genClassId} onChange={(e) => setGenClassId(e.target.value)}>
                      {classes.map((c) => (
                        <option key={c._id} value={c._id}>Class {c.classNumber}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field" style={{ flex: '1 1 220px', marginBlockEnd: 0 }}>
                    <label htmlFor="adm-cs-exam">Examination</label>
                    <select id="adm-cs-exam" value={genExamId} onChange={(e) => setGenExamId(e.target.value)}>
                      {examNames.map((ex) => (
                        <option key={ex._id} value={ex._id}>{ex.name}</option>
                      ))}
                    </select>
                  </div>
                  <button type="button" className="btn btn-primary" disabled={genSlipLoading} onClick={handleGenerateClassSlip}>
                    {genSlipLoading ? <Loader2 size={16} className="spin" /> : <ClipboardList size={16} />}
                    {genSlipLoading ? 'Generating...' : 'Generate Class Slip'}
                  </button>
                  {classSlip && (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={pdfLoading === 'slip'}
                        onClick={() =>
                          handleDownloadPdf(
                            'slip',
                            `/public/class-slip/${encodeURIComponent(genClassId)}/pdf${
                              genExamId ? `?examNameId=${encodeURIComponent(genExamId)}` : ''
                            }`,
                            `class-slip-${classSlip.classInfo.classNumber.replace(/\s+/g, '-')}.pdf`
                          )
                        }
                      >
                        {pdfLoading === 'slip' ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
                        {pdfLoading === 'slip' ? 'Generating PDF...' : 'Download PDF'}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                        <Printer size={16} /> Print Class Slip
                      </button>
                    </>
                  )}
                </div>
              </div>

              {classSlip && (
                <ClassSlipDoc
                  classInfo={classSlip.classInfo}
                  examName={classSlip.examName}
                  schedule={classSlip.schedule}
                  students={classSlip.students}
                />
              )}
            </div>
          )}
          </Suspense>
        </div>
      </div>

      {/* NATIVE DIALOG: ADD / EDIT STUDENT */}
      <dialog ref={studentDialogRef} aria-labelledby="student-dialog-title">
        <div className="dialog-header">
          <h2 id="student-dialog-title">{editingStudent ? 'Update Student' : 'Add New Student'}</h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => studentDialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form onSubmit={handleSaveStudent}>
          <div className="dialog-body">
            {formError && <div className="alert alert-error">{formError}</div>}

            <div className="grid-2">
              <div className="field">
                <label htmlFor="st-regno">Unique Register No *</label>
                <input
                  id="st-regno"
                  required
                  value={formState.regNo}
                  onChange={(e) => setFormState({ ...formState, regNo: e.target.value })}
                  placeholder="Unique Reg No"
                />
              </div>
              <div className="field">
                <label htmlFor="st-roll">Roll No *</label>
                <input
                  id="st-roll"
                  type="number"
                  required
                  min="1"
                  value={formState.rollNo}
                  onChange={(e) => setFormState({ ...formState, rollNo: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="st-name">Student Full Name *</label>
              <input
                id="st-name"
                required
                value={formState.name}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
              />
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="st-class">Class *</label>
                <select
                  id="st-class"
                  required
                  value={formState.classNumber}
                  onChange={(e) => setFormState({ ...formState, classNumber: e.target.value })}
                >
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>Class {c.classNumber}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="st-gender">Gender</label>
                <select
                  id="st-gender"
                  value={formState.gender}
                  onChange={(e) => setFormState({ ...formState, gender: e.target.value })}
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="st-guardian">Guardian Name</label>
                <input
                  id="st-guardian"
                  value={formState.guardian}
                  onChange={(e) => setFormState({ ...formState, guardian: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="st-mobile">Mobile Number</label>
                <input
                  id="st-mobile"
                  type="tel"
                  inputMode="numeric"
                  value={formState.mobile}
                  onChange={(e) => setFormState({ ...formState, mobile: e.target.value })}
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label htmlFor="st-place">Place</label>
                <input
                  id="st-place"
                  value={formState.place}
                  onChange={(e) => setFormState({ ...formState, place: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="st-dob">Date of Birth</label>
                <input
                  id="st-dob"
                  type="date"
                  value={formState.dob}
                  onChange={(e) => setFormState({ ...formState, dob: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => studentDialogRef.current?.close()}>
              Cancel
            </button>
            <LoadingButton
              type="submit"
              className="btn btn-primary"
              loading={saving}
              loadingText="Saving..."
            >
              {editingStudent ? 'Update Student' : 'Add Student'}
            </LoadingButton>
          </div>
        </form>
      </dialog>

      {/* NATIVE DIALOG: SINGLE / BULK CLASS PROMOTION */}
      <dialog ref={promoteDialogRef} aria-labelledby="promote-dialog-title">
        <div className="dialog-header">
          <h2 id="promote-dialog-title">
            {promoteIds.length > 1
              ? `Bulk Class Promotion (${promoteIds.length} Students)`
              : 'Promote Student to Class'}
          </h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => promoteDialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form onSubmit={handlePromoteSubmit}>
          <div className="dialog-body">
            <p style={{ marginTop: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Move {promoteIds.length} selected student(s) to the target class. Unique Register Numbers are preserved.
            </p>
            <div className="field">
              <label htmlFor="promote-target">Target Class *</label>
              <select
                id="promote-target"
                required
                value={targetClassId}
                onChange={(e) => setTargetClassId(e.target.value)}
              >
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>Class {c.classNumber}</option>
                ))}
              </select>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={resetRollNo}
                onChange={(e) => setResetRollNo(e.target.checked)}
              />
              <span>Auto-assign sequential Roll Numbers in the new class</span>
            </label>
          </div>
          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => promoteDialogRef.current?.close()}>
              Cancel
            </button>
            <LoadingButton
              type="submit"
              className="btn btn-primary"
              loading={promoting}
              loadingText="Promoting..."
              icon={CheckSquare}
            >
              Confirm Promotion
            </LoadingButton>
          </div>
        </form>
      </dialog>

      {/* NATIVE DIALOG: CREATE ACADEMIC YEAR */}
      <dialog ref={yearDialogRef} aria-labelledby="ay-dialog-title">
        <div className="dialog-header">
          <h2 id="ay-dialog-title">Create Academic Year</h2>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => yearDialogRef.current?.close()}>
            Close
          </button>
        </div>
        <form onSubmit={handleCreateAcademicYear}>
          <div className="dialog-body">
            <div className="field">
              <label htmlFor="ay-name">Academic Year Name *</label>
              <input
                id="ay-name"
                required
                value={newYearName}
                onChange={(e) => setNewYearName(e.target.value)}
                placeholder="e.g. 2027 - 2028"
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={setNewYearActive}
                onChange={(e) => setSetNewYearActive(e.target.checked)}
              />
              <span>Set as Active Academic Year</span>
            </label>
          </div>
          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" onClick={() => yearDialogRef.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Academic Year
            </button>
          </div>
        </form>
      </dialog>

      {/* NATIVE DIALOG: DELETE CONFIRMATION */}
      <dialog ref={deleteDialogRef} aria-labelledby="delete-dialog-title">
        <div className="dialog-header">
          <h2 id="delete-dialog-title">Delete Student?</h2>
        </div>
        <div className="dialog-body">
          <p style={{ margin: 0 }}>
            Are you sure you want to delete <strong>{deletingStudent?.name}</strong> (Reg No:{' '}
            <strong>{deletingStudent?.regNo}</strong>)? This action cannot be undone.
          </p>
        </div>
        <div className="dialog-footer">
          <button type="button" className="btn btn-secondary" onClick={() => deleteDialogRef.current?.close()}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleDeleteConfirm}>
            Delete Student
          </button>
        </div>
      </dialog>
    </div>
  );
}
