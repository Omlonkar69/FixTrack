const express = require('express');
const {
  trackJob,
  streamTicket,
  submitCustomerApproval,
  submitFeedback,
} = require('../controllers/jobController');

const router = express.Router();

router.get('/:ticketId/stream', streamTicket);
router.get('/:ticketId', trackJob);
router.post('/:ticketId/approval', submitCustomerApproval);
router.post('/:ticketId/feedback', submitFeedback);

module.exports = router;
