/**
 * Allocates students into Exam Halls where:
 * 1. Every Hall has a Girls Side (female) and a Boys Side (male) — never mixed on a bench.
 * 2. Classes in `noAdjacentClassIds` do not sit next to the same class on the same bench.
 * 3. Classes in `spreadClassIds` are distributed across different halls first (e.g. 4 boys -> 4 halls).
 */
function buildBenchesForPool(poolStudents, seatsPerBench, noAdjacentSet, benchCap = 0) {
  const N = poolStudents.length;
  if (N === 0) return { benches: [], conflictCount: 0 };

  const queues = new Map();
  for (const st of poolStudents) {
    const cid = String(st.classNumber?._id || st.classNumber || '');
    if (!queues.has(cid)) queues.set(cid, []);
    queues.get(cid).push(st);
  }

  const rawB = benchCap > 0 ? benchCap : Math.ceil(N / seatsPerBench);
  const B = seatsPerBench >= 2 && N <= rawB * 2 ? Math.min(rawB, Math.ceil(N / 2)) : rawB;
  const base = Math.floor(N / B);
  const rem = N % B;

  const benches = [];
  let conflictCount = 0;
  let remaining = N;

function getActiveSlots(seatsPerBench, targetSeats) {
  if (targetSeats <= 0) return [];
  if (targetSeats === 1) return [0];
  if (targetSeats === 2 && seatsPerBench === 3) return [0, 2];
  if (targetSeats === 2 && seatsPerBench === 4) return [0, 3];
  if (targetSeats === 3 && seatsPerBench === 4) return [0, 1, 3];
  return Array.from({ length: targetSeats }, (_, i) => i);
}

  for (let b = 0; b < B && remaining > 0; b++) {
    const targetSeats = Math.min(seatsPerBench, b < rem ? base + 1 : base);
    if (targetSeats <= 0) continue;

    const activeSlots = getActiveSlots(seatsPerBench, targetSeats);
    const benchSeats = [];

    for (let s = 0; s < activeSlots.length && remaining > 0; s++) {
      const curSlot = activeSlots[s];
      let bestCid = null;
      let bestLen = -1;

      for (const [cid, list] of queues.entries()) {
        if (list.length === 0) continue;
        const wouldConflict =
          noAdjacentSet.has(cid) &&
          benchSeats.some((p) => Math.abs(p.seatSlot - curSlot) === 1 && p.cid === cid);
        if (!wouldConflict && list.length > bestLen) {
          bestLen = list.length;
          bestCid = cid;
        }
      }

      let isConflict = false;
      if (!bestCid) {
        isConflict = true;
        for (const [cid, list] of queues.entries()) {
          if (list.length > bestLen) {
            bestLen = list.length;
            bestCid = cid;
          }
        }
      }

      if (!bestCid) break;
      if (isConflict) conflictCount++;

      const student = queues.get(bestCid).shift();
      remaining--;
      benchSeats.push({ student, seatSlot: curSlot, cid: bestCid });
    }

    benches.push(benchSeats);
  }

  return { benches, conflictCount };
}

/**
 * Splits a gender pool across halls round-robin for `spreadClassIds` first,
 * then balances remaining students across halls proportionally, and builds
 * anti-adjacent benches within each hall's side.
 */
function distributePoolAcrossHalls({
  poolStudents,
  hallBenchCaps,
  seatsPerBench,
  noAdjacentSet,
  spreadSet,
}) {
  const numHalls = hallBenchCaps.length;
  const hallBuckets = Array.from({ length: numHalls }, () => []);
  const hallSeatCaps = hallBenchCaps.map((b) => b * seatsPerBench);

  const spreadStudents = poolStudents.filter((s) =>
    spreadSet.has(String(s.classNumber?._id || s.classNumber || ''))
  );
  const regularStudents = poolStudents.filter(
    (s) => !spreadSet.has(String(s.classNumber?._id || s.classNumber || ''))
  );

  // 1. Place spread-class students round-robin across halls (e.g. 4 boys -> 1 in each of 4 halls)
  // Group spreadStudents by class so each class spreads evenly across halls
  const spreadByClass = new Map();
  for (const st of spreadStudents) {
    const cid = String(st.classNumber?._id || st.classNumber || '');
    if (!spreadByClass.has(cid)) spreadByClass.set(cid, []);
    spreadByClass.get(cid).push(st);
  }

  let rrIdx = 0;
  let unseated = 0;
  for (const list of spreadByClass.values()) {
    for (const st of list) {
      let placed = false;
      for (let attempt = 0; attempt < numHalls; attempt++) {
        const h = (rrIdx + attempt) % numHalls;
        if (hallBuckets[h].length < hallSeatCaps[h]) {
          hallBuckets[h].push(st);
          rrIdx = (h + 1) % numHalls;
          placed = true;
          break;
        }
      }
      if (!placed) unseated++;
    }
  }

  // 2. Distribute regular students across halls proportionally/round-robin by class
  const regByClass = new Map();
  for (const st of regularStudents) {
    const cid = String(st.classNumber?._id || st.classNumber || '');
    if (!regByClass.has(cid)) regByClass.set(cid, []);
    regByClass.get(cid).push(st);
  }

  // Interleave regular students into halls round-robin so every hall gets mixed classes
  let hCursor = 0;
  for (const list of regByClass.values()) {
    for (const st of list) {
      let placed = false;
      for (let attempt = 0; attempt < numHalls; attempt++) {
        const h = (hCursor + attempt) % numHalls;
        if (hallBuckets[h].length < hallSeatCaps[h]) {
          hallBuckets[h].push(st);
          hCursor = (h + 1) % numHalls;
          placed = true;
          break;
        }
      }
      if (!placed) unseated++;
    }
  }

  // 3. Build benches inside each hall's side, balancing students evenly across benches
  let totalConflicts = 0;
  const hallBenches = hallBuckets.map((bucket, idx) => {
    const res = buildBenchesForPool(bucket, seatsPerBench, noAdjacentSet, hallBenchCaps[idx]);
    totalConflicts += res.conflictCount;
    return res.benches;
  });

  return { hallBenches, totalConflicts, unseated };
}

