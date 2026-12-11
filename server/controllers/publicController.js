const mongoose = require('mongoose');
const Class = require('../models/Class');
const Student = require('../models/Student');
const Exam = require('../models/Exam');
const ExamName = require('../models/ExamName');
const ExamSchedule = require('../models/ExamSchedule');
const Attendance = require('../models/Attendance');
const AcademicYear = require('../models/AcademicYear');
const { computeResultSummary } = require('../utils/grade');
const { renderEjsToPdf } = require('../utils/pdfGenerator');
const {
  generateExamRegNo,
  buildResultUrl,
  generateQrDataUrl,
} = require('../utils/examHelper');
const { cacheGet, cacheSet } = require('../utils/cache');

async function resolveExamName(examNameId) {
  if (examNameId && mongoose.isValidObjectId(examNameId)) {
    const found = await ExamName.findById(examNameId).lean();
    if (found) return found;
  }
  const latest = await ExamName.findOne({}).sort({ _id: -1 }).lean();
  return latest || { name: 'Final Exam' };
}

async function fetchHallTicketData(regNo, examNameId) {
  const [student, examController] = await Promise.all([
    Student.findOne({ regNo })
      .populate({
        path: 'classNumber',
        populate: [
          { path: 'classSubjects', select: 'subjectName' },
          { path: 'classTeacher', select: 'name mobile signatureUrl' },
        ],
      })
      .lean(),
    User.findOne({ isExamController: true }).select('name signatureUrl').lean(),
  ]);

  if (!student) return null;

  const examName = await resolveExamName(examNameId);
  let schedule = null;
  if (examName._id && student.classNumber?._id) {
    schedule = await ExamSchedule.findOne({
      examNameId: examName._id,
      classId: student.classNumber._id,
    })
      .populate('timetable.subjectId', 'subjectName')
      .populate('timetable.subjectIds', 'subjectName')
      .lean();
  }

  return { student, examName, schedule, examController: examController || null };
}

async function buildExamFilter(examNameId) {
  if (!examNameId || !mongoose.isValidObjectId(examNameId)) {
    return {};
  }
  const oldestExam = await ExamName.findOne({}).sort({ _id: 1 }).lean();
  if (oldestExam && String(oldestExam._id) === String(examNameId)) {
    return {
      $or: [
        { examNameId },
        { examNameId: { $exists: false } },
        { examNameId: null },
      ],
    };
  }
  return { examNameId };
}

async function resolvePublishedExam(examNameId) {
  if (examNameId && mongoose.isValidObjectId(examNameId)) {
    const found = await ExamName.findById(examNameId).lean();
    if (found) return found;
  }
  const published = await ExamName.findOne({ isPublishedResult: true }).lean();
  if (published) return published;
  const latest = await ExamName.findOne({}).sort({ _id: -1 }).lean();
  return latest || { name: 'Final Exam' };
}

async function computeClassRank(classId, targetStudentId, examFilter) {
  if (!classId) return { rank: null, totalRanked: 0 };
  const classmates = await Student.find({ classNumber: classId }, '_id').lean();
  const classmateIds = classmates.map((c) => c._id);
  const allExams = await Exam.find({ studentId: { $in: classmateIds }, ...examFilter })
    .populate('subjects', 'subjectName')
    .lean();

  const byStudent = new Map();
  for (const ex of allExams) {
    const k = String(ex.studentId);
    if (!byStudent.has(k)) byStudent.set(k, []);
    byStudent.get(k).push(ex);
  }

  const scored = classmates
    .map((c) => {
      const sum = computeResultSummary(byStudent.get(String(c._id)) || []);
      return {
        id: String(c._id),
        hasMarks: sum.subjects.length > 0,
        passed: sum.status === 'PASS',
        totalObtained: sum.totalObtained,
        overallPercentage: sum.overallPercentage,
      };
    })
    .filter((s) => s.hasMarks);

  scored.sort((a, b) => {
    if (a.passed !== b.passed) return a.passed ? -1 : 1;
    if (b.overallPercentage !== a.overallPercentage) {
      return b.overallPercentage - a.overallPercentage;
    }
    return b.totalObtained - a.totalObtained;
  });

  let currentRank = 0;
  let lastPct = null;
  let lastObt = null;
  let targetRank = null;

  scored.forEach((s, idx) => {
    if (s.overallPercentage !== lastPct || s.totalObtained !== lastObt) {
      currentRank = idx + 1;
      lastPct = s.overallPercentage;
      lastObt = s.totalObtained;
    }
    if (s.id === String(targetStudentId)) {
      targetRank = currentRank;
    }
  });

  return { rank: targetRank, totalRanked: scored.length };
}

