function calculateGrade(percentage) {
  if (percentage >= 90) return 'A+';
  if (percentage >= 80) return 'A';
  if (percentage >= 70) return 'B+';
  if (percentage >= 60) return 'B';
  if (percentage >= 50) return 'C+';
  if (percentage >= 40) return 'C';
  if (percentage >= 35) return 'D';
  return 'F';
}

function computeResultSummary(examDocs) {
  const subjects = examDocs.map((doc) => {
    const total = Number(doc.marks?.totalMark || 0);
    const obtained = Number(doc.marks?.obtainedMark || 0);
    const pct = total > 0 ? Math.round((obtained / total) * 1000) / 10 : 0;
    const passMark = Math.ceil(total * 0.35);
    const passed = obtained >= passMark;
    const subjectName =
      doc.subjects && doc.subjects.length > 0
        ? doc.subjects.map((s) => s.subjectName || 'Subject').join(', ')
        : 'Subject';
    return {
      _id: doc._id,
      subjectId: doc.subjects?.[0]?._id || null,
      subjectName,
      totalMark: total,
      obtainedMark: obtained,
      percentage: pct,
      grade: calculateGrade(pct),
      passed,
      examDate: doc.examDate,
    };
  });

  const totalMax = subjects.reduce((sum, s) => sum + s.totalMark, 0);
  const totalObtained = subjects.reduce((sum, s) => sum + s.obtainedMark, 0);
  const overallPercentage =
    totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
  const allPassed = subjects.length > 0 && subjects.every((s) => s.passed);

  return {
    subjects,
    totalMax,
    totalObtained,
    overallPercentage,
    overallGrade: subjects.length > 0 ? calculateGrade(overallPercentage) : '-',
    status: subjects.length === 0 ? 'Pending' : allPassed ? 'PASS' : 'FAIL',
  };
}

module.exports = { calculateGrade, computeResultSummary };
