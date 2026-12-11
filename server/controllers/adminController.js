const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Student = require('../models/Student');
const Class = require('../models/Class');
const Subject = require('../models/Subject');
const Exam = require('../models/Exam');
const ExamName = require('../models/ExamName');
const ExamSchedule = require('../models/ExamSchedule');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const AcademicYear = require('../models/AcademicYear');
const SeatAllocation = require('../models/SeatAllocation');
const { allocateSeats } = require('../utils/seatAllocator');

async function ensureAcademicYears() {
  const count = await AcademicYear.countDocuments();
  if (count === 0) {
    await AcademicYear.insertMany([
      { name: '2025 - 2026', isActive: false, isLegacy: true },
      { name: '2026 - 2027', isActive: true, isLegacy: false },
    ]);
  }
  return AcademicYear.find({}).sort({ name: 1 }).lean();
}

async function resolveAcademicYear(academicYearId) {
  const years = await ensureAcademicYears();
  if (academicYearId && mongoose.isValidObjectId(academicYearId)) {
    const found = years.find((y) => String(y._id) === String(academicYearId));
    if (found) return found;
  }
  return years.find((y) => y.isActive) || years[years.length - 1] || null;
}

async function buildAttendanceYearFilter(academicYearId) {
  const yr = await resolveAcademicYear(academicYearId);
  if (!yr) return { filter: {}, year: null };
  if (yr.isLegacy) {
    return {
      year: yr,
      filter: {
        $or: [
          { academicYearId: yr._id },
          { academicYearId: { $exists: false } },
          { academicYearId: null },
        ],
      },
    };
  }
  return {
    year: yr,
    filter: { academicYearId: yr._id },
  };
}
const { renderEjsToPdf } = require('../utils/pdfGenerator');
const {
  generateExamRegNo,
  buildResultUrl,
  generateQrDataUrl,
} = require('../utils/examHelper');
const { cacheGet, cacheSet, cacheDel, cacheDelPattern, cacheFlushAll } = require('../utils/cache');

async function getAcademicYears(req, res) {
  try {
    const cached = await cacheGet('academicYears');
    if (cached) return res.json(cached);
    const years = await ensureAcademicYears();
    await cacheSet('academicYears', years, 300);
    res.json(years);
  } catch {
    res.status(500).json({ message: 'Failed to load academic years' });
  }
}

async function createAcademicYear(req, res) {
  try {
    const { name, setAsActive } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Academic year name is required (e.g. 2027 - 2028)' });
    }
    const cleanName = String(name).trim();
    const dup = await AcademicYear.findOne({ name: cleanName }).lean();
    if (dup) {
      return res.status(409).json({ message: `Academic year "${cleanName}" already exists` });
    }
    if (setAsActive) {
      await AcademicYear.updateMany({}, { $set: { isActive: false } });
    }
    const created = await AcademicYear.create({
      name: cleanName,
      isActive: Boolean(setAsActive),
      isLegacy: false,
    });
    await cacheDel('academicYears');
    res.status(201).json(created);
  } catch (err) {
    console.error('Create academic year error:', err);
    res.status(500).json({ message: 'Failed to create academic year' });
  }
}

async function updateAcademicYear(req, res) {
  try {
    const { id } = req.params;
    const { name } = req.body;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid academic year ID' });
    }
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Academic year name is required' });
    }
    const cleanName = String(name).trim();
    const dup = await AcademicYear.findOne({ name: cleanName, _id: { $ne: id } }).lean();
    if (dup) {
      return res.status(409).json({ message: `Academic year "${cleanName}" already exists` });
    }
    const updated = await AcademicYear.findByIdAndUpdate(
      id,
      { name: cleanName },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ message: 'Academic year not found' });
    await cacheDel('academicYears');
    res.json(updated);
  } catch {
    res.status(500).json({ message: 'Failed to update academic year' });
  }
}

async function activateAcademicYear(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid academic year ID' });
    }
    const target = await AcademicYear.findById(id).lean();
    if (!target) return res.status(404).json({ message: 'Academic year not found' });

    await AcademicYear.updateMany({}, { $set: { isActive: false } });
    const updated = await AcademicYear.findByIdAndUpdate(
      id,
      { $set: { isActive: true } },
      { new: true }
    ).lean();
    await cacheFlushAll();
    res.json(updated);
  } catch {
    res.status(500).json({ message: 'Failed to activate academic year' });
  }
}

async function deleteAcademicYear(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid academic year ID' });
    }
    const target = await AcademicYear.findById(id).lean();
    if (!target) return res.status(404).json({ message: 'Academic year not found' });
    if (target.isActive) {
      return res.status(400).json({ message: 'Cannot delete the active academic year' });
    }
    await AcademicYear.findByIdAndDelete(id);
    await cacheDel('academicYears');
    res.json({ message: 'Academic year deleted', id });
  } catch {
    res.status(500).json({ message: 'Failed to delete academic year' });
  }
}

async function getStats(req, res) {
  try {
    const cached = await cacheGet('stats');
    if (cached) return res.json(cached);

    const [totalStudents, totalClasses, totalSubjects, totalExamRecords, classes, students] =
      await Promise.all([
        Student.countDocuments(),
        Class.countDocuments(),
        Subject.countDocuments(),
        Exam.countDocuments(),
        Class.find({}).sort({ classNumber: 1 }).lean(),
        Student.find({}, 'classNumber').lean(),
      ]);

    const countByClass = new Map();
    for (const s of students) {
      const key = String(s.classNumber);
      countByClass.set(key, (countByClass.get(key) || 0) + 1);
    }

    const classBreakdown = classes.map((c) => ({
      _id: c._id,
      classNumber: c.classNumber,
      studentCount: countByClass.get(String(c._id)) || 0,
      subjectCount: c.classSubjects?.length || 0,
    }));

    const payload = {
      totalStudents,
      totalClasses,
      totalSubjects,
      totalExamRecords,
      classBreakdown,
    };
    await cacheSet('stats', payload, 120);
    res.json(payload);
  } catch (err) {
    console.error('Stats error:', err);
    res.status(500).json({ message: 'Failed to fetch dashboard stats' });
  }
}

