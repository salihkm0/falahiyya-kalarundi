const mongoose = require('mongoose');

const examNameSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear' },
    academicYear: { type: String, trim: true, default: '' },
    examCenter: { type: String, trim: true, default: 'Falahiyya Madrasa Exam Hall' },
    instructions: {
      type: [String],
      default: [
        'Bring this Hall Ticket to the exam hall for every paper.',
        'Report to the exam hall at least 15 minutes before the scheduled time.',
        'Electronic gadgets and unauthorized materials are strictly prohibited.',
      ],
    },
    isPublishedResult: { type: Boolean, default: false },
  },
  { collection: 'examnames' }
);

module.exports = mongoose.model('ExamName', examNameSchema);
