const mongoose = require('mongoose');

const examScheduleSchema = new mongoose.Schema(
  {
    examNameId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamName', required: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
    examCenter: { type: String, default: 'Falahiyya Madrasa Exam Hall' },
    instructions: {
      type: [String],
      default: [
        'Bring this Hall Ticket to the exam hall for every paper.',
        'Report to the exam hall at least 15 minutes before the scheduled time.',
        'Electronic gadgets and unauthorized materials are strictly prohibited.',
      ],
    },
    timetable: [
      {
        paperTitle: { type: String, default: '' },
        subjectIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Subject' }],
        subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject' },
        date: { type: String, default: '' },
        time: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true, collection: 'examschedules' }
);

examScheduleSchema.index({ examNameId: 1, classId: 1 }, { unique: true });

module.exports = mongoose.model('ExamSchedule', examScheduleSchema);