async function listStudents(req, res) {
  try {
    const { classId, search } = req.query;
    const filter = {};
    if (classId && mongoose.isValidObjectId(classId)) {
      filter.classNumber = classId;
    }
    if (search && search.trim()) {
      const q = search.trim();
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { regNo: regex }, { guardian: regex }, { place: regex }];
    }

    const students = await Student.find(filter)
      .populate('classNumber', 'classNumber')
      .sort({ rollNo: 1, name: 1 })
      .lean();

    res.json(students);
  } catch (err) {
    console.error('List students error:', err);
    res.status(500).json({ message: 'Failed to load students' });
  }
}

async function getNextRegNo(req, res) {
  try {
    const students = await Student.find({}, 'regNo').lean();
    let maxNum = 0;
    for (const s of students) {
      const n = parseInt(s.regNo, 10);
      if (!Number.isNaN(n) && String(n) === String(s.regNo).trim() && n > maxNum) {
        maxNum = n;
      }
    }
    res.json({ nextRegNo: String(maxNum + 1) });
  } catch {
    res.status(500).json({ message: 'Failed to compute next register number' });
  }
}

async function createStudent(req, res) {
  try {
    const { name, regNo, rollNo, classNumber, mobile, guardian, place, gender, dob } = req.body;

    if (!name || !regNo || !classNumber || rollNo === undefined || rollNo === '') {
      return res.status(400).json({
        message: 'Name, unique Register No, Roll No, and Class are required',
      });
    }

    const cleanRegNo = String(regNo).trim();
    const existing = await Student.findOne({ regNo: cleanRegNo }).lean();
    if (existing) {
      return res.status(409).json({
        message: `Register No "${cleanRegNo}" is already assigned to ${existing.name}`,
      });
    }

    const student = await Student.create({
      name: String(name).trim(),
      regNo: cleanRegNo,
      rollNo: Number(rollNo),
      classNumber,
      mobile: mobile ? Number(mobile) : undefined,
      guardian: guardian ? String(guardian).trim() : '',
      place: place ? String(place).trim() : '',
      gender: gender || 'male',
      dob: dob ? new Date(dob) : undefined,
      role: 'student',
    });

    const populated = await Student.findById(student._id)
      .populate('classNumber', 'classNumber')
      .lean();

    await cacheDel('stats');
    await cacheDelPattern('classResults:');
    res.status(201).json(populated);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Register No must be unique' });
    }
    console.error('Create student error:', err);
    res.status(500).json({ message: 'Failed to add student' });
  }
}

async function updateStudent(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid student ID' });
    }

    const { name, regNo, rollNo, classNumber, mobile, guardian, place, gender, dob } = req.body;
    if (!name || !regNo || !classNumber || rollNo === undefined || rollNo === '') {
      return res.status(400).json({
        message: 'Name, unique Register No, Roll No, and Class are required',
      });
    }

    const cleanRegNo = String(regNo).trim();
    const duplicate = await Student.findOne({
      regNo: cleanRegNo,
      _id: { $ne: id },
    }).lean();
    if (duplicate) {
      return res.status(409).json({
        message: `Register No "${cleanRegNo}" is already assigned to ${duplicate.name}`,
      });
    }

    const updated = await Student.findByIdAndUpdate(
      id,
      {
        name: String(name).trim(),
        regNo: cleanRegNo,
        rollNo: Number(rollNo),
        classNumber,
        mobile: mobile ? Number(mobile) : undefined,
        guardian: guardian ? String(guardian).trim() : '',
        place: place ? String(place).trim() : '',
        gender: gender || 'male',
        dob: dob ? new Date(dob) : undefined,
      },
      { new: true, runValidators: true }
    )
      .populate('classNumber', 'classNumber')
      .lean();

    if (!updated) {
      return res.status(404).json({ message: 'Student not found' });
    }

    await cacheDel('stats');
    await cacheDelPattern('classResults:');
    await cacheDelPattern('resultLookup:');
    res.json(updated);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Register No must be unique' });
    }
    console.error('Update student error:', err);
    res.status(500).json({ message: 'Failed to update student' });
  }
}

async function deleteStudent(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid student ID' });
    }
    const deleted = await Student.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({ message: 'Student not found' });
    }
    await cacheDel('stats');
    await cacheDelPattern('classResults:');
    await cacheDelPattern('resultLookup:');
    res.json({ message: 'Student deleted', id });
  } catch (err) {
    console.error('Delete student error:', err);
    res.status(500).json({ message: 'Failed to delete student' });
  }
}