async function fetchResultByStudent(student, examNameId) {
  const resolvedExam = await resolvePublishedExam(examNameId);
  const examFilter = await buildExamFilter(resolvedExam?._id);
  const examDocs = await Exam.find({ studentId: student._id, ...examFilter })
    .populate('subjects', 'subjectName')
    .sort({ examDate: 1 })
    .lean();

  let attFilter = { studentId: student._id };
  let targetYear = null;
  if (resolvedExam?.academicYearId) {
    targetYear = await AcademicYear.findById(resolvedExam.academicYearId).lean();
  } else {
    targetYear = await AcademicYear.findOne({ isActive: true }).lean();
  }
  if (targetYear) {
    attFilter = targetYear.isLegacy
      ? {
          studentId: student._id,
          $or: [
            { academicYearId: targetYear._id },
            { academicYearId: { $exists: false } },
            { academicYearId: null },
          ],
        }
      : { studentId: student._id, academicYearId: targetYear._id };
  }

  const attendanceDoc = await Attendance.findOne(attFilter).lean();
  const latestAttendance =
    attendanceDoc?.attendance?.[attendanceDoc.attendance.length - 1] || null;

  const clsId = student.classNumber?._id || student.classNumber;
  const { rank, totalRanked } = await computeClassRank(clsId, student._id, examFilter);

  return {
    student,
    examName: resolvedExam,
    result: computeResultSummary(examDocs),
    attendance: latestAttendance,
    classRank: rank,
    totalRanked,
  };
}

async function fetchResultData(regNo, examNameId) {
  const student = await Student.findOne({ regNo })
    .populate('classNumber', 'classNumber classTime')
    .lean();

  if (!student) return null;
  return fetchResultByStudent(student, examNameId);
}

async function findStudentByRegNoAndDob({ regNo, dob }) {
  const cleanRegNo = String(regNo || '').trim();
  if (!cleanRegNo || !dob) return null;

  const start = new Date(`${dob}T00:00:00.000Z`);
  const end = new Date(`${dob}T23:59:59.999Z`);
  if (Number.isNaN(start.getTime())) return null;

  return Student.findOne({
    regNo: cleanRegNo,
    dob: { $gte: start, $lte: end },
  })
    .populate('classNumber', 'classNumber classTime')
    .lean();
}

async function fetchClassSlipData(classId, examNameId) {
  const cls = await Class.findById(classId)
    .populate('classTeacher', 'name mobile')
    .populate('classSubjects', 'subjectName')
    .lean();

  if (!cls) return null;

  const students = await Student.find({ classNumber: classId })
    .sort({ rollNo: 1, name: 1 })
    .lean();

  const examName = await resolveExamName(examNameId);
  let schedule = null;
  if (examName._id) {
    schedule = await ExamSchedule.findOne({ examNameId: examName._id, classId })
      .populate('timetable.subjectId', 'subjectName')
      .populate('timetable.subjectIds', 'subjectName')
      .lean();
  }

  const studentsWithExamReg = students.map((st) => ({
    ...st,
    examRegNo: generateExamRegNo(examName, cls, st),
  }));

  return { classInfo: cls, examName, schedule, students: studentsWithExamReg };
}

async function getClasses(req, res) {
  try {
    const cached = await cacheGet('classes');
    if (cached) return res.json(cached);

    const classes = await Class.find({})
      .populate('classTeacher', 'name mobile')
      .populate('classSubjects', 'subjectName')
      .sort({ classNumber: 1 })
      .lean();
    await cacheSet('classes', classes, 300);
    res.json(classes);
  } catch (err) {
    console.error('Error fetching classes:', err);
    res.status(500).json({ message: 'Failed to load classes' });
  }
}

async function getExamNames(req, res) {
  try {
    const cached = await cacheGet('examNames');
    if (cached) return res.json(cached);

    const exams = await ExamName.find({}).lean();
    await cacheSet('examNames', exams, 300);
    res.json(exams);
  } catch (err) {
    console.error('Error fetching exam names:', err);
    res.status(500).json({ message: 'Failed to load exam names' });
  }
}

