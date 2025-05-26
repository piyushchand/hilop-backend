/**
 * Prescription Routes
 * Defines API routes for prescription-related operations
 */
const express = require('express');
const router = express.Router();
const { 
  getPrescriptionByOrderId, 
  getUserPrescriptions,
  updatePrescriptionNotes 
} = require('./prescription.controller');
const { protect } = require('../../../middleware/auth');

// Get all prescriptions for the authenticated user
router.get('/', protect, getUserPrescriptions);

// Get prescription by order ID
router.get('/:id', protect, getPrescriptionByOrderId);

// Update prescription notes (admin only)
router.put('/:id', protect, updatePrescriptionNotes);

module.exports = router;
