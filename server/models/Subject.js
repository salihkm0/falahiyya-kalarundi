const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema(
  {
    subjectName: { type: String, required: true, trim: true },
  },
  { timestamps: true, collection: 'subjects' }
);

module.exports = mongoose.model('Subject', subjectSchema);
