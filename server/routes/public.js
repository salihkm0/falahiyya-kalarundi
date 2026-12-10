const express = require('express');
const publicController = require('../controllers/publicController');

const router = express.Router();

router.get('/classes', publicController.getClasses);
router.get('/exam-names', publicController.getExamNames);
router.get('/published-exam', publicController.getPublishedExam);

router.get('/hall-ticket/:regNo', publicController.getHallTicket);
router.get('/hall-ticket/:regNo/pdf', publicController.getHallTicketPdf);

router.get('/result/:regNo', publicController.getResult);
router.get('/result/:regNo/pdf', publicController.getResultPdf);
router.get('/result-lookup', publicController.getResultLookup);
router.get('/result-lookup/pdf', publicController.getResultLookupPdf);

router.get('/class-slip/:classId', publicController.getClassSlip);
router.get('/class-slip/:classId/pdf', publicController.getClassSlipPdf);

router.get('/class-results/:classId', publicController.getClassResults);

module.exports = router;