async function promoteStudents(req, res) {
  try {
    const { studentIds, targetClassId, resetRollNo } = req.body;
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      return res.status(400).json({ message: 'Select at least one student to promote' });
    }
    if (!targetClassId || !mongoose.isValidObjectId(targetClassId)) {
      return res.status(400).json({ message: 'Valid target class is required' });
    }

    const targetClass = await Class.findById(targetClassId).lean();
    if (!targetClass) {
      return res.status(404).json({ message: 'Target class not found' });
    }

    const selectedStudents = await Student.find({ _id: { $in: studentIds } }, 'classNumber').lean();
    if (selectedStudents.length === 0) {
      return res.status(404).json({ message: 'No matching students found' });
    }

    const distinctSourceClasses = new Set(selectedStudents.map((s) => String(s.classNumber)));
    if (distinctSourceClasses.size > 1) {
      return res.status(400).json({
        message: 'Promotion only allows students from the same class.',
      });
    }

    const [sourceClassId] = [...distinctSourceClasses];
    if (sourceClassId === String(targetClassId)) {
      return res.status(400).json({
        message: `Selected student(s) are already in Class ${targetClass.classNumber}.`,
      });
    }

    if (resetRollNo) {
      const [maxBoy, maxGirl] = await Promise.all([
        Student.findOne({ classNumber: targetClassId, gender: 'male' }, 'rollNo')
          .sort({ rollNo: -1 })
          .lean(),
        Student.findOne({ classNumber: targetClassId, gender: 'female' }, 'rollNo')
          .sort({ rollNo: -1 })
          .lean(),
      ]);
      let nextBoyRoll = maxBoy ? Number(maxBoy.rollNo) + 1 : 1;
      let nextGirlRoll = maxGirl ? Number(maxGirl.rollNo) + 1 : 1;

      const studentsToPromote = await Student.find({ _id: { $in: studentIds } })
        .sort({ rollNo: 1, name: 1 })
        .lean();

      const ops = studentsToPromote.map((s) => ({
        updateOne: {
          filter: { _id: s._id },
          update: {
            $set: {
              classNumber: targetClassId,
              rollNo: s.gender === 'female' ? nextGirlRoll++ : nextBoyRoll++,
            },
          },
        },
      }));
      await Student.bulkWrite(ops);
    } else {
      await Student.updateMany(
        { _id: { $in: studentIds } },
        { $set: { classNumber: targetClassId } }
      );
    }

    await cacheDel('stats');
    await cacheDelPattern('classResults:');
    await cacheDelPattern('resultLookup:');
    res.json({
      message: `Successfully promoted ${studentIds.length} student(s) to Class ${targetClass.classNumber}`,
      promotedCount: studentIds.length,
      targetClass,
    });
  } catch (err) {
    console.error('Promote error:', err);
    res.status(500).json({ message: 'Failed to promote students' });
  }
}

async function fetchBulkHallTicketData(classId, examNameId) {
  const [cls, examController] = await Promise.all([
    Class.findById(classId)
      .populate('classTeacher', 'name mobile signatureUrl')
      .populate('classSubjects', 'subjectName')
      .lean(),
    User.findOne({ isExamController: true }).select('name signatureUrl').lean(),
  ]);
  if (!cls) return null;

  const students = await Student.find({ classNumber: classId })
    .sort({ rollNo: 1, name: 1 })
    .lean();

  let examName = null;
  if (examNameId && mongoose.isValidObjectId(examNameId)) {
    examName = await ExamName.findById(examNameId).lean();
  }
  if (!examName) {
    examName = await ExamName.findOne({}).sort({ _id: -1 }).lean();
  }

  let schedule = null;
  if (examName) {
    schedule = await ExamSchedule.findOne({ examNameId: examName._id, classId })
      .populate('timetable.subjectId', 'subjectName')
      .populate('timetable.subjectIds', 'subjectName')
      .lean();
  }

  return {
    classInfo: cls,
    examName: examName || { name: 'Final Exam' },
    schedule,
    students,
    examController: examController || null,
  };
}

async function getBulkHallTickets(req, res) {
  try {
    const { classId } = req.params;
    if (!mongoose.isValidObjectId(classId)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }
    const data = await fetchBulkHallTicketData(classId, req.query.examNameId);
    if (!data) {
      return res.status(404).json({ message: 'Class not found' });
    }
    const enrichedStudents = await Promise.all(
      data.students.map(async (student) => {
        const examRegNo = generateExamRegNo(data.examName, data.classInfo, student);
        const resultUrl = buildResultUrl(req, student, data.classInfo, data.examName?._id);
        const qrDataUrl = await generateQrDataUrl(resultUrl);
        return { ...student, examRegNo, resultUrl, qrDataUrl };
      })
    );
    res.json({ ...data, students: enrichedStudents });
  } catch (err) {
    console.error('Bulk hall ticket error:', err);
    res.status(500).json({ message: 'Failed to generate bulk hall tickets' });
  }
}

