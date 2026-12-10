const mongoose = require('mongoose');

const academicYearSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    isActive: { type: Boolean, default: false },
    isLegacy: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'academicyears' }
);

module.exports = mongoose.model('AcademicYear', academicYearSchema);
