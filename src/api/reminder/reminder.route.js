/**
 * Reminder Routes
 * Defines API endpoints for medication reminders
 */
const express = require('express');
const router = express.Router();
const reminder_controller = require('./reminder.controller');
const { protect } = require('../../../middleware/auth');

// All reminder routes require authentication
router.use(protect);

// Get all reminders for the current user
router.get('/', reminder_controller.get_user_reminders);

// Create a reminder manually (temporary API)
router.post('/create-manual', reminder_controller.create_manual_reminder);

// Get a specific reminder
router.get('/:id', reminder_controller.get_reminder);

// Update reminder settings
router.patch('/:id', reminder_controller.update_reminder);

// Toggle reminder active status
router.patch('/:id/toggle', reminder_controller.toggle_reminder);

// Delete a reminder
router.delete('/:id', reminder_controller.delete_reminder);

module.exports = router;
