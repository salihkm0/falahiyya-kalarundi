const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
  {
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class' },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear' },
    attendance: [
      {
        presentDays: { type: Number, default: 0 },
        totalDays: { type: Number, default: 0 },
      },
    ],
  },
  { collection: 'attendances' }
);

module.exports = mongoose.model('Attendance', attendanceSchema);
