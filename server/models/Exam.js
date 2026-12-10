const mongoose = require('mongoose');

const examSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    examNameId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExamName',
    },
    subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Subject' }],
    marks: {
      totalMark: { type: Number, required: true, default: 50 },
      obtainedMark: { type: Number, required: true, default: 0 },
    },
    examDate: { type: Date, default: Date.now },
  },
  { collection: 'exams' }
);

module.exports = mongoose.model('Exam', examSchema);
