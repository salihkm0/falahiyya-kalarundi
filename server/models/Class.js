const mongoose = require('mongoose');

const classSchema = new mongoose.Schema(
  {
    classNumber: { type: String, required: true, trim: true },
    academicYearId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicYear' },
    classTeacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    classTime: {
      start: { type: String, default: '' },
      end: { type: String, default: '' },
    },
    classSubjects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Subject' }],
  },
  { collection: 'classes' }
);

module.exports = mongoose.model('Class', classSchema);
