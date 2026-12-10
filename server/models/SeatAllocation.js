const mongoose = require('mongoose');

const seatAllocationSchema = new mongoose.Schema(
  {
    examNameId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExamName',
      required: true,
      unique: true,
    },
    seatsPerBench: { type: Number, required: true, default: 2 },
    noAdjacentClassIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Class' }],
    spreadClassIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Class' }],
    includedClassIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Class' }],
    hallsConfig: [
      {
        name: { type: String, required: true },
        totalSeats: { type: Number, required: true },
      },
    ],
    halls: [
      {
        name: { type: String },
        totalSeats: { type: Number },
        girlsBenches: [
          {
            benchNumber: { type: Number },
            seats: [
              {
                seatNumber: { type: Number },
                seatSlot: { type: Number },
                studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
                regNo: { type: String },
                rollNo: { type: Number },
                name: { type: String },
                gender: { type: String },
                classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class' },
                classNumber: { type: String },
              },
            ],
          },
        ],
        boysBenches: [
          {
            benchNumber: { type: Number },
            seats: [
              {
                seatNumber: { type: Number },
                seatSlot: { type: Number },
                studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
                regNo: { type: String },
                rollNo: { type: Number },
                name: { type: String },
                gender: { type: String },
                classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class' },
                classNumber: { type: String },
              },
            ],
          },
        ],
      },
    ],
    unseatedCount: { type: Number, default: 0 },
    conflictCount: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'seatallocations' }
);

module.exports = mongoose.model('SeatAllocation', seatAllocationSchema);