function allocateSeats({
  students,
  hallsConfig,
  seatsPerBench = 2,
  noAdjacentClassIds = [],
  spreadClassIds = [],
}) {
  const perBench = Math.max(1, Number(seatsPerBench) || 2);
  const noAdjSet = new Set((noAdjacentClassIds || []).map(String));
  const spreadSet = new Set((spreadClassIds || []).map(String));

  const girls = students.filter((s) => s.gender === 'female');
  const boys = students.filter((s) => s.gender !== 'female'); // male + other on boys side

  const totalStudents = girls.length + boys.length;
  const girlsRatio = totalStudents > 0 ? girls.length / totalStudents : 0.5;

  // Allocate bench capacities per hall split into Girls Side and Boys Side
  const girlsBenchCaps = [];
  const boysBenchCaps = [];
  for (const hc of hallsConfig) {
    const totalBenches = Math.floor(Math.max(0, Number(hc.totalSeats) || 0) / perBench);
    let gCaps = Math.round(totalBenches * girlsRatio);
    if (girls.length > 0 && totalBenches >= 2 && gCaps === 0) gCaps = 1;
    if (boys.length > 0 && totalBenches >= 2 && gCaps === totalBenches) gCaps = totalBenches - 1;
    const bCaps = Math.max(0, totalBenches - gCaps);
    girlsBenchCaps.push(gCaps);
    boysBenchCaps.push(bCaps);
  }

  const girlsDist = distributePoolAcrossHalls({
    poolStudents: girls,
    hallBenchCaps: girlsBenchCaps,
    seatsPerBench: perBench,
    noAdjacentSet: noAdjSet,
    spreadSet,
  });

  const boysDist = distributePoolAcrossHalls({
    poolStudents: boys,
    hallBenchCaps: boysBenchCaps,
    seatsPerBench: perBench,
    noAdjacentSet: noAdjSet,
    spreadSet,
  });

  let seatCounter = 1;
  const mapSideBenches = (rawBenches) =>
    rawBenches.map((seats, idx) => ({
      benchNumber: idx + 1,
      seats: seats.map(({ student: st, seatSlot }) => ({
        seatNumber: seatCounter++,
        seatSlot,
        studentId: st._id,
        regNo: st.regNo,
        rollNo: st.rollNo,
        name: st.name,
        gender: st.gender || 'male',
        classId: st.classNumber?._id || st.classNumber,
        classNumber: st.classNumber?.classNumber || '',
      })),
    }));

  const halls = hallsConfig.map((hc, idx) => ({
    name: hc.name,
    totalSeats: Math.max(0, Number(hc.totalSeats) || 0),
    girlsBenches: mapSideBenches(girlsDist.hallBenches[idx] || []),
    boysBenches: mapSideBenches(boysDist.hallBenches[idx] || []),
  }));

  const seatedCount = halls.reduce(
    (sum, h) =>
      sum +
      h.girlsBenches.reduce((gs, b) => gs + b.seats.length, 0) +
      h.boysBenches.reduce((bs, b) => bs + b.seats.length, 0),
    0
  );

  return {
    halls,
    seatedCount,
    unseatedCount: Math.max(0, students.length - seatedCount),
    conflictCount: girlsDist.totalConflicts + boysDist.totalConflicts,
  };
}

module.exports = { allocateSeats };
