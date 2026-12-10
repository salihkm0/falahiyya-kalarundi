const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    rollNo: { type: Number, required: true },
    classNumber: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Class',
      required: true,
    },
    regNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    mobile: { type: Number },
    guardian: { type: String, trim: true, default: '' },
    place: { type: String, trim: true, default: '' },
    gender: { type: String, enum: ['male', 'female', 'other'], default: 'male' },
    dob: { type: Date },
    role: { type: String, default: 'student' },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: 'students' }
);

module.exports = mongoose.model('Student', studentSchema);
