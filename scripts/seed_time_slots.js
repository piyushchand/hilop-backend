/**
 * Seed Time Slots Script
 * 
 * This script will create 8 dummy time slots for the call booking system
 */

const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connect_db = require('../config/database');

// Load env vars
dotenv.config();

// Connect to database
connect_db();

// Load TimeSlot model
const TimeSlot = require('../src/api/call_booking/time_slot.model');
const User = require('../src/api/user/user.model');

// Function to create sample time slots
const create_time_slots = async () => {
  try {
    // Delete existing time slots
    await TimeSlot.deleteMany({});
    console.log('Existing time slots deleted');

    // Get an admin user to set as creator
    const admin = await User.findOne({ is_admin: true });

    if (!admin) {
      console.log('No admin user found. Please create an admin user first.');
      process.exit(1);
    }

    // Create time slots at different hours (8 slots from 10 AM to 5 PM)
    const time_slots = [
      {
        time: '10:00 AM',
        is_default_enabled: true,  // This one is enabled by default every day
        created_by: admin._id
      },
      {
        time: '11:00 AM',
        is_default_enabled: false, // This one is disabled by default
        created_by: admin._id
      },
      {
        time: '12:00 PM',
        is_default_enabled: false,
        created_by: admin._id
      },
      {
        time: '01:00 PM',
        is_default_enabled: true,  // This one is enabled by default every day
        created_by: admin._id
      },
      {
        time: '02:00 PM',
        is_default_enabled: true,  // This one is enabled by default every day
        created_by: admin._id
      },
      {
        time: '03:00 PM',
        is_default_enabled: false,
        created_by: admin._id
      },
      {
        time: '04:00 PM',
        is_default_enabled: false,
        created_by: admin._id
      },
      {
        time: '05:00 PM',
        is_default_enabled: true,  // This one is enabled by default every day
        created_by: admin._id
      }
    ];

    // Insert the time slots
    const created_slots = await TimeSlot.create(time_slots);
    console.log(`${created_slots.length} time slots created`);

    // Add some date-specific enabled dates for demonstration
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const next_week = new Date(today);
    next_week.setDate(next_week.getDate() + 7);

    // Enable the 11 AM slot specifically for tomorrow
    const slot_11am = created_slots.find(slot => slot.time === '11:00 AM');
    slot_11am.enabled_dates.push({
      date: tomorrow
    });
    await slot_11am.save();
    console.log('Added enabled date for 11:00 AM slot for tomorrow');

    // Enable the 03 PM slot specifically for next week
    const slot_3pm = created_slots.find(slot => slot.time === '03:00 PM');
    slot_3pm.enabled_dates.push({
      date: next_week
    });
    await slot_3pm.save();
    console.log('Added enabled date for 03:00 PM slot for next week');

    console.log('Time slots seeded successfully');
    process.exit();
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
};

// Run the seed function
create_time_slots();