async function getPublishedExam(req, res) {
  try {
    const cached = await cacheGet('publishedExam');
    if (cached) return res.json(cached);

    const exam = await resolvePublishedExam();
    await cacheSet('publishedExam', exam, 300);
    res.json(exam);
  } catch (err) {
    console.error('Error fetching published exam:', err);
    res.status(500).json({ message: 'Failed to load published exam' });
  }
}

async function getHallTicket(req, res) {
  try {
    const regNo = decodeURIComponent(req.params.regNo).trim();
    const data = await fetchHallTicketData(regNo, req.query.examNameId);
    if (!data) {
      return res.status(404).json({ message: `No student found with Register No "${regNo}"` });
    }
    const examRegNo = generateExamRegNo(data.examName, data.student.classNumber, data.student);
    const resultUrl = buildResultUrl(req, data.student, data.student.classNumber, data.examName?._id);
    const qrDataUrl = await generateQrDataUrl(resultUrl);
    res.json({ ...data, examRegNo, resultUrl, qrDataUrl });
  } catch (err) {
    console.error('Error fetching hall ticket:', err);
    res.status(500).json({ message: 'Failed to generate hall ticket' });
  }
}

async function getHallTicketPdf(req, res) {
  try {
    const regNo = decodeURIComponent(req.params.regNo).trim();
    const data = await fetchHallTicketData(regNo, req.query.examNameId);
    if (!data) {
      return res.status(404).json({ message: `No student found with Register No "${regNo}"` });
    }

    const examRegNo = generateExamRegNo(data.examName, data.student.classNumber, data.student);
    const resultUrl = buildResultUrl(req, data.student, data.student.classNumber, data.examName?._id);
    const qrDataUrl = await generateQrDataUrl(resultUrl);

    const pdf = await renderEjsToPdf('hall-ticket', {
      examName: data.examName,
      examController: data.examController,
      tickets: [
        {
          student: data.student,
          classInfo: data.student.classNumber,
          schedule: data.schedule,
          examRegNo,
          resultUrl,
          qrDataUrl,
        },
      ],
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="hall-ticket-${data.student.regNo}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    console.error('Hall ticket PDF error:', err);
    res.status(500).json({ message: 'Failed to generate hall ticket PDF' });
  }
}

async function getResult(req, res) {
  try {
    const regNo = decodeURIComponent(req.params.regNo).trim();
    const data = await fetchResultData(regNo);
    if (!data) {
      return res.status(404).json({ message: `No student found with Register No "${regNo}"` });
    }
    res.json(data);
  } catch (err) {
    console.error('Error fetching result:', err);
    res.status(500).json({ message: 'Failed to load exam result' });
  }
}

async function getResultPdf(req, res) {
  try {
    const regNo = decodeURIComponent(req.params.regNo).trim();
    const data = await fetchResultData(regNo);
    if (!data) {
      return res.status(404).json({ message: `No student found with Register No "${regNo}"` });
    }

    const pdf = await renderEjsToPdf('result-card', data);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="result-${data.student.regNo}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    console.error('Result PDF error:', err);
    res.status(500).json({ message: 'Failed to generate result PDF' });
  }
}

async function getClassSlip(req, res) {
  try {
    const { classId } = req.params;
    if (!mongoose.isValidObjectId(classId)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }
    const data = await fetchClassSlipData(classId, req.query.examNameId);
    if (!data) {
      return res.status(404).json({ message: 'Class not found' });
    }
    res.json(data);
  } catch (err) {
    console.error('Error fetching class slip:', err);
    res.status(500).json({ message: 'Failed to load class slip' });
  }
}

async function getClassSlipPdf(req, res) {
  try {
    const { classId } = req.params;
    if (!mongoose.isValidObjectId(classId)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }
    const data = await fetchClassSlipData(classId, req.query.examNameId);
    if (!data) {
      return res.status(404).json({ message: 'Class not found' });
    }

    const pdf = await renderEjsToPdf('class-slip', data);
    const safeClass = String(data.classInfo.classNumber || 'class').replace(/\s+/g, '-');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="class-slip-${safeClass}.pdf"`);
    res.send(pdf);
  } catch (err) {
    console.error('Class slip PDF error:', err);
    res.status(500).json({ message: 'Failed to generate class slip PDF' });
  }
}

async function getClassResults(req, res) {
  try {
    const { classId } = req.params;
    const { examNameId } = req.query;
    if (!mongoose.isValidObjectId(classId)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }

    const cls = await Class.findById(classId).populate('classTeacher', 'name').lean();
    if (!cls) {
      return res.status(404).json({ message: 'Class not found' });
    }

    const students = await Student.find({ classNumber: classId })
      .sort({ rollNo: 1, name: 1 })
      .lean();

    const studentIds = students.map((s) => s._id);
    const resolvedExam = await resolvePublishedExam(examNameId);
    const cacheKey = `classResults:${classId}:${resolvedExam?._id || 'latest'}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return res.json(cached);

    const examFilter = await buildExamFilter(resolvedExam?._id);
    const exams = await Exam.find({ studentId: { $in: studentIds }, ...examFilter })
      .populate('subjects', 'subjectName')
      .lean();

    const examsByStudent = new Map();
    for (const ex of exams) {
      const key = String(ex.studentId);
      if (!examsByStudent.has(key)) examsByStudent.set(key, []);
      examsByStudent.get(key).push(ex);
    }

    const rows = students.map((student) => {
      const studentExams = examsByStudent.get(String(student._id)) || [];
      return {
        student,
        ...computeResultSummary(studentExams),
      };
    });

    const ranked = rows
      .filter((r) => r.subjects.length > 0)
      .sort((a, b) => {
        const aPass = a.status === 'PASS';
        const bPass = b.status === 'PASS';
        if (aPass !== bPass) return aPass ? -1 : 1;
        if (b.overallPercentage !== a.overallPercentage) {
          return b.overallPercentage - a.overallPercentage;
        }
        return b.totalObtained - a.totalObtained;
      });

    let curRank = 0;
    let prevPct = null;
    let prevObt = null;
    const rankMap = new Map();
    ranked.forEach((r, idx) => {
      if (r.overallPercentage !== prevPct || r.totalObtained !== prevObt) {
        curRank = idx + 1;
        prevPct = r.overallPercentage;
        prevObt = r.totalObtained;
      }
      rankMap.set(String(r.student._id), curRank);
    });

    const rowsWithRank = rows.map((r) => ({
      ...r,
      classRank: rankMap.get(String(r.student._id)) || null,
    }));

    const payload = { classInfo: cls, examName: resolvedExam, rows: rowsWithRank };
    await cacheSet(cacheKey, payload, 120);
    res.json(payload);
  } catch (err) {
    console.error('Error fetching class results:', err);
    res.status(500).json({ message: 'Failed to load class results' });
  }
}

async function getResultLookup(req, res) {
  try {
    const { regNo, dob, examNameId } = req.query;
    if (!regNo || !dob) {
      return res.status(400).json({
        message: 'Registration No and Date of Birth are required',
      });
    }
    const cacheKey = `resultLookup:${String(regNo).trim()}:${dob}:${examNameId || 'published'}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return res.json(cached);

    const student = await findStudentByRegNoAndDob({ regNo, dob });
    if (!student) {
      return res.status(404).json({
        message: 'No student found matching the provided Registration No and Date of Birth',
      });
    }
    const data = await fetchResultByStudent(student, examNameId);
    await cacheSet(cacheKey, data, 120);
    res.json(data);
  } catch (err) {
    console.error('Error in result lookup:', err);
    res.status(500).json({ message: 'Failed to load exam result' });
  }
}

async function getResultLookupPdf(req, res) {
  try {
    const { regNo, dob, examNameId } = req.query;
    if (!regNo || !dob) {
      return res.status(400).json({
        message: 'Registration No and Date of Birth are required',
      });
    }
    const student = await findStudentByRegNoAndDob({ regNo, dob });
    if (!student) {
      return res.status(404).json({
        message: 'No student found matching the provided Registration No and Date of Birth',
      });
    }
    const data = await fetchResultByStudent(student, examNameId);
    const pdf = await renderEjsToPdf('result-card', data);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="result-${student.regNo}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    console.error('Result lookup PDF error:', err);
    res.status(500).json({ message: 'Failed to generate result PDF' });
  }
}

module.exports = {
  getClasses,
  getExamNames,
  getPublishedExam,
  getHallTicket,
  getHallTicketPdf,
  getResult,
  getResultPdf,
  getResultLookup,
  getResultLookupPdf,
  getClassSlip,
  getClassSlipPdf,
  getClassResults,
};
