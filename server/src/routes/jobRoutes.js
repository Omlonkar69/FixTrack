const express = require('express');
const {
  createJob,
  listJobs,
  getPartsList,
  getJobById,
  acknowledgeJob,
  updateQuote,
  updateStatus,
  updatePayment,
} = require('../controllers/jobController');
const { protect, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.use(protect);

router.post('/', authorize('admin', 'staff'), upload.single('devicePhoto'), createJob);
router.get('/', authorize('admin'), listJobs);
router.get('/parts-list', authorize('admin'), getPartsList);
router.get('/:id', authorize('admin'), getJobById);
router.patch('/:id/acknowledge', authorize('admin'), acknowledgeJob);
router.patch('/:id/quote', authorize('admin'), updateQuote);
router.patch('/:id/status', authorize('admin'), updateStatus);
router.patch('/:id/payment', authorize('admin'), updatePayment);

module.exports = router;
