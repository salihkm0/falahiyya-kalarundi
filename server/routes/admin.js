const express = require('express');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const adminController = require('../controllers/adminController');

const router = express.Router();
router.use(requireAuth, requireAdmin);

router.get('/stats', adminController.getStats);

router.get('/academic-years', adminController.getAcademicYears);
router.post('/academic-years', adminController.createAcademicYear);
router.put('/academic-years/:id', adminController.updateAcademicYear);
router.put('/academic-years/:id/activate', adminController.activateAcademicYear);
router.delete('/academic-years/:id', adminController.deleteAcademicYear);

router.get('/staff', adminController.getStaffList);
router.post('/staff', adminController.createStaff);
router.put('/staff/:id', adminController.updateStaff);
router.delete('/staff/:id', adminController.deleteStaff);

router.get('/classes/:id', adminController.getClassDetails);
router.post('/classes', adminController.createClass);
router.put('/classes/:id', adminController.updateClass);
router.delete('/classes/:id', adminController.deleteClass);

router.get('/students', adminController.listStudents);
router.get('/students/next-reg-no', adminController.getNextRegNo);
router.post('/students', adminController.createStudent);
router.put('/students/:id', adminController.updateStudent);
router.delete('/students/:id', adminController.deleteStudent);
router.post('/students/promote', adminController.promoteStudents);

router.get('/hall-tickets/class/:classId', adminController.getBulkHallTickets);
router.get('/hall-tickets/class/:classId/pdf', adminController.getBulkHallTicketsPdf);

router.get('/subjects', adminController.getSubjects);
router.post('/subjects', adminController.createSubject);
router.put('/subjects/:id', adminController.updateSubject);
router.delete('/subjects/:id', adminController.deleteSubject);
router.post('/exam-names', adminController.createExamName);
router.put('/exam-names/:id', adminController.updateExamName);
router.put('/exam-names/:id/publish', adminController.publishExamResult);
router.delete('/exam-names/:id', adminController.deleteExamName);

router.get('/schedules', adminController.getSchedules);
router.put('/schedules', adminController.saveSchedule);

router.get('/exams', adminController.getStudentExams);
router.post('/exams', adminController.addStudentExam);
router.put('/exams/:id', adminController.updateStudentExam);
router.delete('/exams/:id', adminController.deleteStudentExam);

router.get('/attendance', adminController.getClassAttendance);
router.put('/attendance', adminController.saveClassAttendance);

router.get('/seat-allocation', adminController.getSeatAllocation);
router.post('/seat-allocation/generate', adminController.generateSeatAllocation);
router.get('/seat-allocation/pdf', adminController.getSeatAllocationPdf);
router.get('/seat-allocation/attendance-pdf', adminController.getSeatAllocationAttendancePdf);

module.exports = router;