async function getBulkHallTicketsPdf(req, res) {
  try {
    const { classId } = req.params;
    if (!mongoose.isValidObjectId(classId)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }
    const data = await fetchBulkHallTicketData(classId, req.query.examNameId);
    if (!data) {
      return res.status(404).json({ message: 'Class not found' });
    }

    const tickets = await Promise.all(
      data.students.map(async (student) => {
        const examRegNo = generateExamRegNo(data.examName, data.classInfo, student);
        const resultUrl = buildResultUrl(req, student, data.classInfo, data.examName?._id);
        const qrDataUrl = await generateQrDataUrl(resultUrl);
        return {
          student,
          classInfo: data.classInfo,
          schedule: data.schedule,
          examRegNo,
          resultUrl,
          qrDataUrl,
        };
      })
    );

    const pdf = await renderEjsToPdf('hall-ticket', {
      examName: data.examName,
      examController: data.examController,
      tickets,
    });

    const safeClass = String(data.classInfo.classNumber || 'class').replace(/\s+/g, '-');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="hall-tickets-${safeClass}.pdf"`);
    res.send(pdf);
  } catch (err) {
    console.error('Bulk hall ticket PDF error:', err);
    res.status(500).json({ message: 'Failed to generate bulk hall tickets PDF' });
  }
}

async function getSubjects(req, res) {
  try {
    const cached = await cacheGet('subjects');
    if (cached) return res.json(cached);
    const subjects = await Subject.find({}).sort({ subjectName: 1 }).lean();
    await cacheSet('subjects', subjects, 300);
    res.json(subjects);
  } catch {
    res.status(500).json({ message: 'Failed to load subjects' });
  }
}

async function createSubject(req, res) {
  try {
    const { subjectName } = req.body;
    if (!subjectName || !String(subjectName).trim()) {
      return res.status(400).json({ message: 'Subject name is required' });
    }
    const cleanName = String(subjectName).trim();
    const existing = await Subject.findOne({
      subjectName: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    }).lean();
    if (existing) {
      return res.status(409).json({ message: `Subject "${cleanName}" already exists` });
    }
    const created = await Subject.create({ subjectName: cleanName });
    await cacheDel('subjects');
    await cacheDel('stats');
    await cacheDel('classes');
    res.status(201).json(created);
  } catch (err) {
    console.error('Create subject error:', err);
    res.status(500).json({ message: 'Failed to create subject' });
  }
}

async function updateSubject(req, res) {
  try {
    const { id } = req.params;
    const { subjectName } = req.body;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid subject ID' });
    }
    if (!subjectName || !String(subjectName).trim()) {
      return res.status(400).json({ message: 'Subject name is required' });
    }
    const cleanName = String(subjectName).trim();
    const dup = await Subject.findOne({
      _id: { $ne: id },
      subjectName: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    }).lean();
    if (dup) {
      return res.status(409).json({ message: `Subject "${cleanName}" already exists` });
    }
    const updated = await Subject.findByIdAndUpdate(
      id,
      { subjectName: cleanName },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ message: 'Subject not found' });
    await cacheDel('subjects');
    await cacheDel('classes');
    res.json(updated);
  } catch (err) {
    console.error('Update subject error:', err);
    res.status(500).json({ message: 'Failed to update subject' });
  }
}

async function deleteSubject(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid subject ID' });
    }
    const deleted = await Subject.findByIdAndDelete(id).lean();
    if (!deleted) return res.status(404).json({ message: 'Subject not found' });
    await Class.updateMany({ classSubjects: id }, { $pull: { classSubjects: id } });
    await cacheDel('subjects');
    await cacheDel('stats');
    await cacheDel('classes');
    res.json({ message: 'Subject deleted', id });
  } catch (err) {
    console.error('Delete subject error:', err);
    res.status(500).json({ message: 'Failed to delete subject' });
  }
}

async function createExamName(req, res) {
  try {
    const { name, academicYear, academicYearId, examCenter, instructions } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Exam name is required' });
    }
    const resolvedYr = await resolveAcademicYear(academicYearId);
    const created = await ExamName.create({
      name: name.trim(),
      academicYearId: resolvedYr?._id || undefined,
      academicYear: academicYear ? String(academicYear).trim() : resolvedYr?.name || '',
      examCenter: examCenter ? String(examCenter).trim() : 'Falahiyya Madrasa Exam Hall',
      ...(Array.isArray(instructions) && instructions.length ? { instructions } : {}),
    });
    await cacheDel('examNames');
    await cacheDel('publishedExam');
    res.status(201).json(created);
  } catch {
    res.status(500).json({ message: 'Failed to create exam' });
  }
}

async function updateExamName(req, res) {
  try {
    const { id } = req.params;
    const { name, academicYear, academicYearId, examCenter, instructions } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Exam name is required' });
    }
    const updateDoc = {
      name: name.trim(),
      academicYear: academicYear ? String(academicYear).trim() : '',
      examCenter: examCenter ? String(examCenter).trim() : 'Falahiyya Madrasa Exam Hall',
      ...(Array.isArray(instructions) ? { instructions } : {}),
    };
    if (academicYearId && mongoose.isValidObjectId(academicYearId)) {
      updateDoc.academicYearId = academicYearId;
    }
    const updated = await ExamName.findByIdAndUpdate(id, updateDoc, { new: true }).lean();
    if (!updated) return res.status(404).json({ message: 'Exam not found' });
    await cacheDel('examNames');
    await cacheDel('publishedExam');
    res.json(updated);
  } catch {
    res.status(500).json({ message: 'Failed to update exam' });
  }
}

async function publishExamResult(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid exam ID' });
    }
    const exists = await ExamName.findById(id).lean();
    if (!exists) return res.status(404).json({ message: 'Exam not found' });

    await ExamName.updateMany({}, { $set: { isPublishedResult: false } });
    const updated = await ExamName.findByIdAndUpdate(
      id,
      { $set: { isPublishedResult: true } },
      { new: true }
    ).lean();
    await cacheDel('examNames');
    await cacheDel('publishedExam');
    await cacheDelPattern('classResults:');
    await cacheDelPattern('resultLookup:');
    res.json(updated);
  } catch {
    res.status(500).json({ message: 'Failed to publish exam result' });
  }
}

async function deleteExamName(req, res) {
  try {
    const { id } = req.params;
    const deleted = await ExamName.findByIdAndDelete(id).lean();
    if (!deleted) return res.status(404).json({ message: 'Exam not found' });
    await ExamSchedule.deleteMany({ examNameId: id });
    await cacheDel('examNames');
    await cacheDel('publishedExam');
    res.json({ message: 'Exam deleted', id });
  } catch {
    res.status(500).json({ message: 'Failed to delete exam' });
  }
}

async function getSchedules(req, res) {
  try {
    const { examNameId, classId } = req.query;
    const filter = {};
    if (examNameId && mongoose.isValidObjectId(examNameId)) filter.examNameId = examNameId;
    if (classId && mongoose.isValidObjectId(classId)) filter.classId = classId;
    const schedules = await ExamSchedule.find(filter)
      .populate('timetable.subjectId', 'subjectName')
      .populate('timetable.subjectIds', 'subjectName')
      .lean();
    res.json(schedules);
  } catch {
    res.status(500).json({ message: 'Failed to load schedules' });
  }
}

async function saveSchedule(req, res) {
  try {
    const { examNameId, classId, examCenter, instructions, timetable } = req.body;
    if (!examNameId || !classId) {
      return res.status(400).json({ message: 'examNameId and classId are required' });
    }
    const updated = await ExamSchedule.findOneAndUpdate(
      { examNameId, classId },
      { examCenter, instructions, timetable },
      { new: true, upsert: true, runValidators: true }
    )
      .populate('timetable.subjectId', 'subjectName')
      .populate('timetable.subjectIds', 'subjectName')
      .lean();
    res.json(updated);
  } catch (err) {
    console.error('Schedule save error:', err);
    res.status(500).json({ message: 'Failed to save exam schedule' });
  }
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

async function getStudentExams(req, res) {
  try {
    const { studentId, examNameId } = req.query;
    if (!studentId || !mongoose.isValidObjectId(studentId)) {
      return res.status(400).json({ message: 'Valid studentId is required' });
    }
    const examFilter = await buildExamFilter(examNameId);
    const exams = await Exam.find({ studentId, ...examFilter })
      .populate('subjects', 'subjectName')
      .sort({ examDate: 1 })
      .lean();
    res.json(exams);
  } catch {
    res.status(500).json({ message: 'Failed to load student marks' });
  }
}

async function addStudentExam(req, res) {
  try {
    const { studentId, subjectId, totalMark, obtainedMark, examDate, examNameId } = req.body;
    if (!studentId || !subjectId || totalMark === undefined || obtainedMark === undefined) {
      return res
        .status(400)
        .json({ message: 'studentId, subjectId, totalMark, and obtainedMark are required' });
    }

    const total = Number(totalMark);
    const obtained = Number(obtainedMark);
    if (!Number.isFinite(total) || total <= 0) {
      return res.status(400).json({ message: 'Total mark must be greater than 0' });
    }
    if (!Number.isFinite(obtained) || obtained < 0 || obtained > total) {
      return res.status(400).json({
        message: `Obtained mark must be between 0 and ${total}`,
      });
    }

    const examFilter = await buildExamFilter(examNameId);
    const existing = await Exam.findOne({
      studentId,
      subjects: subjectId,
      ...examFilter,
    }).lean();
    if (existing) {
      return res.status(409).json({
        message: 'Mark for this subject is already recorded in this exam. Edit or delete the existing entry.',
      });
    }

    const created = await Exam.create({
      studentId,
      ...(examNameId && mongoose.isValidObjectId(examNameId) ? { examNameId } : {}),
      subjects: [subjectId],
      marks: { totalMark: total, obtainedMark: obtained },
      examDate: examDate ? new Date(examDate) : new Date(),
    });
    const populated = await Exam.findById(created._id).populate('subjects', 'subjectName').lean();
    await cacheDel('stats');
    await cacheDelPattern('classResults:');
    await cacheDelPattern('resultLookup:');
    res.status(201).json(populated);
  } catch {
    res.status(500).json({ message: 'Failed to save exam mark' });
  }
}

async function updateStudentExam(req, res) {
  try {
    const { id } = req.params;
    const { totalMark, obtainedMark } = req.body;
    const total = Number(totalMark);
    const obtained = Number(obtainedMark);
    if (!Number.isFinite(total) || total <= 0) {
      return res.status(400).json({ message: 'Total mark must be greater than 0' });
    }
    if (!Number.isFinite(obtained) || obtained < 0 || obtained > total) {
      return res.status(400).json({
        message: `Obtained mark must be between 0 and ${total}`,
      });
    }
    const updated = await Exam.findByIdAndUpdate(
      id,
      { 'marks.totalMark': total, 'marks.obtainedMark': obtained },
      { new: true }
    )
      .populate('subjects', 'subjectName')
      .lean();
    if (!updated) return res.status(404).json({ message: 'Exam record not found' });
    await cacheDelPattern('classResults:');
    await cacheDelPattern('resultLookup:');
    res.json(updated);
  } catch {
    res.status(500).json({ message: 'Failed to update exam mark' });
  }
}

async function deleteStudentExam(req, res) {
  try {
    const { id } = req.params;
    const deleted = await Exam.findByIdAndDelete(id).lean();
    if (!deleted) return res.status(404).json({ message: 'Exam record not found' });
    await cacheDel('stats');
    await cacheDelPattern('classResults:');
    await cacheDelPattern('resultLookup:');
    res.json({ message: 'Deleted', id });
  } catch {
    res.status(500).json({ message: 'Failed to delete exam mark' });
  }
}

async function getStaffList(req, res) {
  try {
    const cached = await cacheGet('staff');
    if (cached) return res.json(cached);
    const staff = await User.find({}, 'name email mobile role signatureUrl isExamController createdAt')
      .sort({ name: 1 })
      .lean();
    await cacheSet('staff', staff, 300);
    res.json(staff);
  } catch {
    res.status(500).json({ message: 'Failed to load staff list' });
  }
}

async function createStaff(req, res) {
  try {
    const { name, email, mobile, password, role, signatureUrl, isExamController } = req.body;
    if (!name || !password) {
      return res.status(400).json({
        message: 'Name and password are required',
      });
    }

    const cleanEmail = email ? String(email).trim().toLowerCase() : undefined;
    const digits = mobile ? String(mobile).replace(/\D/g, '') : '';
    const cleanMobile = digits ? Number(digits) : undefined;
    const cleanSignatureUrl = signatureUrl ? String(signatureUrl).trim() : '';
    const markController = Boolean(isExamController);

    if (cleanEmail) {
      const dupEmail = await User.findOne({ email: cleanEmail }).lean();
      if (dupEmail) return res.status(409).json({ message: 'Email is already registered' });
    }
    if (cleanMobile) {
      const dupMobile = await User.findOne({ mobile: cleanMobile }).lean();
      if (dupMobile) return res.status(409).json({ message: 'Mobile number is already registered' });
    }

    if (markController) {
      await User.updateMany({ isExamController: true }, { isExamController: false });
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const created = await User.create({
      name: String(name).trim(),
      ...(cleanEmail ? { email: cleanEmail } : {}),
      ...(cleanMobile ? { mobile: cleanMobile } : {}),
      password: hashedPassword,
      role: role === 'admin' ? 'admin' : 'staff',
      signatureUrl: cleanSignatureUrl,
      isExamController: markController,
    });

    await cacheDel('staff');
    res.status(201).json({
      _id: created._id,
      name: created.name,
      email: created.email,
      mobile: created.mobile,
      role: created.role,
      signatureUrl: created.signatureUrl,
      isExamController: created.isExamController,
      createdAt: created.createdAt,
    });
  } catch (err) {
    console.error('Create staff error:', err);
    res.status(500).json({ message: 'Failed to create staff member' });
  }
}

async function updateStaff(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid staff ID' });
    }
    const { name, email, mobile, password, role, signatureUrl, isExamController } = req.body;
    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const cleanEmail = email ? String(email).trim().toLowerCase() : undefined;
    const digits = mobile ? String(mobile).replace(/\D/g, '') : '';
    const cleanMobile = digits ? Number(digits) : undefined;
    const cleanSignatureUrl = signatureUrl !== undefined ? String(signatureUrl).trim() : undefined;
    const markController = isExamController !== undefined ? Boolean(isExamController) : undefined;

    if (cleanEmail) {
      const dupEmail = await User.findOne({ email: cleanEmail, _id: { $ne: id } }).lean();
      if (dupEmail) return res.status(409).json({ message: 'Email is already in use' });
    }
    if (cleanMobile) {
      const dupMobile = await User.findOne({ mobile: cleanMobile, _id: { $ne: id } }).lean();
      if (dupMobile) return res.status(409).json({ message: 'Mobile number is already in use' });
    }

    if (markController) {
      await User.updateMany({ _id: { $ne: id }, isExamController: true }, { isExamController: false });
    }

    const updateDoc = {
      name: String(name).trim(),
      email: cleanEmail || undefined,
      mobile: cleanMobile || undefined,
      role: role === 'admin' ? 'admin' : 'staff',
      ...(cleanSignatureUrl !== undefined ? { signatureUrl: cleanSignatureUrl } : {}),
      ...(markController !== undefined ? { isExamController: markController } : {}),
    };
    if (password && String(password).trim()) {
      updateDoc.password = await bcrypt.hash(String(password), 10);
    }

    const updated = await User.findByIdAndUpdate(id, updateDoc, { new: true })
      .select('name email mobile role signatureUrl isExamController createdAt')
      .lean();
    if (!updated) return res.status(404).json({ message: 'Staff member not found' });
    await cacheDel('staff');
    await cacheDel('classes');
    res.json(updated);
  } catch (err) {
    console.error('Update staff error:', err);
    res.status(500).json({ message: 'Failed to update staff member' });
  }
}

async function deleteStaff(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid staff ID' });
    }
    if (String(req.user?.id) === String(id)) {
      return res.status(400).json({ message: 'You cannot delete your own logged-in account' });
    }
    const deleted = await User.findByIdAndDelete(id).lean();
    if (!deleted) return res.status(404).json({ message: 'Staff member not found' });
    await cacheDel('staff');
    await cacheDel('classes');
    res.json({ message: 'Staff member deleted', id });
  } catch (err) {
    console.error('Delete staff error:', err);
    res.status(500).json({ message: 'Failed to delete staff member' });
  }
}

async function getClassDetails(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }
    const cls = await Class.findById(id)
      .populate('classTeacher', 'name mobile email role')
      .populate('classSubjects', 'subjectName')
      .lean();
    if (!cls) {
      return res.status(404).json({ message: 'Class not found' });
    }
    const students = await Student.find({ classNumber: id })
      .sort({ rollNo: 1, name: 1 })
      .lean();
    res.json({ classInfo: cls, students });
  } catch (err) {
    console.error('Get class details error:', err);
    res.status(500).json({ message: 'Failed to load class details' });
  }
}

async function createClass(req, res) {
  try {
    const { classNumber, classTeacher, classTime, classSubjects, academicYearId } = req.body;
    if (!classNumber || !String(classNumber).trim()) {
      return res.status(400).json({ message: 'Class name/number is required' });
    }
    const cleanName = String(classNumber).trim();
    const existing = await Class.findOne({ classNumber: cleanName }).lean();
    if (existing) {
      return res.status(409).json({ message: `Class "${cleanName}" already exists` });
    }

    const resolvedYr = await resolveAcademicYear(academicYearId);
    const created = await Class.create({
      classNumber: cleanName,
      academicYearId: resolvedYr?._id || undefined,
      classTeacher: classTeacher && mongoose.isValidObjectId(classTeacher) ? classTeacher : undefined,
      classTime: {
        start: classTime?.start ? String(classTime.start).trim() : '',
        end: classTime?.end ? String(classTime.end).trim() : '',
      },
      classSubjects: Array.isArray(classSubjects) ? classSubjects : [],
    });

    const populated = await Class.findById(created._id)
      .populate('classTeacher', 'name mobile')
      .populate('classSubjects', 'subjectName')
      .lean();

    await cacheDel('classes');
    await cacheDel('stats');
    res.status(201).json(populated);
  } catch (err) {
    console.error('Create class error:', err);
    res.status(500).json({ message: 'Failed to create class' });
  }
}

async function updateClass(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }
    const { classNumber, classTeacher, classTime, classSubjects } = req.body;
    if (!classNumber || !String(classNumber).trim()) {
      return res.status(400).json({ message: 'Class name/number is required' });
    }
    const cleanName = String(classNumber).trim();
    const duplicate = await Class.findOne({ classNumber: cleanName, _id: { $ne: id } }).lean();
    if (duplicate) {
      return res.status(409).json({ message: `Class "${cleanName}" already exists` });
    }

    const updated = await Class.findByIdAndUpdate(
      id,
      {
        classNumber: cleanName,
        classTeacher: classTeacher && mongoose.isValidObjectId(classTeacher) ? classTeacher : null,
        classTime: {
          start: classTime?.start ? String(classTime.start).trim() : '',
          end: classTime?.end ? String(classTime.end).trim() : '',
        },
        classSubjects: Array.isArray(classSubjects) ? classSubjects : [],
      },
      { new: true, runValidators: true }
    )
      .populate('classTeacher', 'name mobile')
      .populate('classSubjects', 'subjectName')
      .lean();

    if (!updated) {
      return res.status(404).json({ message: 'Class not found' });
    }
    await cacheDel('classes');
    await cacheDel('stats');
    res.json(updated);
  } catch (err) {
    console.error('Update class error:', err);
    res.status(500).json({ message: 'Failed to update class' });
  }
}

async function deleteClass(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }
    const enrolledCount = await Student.countDocuments({ classNumber: id });
    if (enrolledCount > 0) {
      return res.status(409).json({
        message: `Cannot delete this class because ${enrolledCount} student(s) are currently enrolled. Promote or move them first.`,
      });
    }
    const deleted = await Class.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({ message: 'Class not found' });
    }
    await ExamSchedule.deleteMany({ classId: id });
    await cacheDel('classes');
    await cacheDel('stats');
    res.json({ message: 'Class deleted', id });
  } catch (err) {
    console.error('Delete class error:', err);
    res.status(500).json({ message: 'Failed to delete class' });
  }
}

async function getClassAttendance(req, res) {
  try {
    const { classId, academicYearId } = req.query;
    if (!classId || !mongoose.isValidObjectId(classId)) {
      return res.status(400).json({ message: 'Valid classId is required' });
    }

    const students = await Student.find({ classNumber: classId })
      .sort({ rollNo: 1, name: 1 })
      .lean();
    const studentIds = students.map((s) => s._id);

    const { year, filter: yearFilter } = await buildAttendanceYearFilter(academicYearId);
    const records = await Attendance.find({
      studentId: { $in: studentIds },
      ...yearFilter,
    }).lean();

    const byStudent = new Map();
    let classTotalDays = '';
    for (const rec of records) {
      const latest = rec.attendance?.[rec.attendance.length - 1];
      if (latest) {
        byStudent.set(String(rec.studentId), latest);
        if (classTotalDays === '' && latest.totalDays !== undefined) {
          classTotalDays = latest.totalDays;
        }
      }
    }

    const rows = students.map((st) => {
      const att = byStudent.get(String(st._id));
      return {
        student: st,
        presentDays: att?.presentDays ?? '',
        totalDays: att?.totalDays ?? (classTotalDays !== '' ? classTotalDays : ''),
      };
    });

    res.json({
      classId,
      academicYear: year,
      totalDays: classTotalDays,
      rows,
    });
  } catch (err) {
    console.error('Get attendance error:', err);
    res.status(500).json({ message: 'Failed to load class attendance' });
  }
}

async function saveClassAttendance(req, res) {
  try {
    const { classId, academicYearId, totalDays, entries } = req.body;
    if (!classId || !mongoose.isValidObjectId(classId)) {
      return res.status(400).json({ message: 'Valid classId is required' });
    }

    const resolvedYr = await resolveAcademicYear(academicYearId);
    if (!resolvedYr) {
      return res.status(400).json({ message: 'Academic year is required' });
    }

    const total = Number(totalDays);
    if (!Number.isFinite(total) || total < 0) {
      return res.status(400).json({ message: 'Total working days must be 0 or greater' });
    }
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ message: 'No student attendance entries provided' });
    }

    for (const entry of entries) {
      if (!entry.studentId || !mongoose.isValidObjectId(entry.studentId)) {
        return res.status(400).json({ message: 'Invalid studentId in entries' });
      }
      const present = Number(entry.presentDays || 0);
      if (!Number.isFinite(present) || present < 0 || present > total) {
        return res.status(400).json({
          message: `Present days (${present}) must be between 0 and Total Working Days (${total})`,
        });
      }
    }

    const ops = entries.map((entry) => ({
      updateOne: {
        filter: resolvedYr.isLegacy
          ? {
              studentId: entry.studentId,
              $or: [
                { academicYearId: resolvedYr._id },
                { academicYearId: { $exists: false } },
                { academicYearId: null },
              ],
            }
          : { studentId: entry.studentId, academicYearId: resolvedYr._id },
        update: {
          $set: {
            classId,
            studentId: entry.studentId,
            academicYearId: resolvedYr._id,
            attendance: [
              {
                presentDays: Number(entry.presentDays || 0),
                totalDays: total,
              },
            ],
          },
        },
        upsert: true,
      },
    }));

    await Attendance.bulkWrite(ops);
    await cacheDelPattern('resultLookup:');
    res.json({
      message: `Saved ${resolvedYr.name} attendance for ${entries.length} student(s) (Working Days: ${total})`,
    });
  } catch (err) {
    console.error('Save attendance error:', err);
    res.status(500).json({ message: 'Failed to save class attendance' });
  }
}

async function getSeatAllocation(req, res) {
  try {
    const { examNameId } = req.query;
    if (!examNameId || !mongoose.isValidObjectId(examNameId)) {
      return res.status(400).json({ message: 'Valid examNameId is required' });
    }
    const doc = await SeatAllocation.findOne({ examNameId }).lean();
    res.json(doc || null);
  } catch (err) {
    console.error('Get seat allocation error:', err);
    res.status(500).json({ message: 'Failed to load seat allocation' });
  }
}

async function generateSeatAllocation(req, res) {
  try {
    const {
      examNameId,
      hallsConfig,
      seatsPerBench,
      noAdjacentClassIds,
      spreadClassIds,
      includedClassIds,
    } = req.body;

    if (!examNameId || !mongoose.isValidObjectId(examNameId)) {
      return res.status(400).json({ message: 'Valid examNameId is required' });
    }
    if (!Array.isArray(hallsConfig) || hallsConfig.length === 0) {
      return res.status(400).json({ message: 'Configure at least one exam hall' });
    }

    const studentFilter = {};
    if (Array.isArray(includedClassIds) && includedClassIds.length > 0) {
      studentFilter.classNumber = { $in: includedClassIds };
    }

    const students = await Student.find(studentFilter)
      .populate('classNumber', 'classNumber')
      .sort({ rollNo: 1, name: 1 })
      .lean();

    const cleanSpreadIds = Array.isArray(spreadClassIds) ? spreadClassIds.map(String) : [];
    const spreadSet = new Set(cleanSpreadIds);
    const cleanNoAdjacentIds = Array.isArray(noAdjacentClassIds)
      ? noAdjacentClassIds.map(String).filter((id) => !spreadSet.has(id))
      : [];

    const result = allocateSeats({
      students,
      hallsConfig,
      seatsPerBench: Number(seatsPerBench) || 2,
      noAdjacentClassIds: cleanNoAdjacentIds,
      spreadClassIds: cleanSpreadIds,
    });

    const saved = await SeatAllocation.findOneAndUpdate(
      { examNameId },
      {
        examNameId,
        seatsPerBench: Number(seatsPerBench) || 2,
        noAdjacentClassIds: cleanNoAdjacentIds,
        spreadClassIds: cleanSpreadIds,
        includedClassIds: Array.isArray(includedClassIds) ? includedClassIds : [],
        hallsConfig,
        halls: result.halls,
        unseatedCount: result.unseatedCount,
        conflictCount: result.conflictCount,
      },
      { new: true, upsert: true }
    ).lean();

    res.json(saved);
  } catch (err) {
    console.error('Generate seat allocation error:', err);
    res.status(500).json({ message: 'Failed to generate seat allocation' });
  }
}

async function getSeatAllocationPdf(req, res) {
  try {
    const { examNameId } = req.query;
    if (!examNameId || !mongoose.isValidObjectId(examNameId)) {
      return res.status(400).json({ message: 'Valid examNameId is required' });
    }
    const [allocation, examName] = await Promise.all([
      SeatAllocation.findOne({ examNameId }).lean(),
      ExamName.findById(examNameId).lean(),
    ]);
    if (!allocation) {
      return res.status(404).json({ message: 'No seat allocation found for this exam. Generate it first.' });
    }

    const pdf = await renderEjsToPdf('seat-allocation', {
      allocation,
      examName: examName || { name: 'Examination' },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="exam-seat-allocation.pdf"');
    res.send(pdf);
  } catch (err) {
    console.error('Seat allocation PDF error:', err);
    res.status(500).json({ message: 'Failed to generate seat allocation PDF' });
  }
}

async function getSeatAllocationAttendancePdf(req, res) {
  try {
    const { examNameId } = req.query;
    if (!examNameId || !mongoose.isValidObjectId(examNameId)) {
      return res.status(400).json({ message: 'Valid examNameId is required' });
    }
    const [allocation, examName] = await Promise.all([
      SeatAllocation.findOne({ examNameId }).lean(),
      ExamName.findById(examNameId).lean(),
    ]);
    if (!allocation) {
      return res.status(404).json({ message: 'No seat allocation found for this exam. Generate it first.' });
    }

    const halls = (allocation.halls || []).map((hall) => {
      const classMap = new Map();
      let girlsCount = 0;
      let boysCount = 0;

      const collect = (benches, sideLabel) => {
        for (const bench of benches || []) {
          for (const st of bench.seats || []) {
            if (sideLabel === 'Girls') girlsCount++;
            else boysCount++;
            const clsKey = String(st.classNumber || 'Unassigned');
            if (!classMap.has(clsKey)) classMap.set(clsKey, []);
            classMap.get(clsKey).push({
              regNo: st.regNo,
              rollNo: st.rollNo,
              name: st.name,
              side: sideLabel,
              benchNumber: bench.benchNumber,
              gender: st.gender,
            });
          }
        }
      };

      collect(hall.girlsBenches, 'Girls');
      collect(hall.boysBenches, 'Boys');

      const classGroups = Array.from(classMap.entries())
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
        .map(([classNumber, students]) => ({
          classNumber,
          students: students.sort((a, b) => {
            if (a.side !== b.side) return a.side.localeCompare(b.side);
            return (Number(a.rollNo) || 0) - (Number(b.rollNo) || 0) || String(a.name).localeCompare(String(b.name));
          }),
        }));

      return {
        name: hall.name,
        girlsCount,
        boysCount,
        totalStudents: girlsCount + boysCount,
        classGroups,
      };
    });

    const pdf = await renderEjsToPdf('hall-attendance', {
      halls,
      examName: examName || { name: 'Examination' },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="exam-hall-attendance.pdf"');
    res.send(pdf);
  } catch (err) {
    console.error('Hall attendance PDF error:', err);
    res.status(500).json({ message: 'Failed to generate hall attendance PDF' });
  }
}

module.exports = {
  getAcademicYears,
  createAcademicYear,
  updateAcademicYear,
  activateAcademicYear,
  deleteAcademicYear,
  getStats,
  getStaffList,
  createStaff,
  updateStaff,
  deleteStaff,
  getClassDetails,
  createClass,
  updateClass,
  deleteClass,
  listStudents,
  getNextRegNo,
  createStudent,
  updateStudent,
  deleteStudent,
  promoteStudents,
  getBulkHallTickets,
  getBulkHallTicketsPdf,
  getSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  createExamName,
  updateExamName,
  publishExamResult,
  deleteExamName,
  getSchedules,
  saveSchedule,
  getStudentExams,
  addStudentExam,
  updateStudentExam,
  deleteStudentExam,
  getClassAttendance,
  saveClassAttendance,
  getSeatAllocation,
  generateSeatAllocation,
  getSeatAllocationPdf,
  getSeatAllocationAttendancePdf,
};
