const DietPlan = require('./diet_plan.model');
const DietLog = require('./diet_log.model');
const async_handler = require('../../../middleware/async');
const ErrorResponse = require('../../../utils/errorResponse');

/**
 * @desc    Get the diet plan
 * @route   GET /api/v1/diet/plan
 * @access  Public
 */
const getDietPlan = async_handler(async (req, res) => {
  let diet_plan = await DietPlan.findOne({});
  
  // If no diet plan exists yet, return empty meal times
  if (!diet_plan) {
    return res.status(200).json({
      success: true,
      data: {
        meal_times: []
      }
    });
  }
  
  res.status(200).json({
    success: true,
    data: diet_plan
  });
});

/**
 * @desc    Update the diet plan
 * @route   PUT /api/v1/diet/plan
 * @access  Private/Admin
 */
const updateDietPlan = async_handler(async (req, res) => {
  let diet_plan = await DietPlan.findOne({});
  
  if (diet_plan) {
    // Update existing diet plan
    diet_plan = await DietPlan.findByIdAndUpdate(diet_plan._id, req.body, {
      new: true,
      runValidators: true
    });
  } else {
    // Create new diet plan if none exists
    diet_plan = await DietPlan.create(req.body);
  }
  
  res.status(200).json({
    success: true,
    data: diet_plan
  });
});

/**
 * @desc    Reset the diet plan
 * @route   DELETE /api/v1/diet/plan
 * @access  Private/Admin
 */
const resetDietPlan = async_handler(async (req, res) => {
  const diet_plan = await DietPlan.findOne({});
  
  if (diet_plan) {
    // Reset to empty meal times
    diet_plan.meal_times = [];
    await diet_plan.save();
  }
  
  res.status(200).json({
    success: true,
    data: diet_plan || { meal_times: [] }
  });
});

/**
 * @desc    Get user's diet logs
 * @route   GET /api/v1/diet/logs
 * @access  Private
 */
const getUserDietLogs = async_handler(async (req, res) => {
  // Get logs for the current user, with optional date filtering
  let query = { user: req.user.id };
  
  // Add date filtering if provided
  if (req.query.date) {
    const date_parts = req.query.date.split('-');
    if (date_parts.length === 3) {
      // Convert from dd-mm-yyyy to Date object
      const day = parseInt(date_parts[0], 10);
      const month = parseInt(date_parts[1], 10) - 1; // Month is 0-indexed in JS Date
      const year = parseInt(date_parts[2], 10);
      const date = new Date(year, month, day);
      
      if (isNaN(date.getTime())) {
        return res.status(400).json({
          success: false,
          error: 'Invalid date format. Please use dd-mm-yyyy format.'
        });
      }
      
      date.setHours(0, 0, 0, 0);
      query.date = date;
    } else {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Please use dd-mm-yyyy format.'
      });
    }
  }
  
  // If start_date and end_date are provided, create a date range query
  if (req.query.start_date && req.query.end_date) {
    // Parse start_date in dd-mm-yyyy format
    const start_parts = req.query.start_date.split('-');
    const end_parts = req.query.end_date.split('-');
    
    if (start_parts.length === 3 && end_parts.length === 3) {
      // Convert from dd-mm-yyyy to Date objects
      const start_day = parseInt(start_parts[0], 10);
      const start_month = parseInt(start_parts[1], 10) - 1; // Month is 0-indexed in JS Date
      const start_year = parseInt(start_parts[2], 10);
      
      const end_day = parseInt(end_parts[0], 10);
      const end_month = parseInt(end_parts[1], 10) - 1;
      const end_year = parseInt(end_parts[2], 10);
      
      const start_date = new Date(start_year, start_month, start_day);
      const end_date = new Date(end_year, end_month, end_day);
      
      if (isNaN(start_date.getTime()) || isNaN(end_date.getTime())) {
        return res.status(400).json({
          success: false,
          error: 'Invalid date format. Please use dd-mm-yyyy format.'
        });
      }
      
      start_date.setHours(0, 0, 0, 0);
      end_date.setHours(23, 59, 59, 999);
      
      query.date = {
        $gte: start_date,
        $lte: end_date
      };
    } else {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Please use dd-mm-yyyy format.'
      });
    }
  }
  
  const diet_logs = await DietLog.find(query).sort({ date: -1 });
  
  res.status(200).json({
    success: true,
    count: diet_logs.length,
    data: diet_logs
  });
});

/**
 * @desc    Get a single diet log by date
 * @route   GET /api/v1/diet/logs/:date
 * @access  Private
 */
const getDietLogByDate = async_handler(async (req, res, next) => {
  // Parse date in dd-mm-yyyy format
  const date_string = req.params.date;
  const date_parts = date_string.split('-');
  
  let date;
  
  if (date_parts.length === 3) {
    // Convert from dd-mm-yyyy to Date object
    const day = parseInt(date_parts[0], 10);
    const month = parseInt(date_parts[1], 10) - 1; // Month is 0-indexed in JS Date
    const year = parseInt(date_parts[2], 10);
    date = new Date(year, month, day);
    
    if (isNaN(date.getTime())) {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Please use dd-mm-yyyy format.'
      });
    }
  } else {
    return res.status(400).json({
      success: false,
      error: 'Invalid date format. Please use dd-mm-yyyy format.'
    });
  }
  
  date.setHours(0, 0, 0, 0);
  
  // Get the diet plan to ensure we have all meal times and items
  const diet_plan = await DietPlan.findOne({});
  
  if (!diet_plan) {
    return res.status(404).json({
      success: false,
      error: 'Diet plan not found'
    });
  }
  
  // Find the user's diet log for the requested date
  let diet_log = await DietLog.findOne({
    user: req.user.id,
    date: date
  });
  
  // If no log exists for this date, create a new log structure with all meal times and items
  if (!diet_log) {
    // Create a new diet log with all meal times and items from the diet plan
    const meal_times = diet_plan.meal_times.map(plan_meal_time => {
      // For each meal time in the plan, create a corresponding meal time in the log
      return {
        meal_time_id: plan_meal_time._id,
        name: plan_meal_time.name,
        total_consumed_calories: 0,
        max_calories: plan_meal_time.max_calories || 0,
        items: Array.isArray(plan_meal_time.options) ? plan_meal_time.options.map(plan_item => {
          // For each item in the meal time, create a corresponding item in the log
          return {
            meal_time_id: plan_meal_time._id,
            diet_item_id: plan_item._id,
            name: plan_item.name,
            calories: plan_item.calories,
            is_checked: false, // Default to not checked
            checked_at: null,
            image: plan_item.image || '',
            best_choice: plan_item.best_choice || false
          };
        }) : [] // Return empty array if items is undefined
      };
    });
    
    // Create the response object with all meal times and items
    return res.status(200).json({
      success: true,
      data: {
        user: req.user.id,
        date: date,
        total_calories: 0,
        daily_target: diet_plan.daily_calories_target || 1200,
        meal_times: meal_times
      }
    });
  }
  
  // If the log exists but some meal times or items are missing, add them with is_checked: false
  diet_plan.meal_times.forEach(plan_meal_time => {
    // Find the corresponding meal time in the log
    let log_meal_time = diet_log.meal_times.find(mt => 
      mt.meal_time_id && mt.meal_time_id.toString() === plan_meal_time._id.toString()
    );
    
    // If the meal time doesn't exist in the log, add it
    if (!log_meal_time) {
      diet_log.meal_times.push({
        meal_time_id: plan_meal_time._id,
        name: plan_meal_time.name,
        total_consumed_calories: 0,
        max_calories: plan_meal_time.max_calories || 0,
        items: []
      });
      log_meal_time = diet_log.meal_times[diet_log.meal_times.length - 1];
    }
    
    // For each item in the plan's meal time, check if it exists in the log
    if (Array.isArray(plan_meal_time.options)) {
      plan_meal_time.options.forEach(plan_item => {
        const item_exists = log_meal_time.items.some(item => 
          item.diet_item_id && item.diet_item_id.toString() === plan_item._id.toString()
        );
        
        // If the item doesn't exist in the log, add it with is_checked: false
        if (!item_exists) {
          log_meal_time.items.push({
            meal_time_id: plan_meal_time._id,
            diet_item_id: plan_item._id,
            name: plan_item.name,
            calories: plan_item.calories,
            is_checked: false, // Default to not checked
            checked_at: null,
            image: plan_item.image || '',
            best_choice: plan_item.best_choice || false
          });
        }
      });
    }
  });
  
  res.status(200).json({
    success: true,
    data: diet_log
  });
});

/**
 * @desc    Toggle a diet item as checked/unchecked using MongoDB _id
 * @route   PUT /api/v1/diet/log/toggle/:meal_time_id/:diet_item_id
 * @access  Private
 */
const toggleDietItem = async_handler(async (req, res) => {
  const { meal_time_id, diet_item_id } = req.params;
  const { is_checked, date } = req.body; // Optional parameters
  
  if (!meal_time_id || !diet_item_id) {
    return res.status(400).json({
      success: false,
      error: 'Please provide meal_time_id and diet_item_id'
    });
  }
  
  // Parse date or use current date if not provided
  let log_date;
  
  if (date) {
    // Parse date in dd-mm-yyyy format
    const date_parts = date.split('-');
    if (date_parts.length === 3) {
      // Convert from dd-mm-yyyy to Date object
      const day = parseInt(date_parts[0], 10);
      const month = parseInt(date_parts[1], 10) - 1; // Month is 0-indexed in JS Date
      const year = parseInt(date_parts[2], 10);
      log_date = new Date(year, month, day);
      
      if (isNaN(log_date.getTime())) {
        return res.status(400).json({
          success: false,
          error: 'Invalid date format. Please use dd-mm-yyyy format.'
        });
      }
    } else {
      return res.status(400).json({
        success: false,
        error: 'Invalid date format. Please use dd-mm-yyyy format.'
      });
    }
  } else {
    // Use current date
    const today = new Date();
    log_date = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  }
  
  // Find the diet plan to validate against available items
  const diet_plan = await DietPlan.findOne();
  if (!diet_plan) {
    return res.status(404).json({
      success: false,
      error: 'Diet plan not found'
    });
  }
  
  // Validate that meal_time_id exists in the diet plan
  const plan_meal_time = diet_plan.meal_times.id(meal_time_id);
  if (!plan_meal_time) {
    return res.status(404).json({
      success: false,
      error: `Meal time with ID '${meal_time_id}' not found in diet plan`
    });
  }
  
  // Validate that diet_item_id exists in the meal time
  const plan_item = plan_meal_time.options.id(diet_item_id);
  if (!plan_item) {
    return res.status(404).json({
      success: false,
      error: `Diet item with ID '${diet_item_id}' not found in meal time '${plan_meal_time.name}'`
    });
  }
  
  // Find diet log for the specified date and user
  let diet_log = await DietLog.findOne({
    user: req.user.id,
    date: log_date
  });
  
  // If no log exists yet for this date, create one with empty meal times
  if (!diet_log) {
    const meal_times = diet_plan.meal_times.map(mt => ({
      meal_time_id: mt._id,
      name: mt.name,
      total_consumed_calories: 0,
      max_calories: mt.max_calories || 0,
      items: []
    }));
    
    diet_log = await DietLog.create({
      user: req.user.id,
      date: log_date,
      total_calories: 0,
      daily_target: diet_plan.daily_calories_target || 1200,
      meal_times: meal_times
    });
  }
  
  // Find the meal time in the diet log or create if it doesn't exist
  let meal_time_idx = diet_log.meal_times.findIndex(mt => 
    mt.meal_time_id && mt.meal_time_id.toString() === meal_time_id.toString()
  );
  
  if (meal_time_idx === -1) {
    // Create a new meal time entry if it doesn't exist
    diet_log.meal_times.push({
      meal_time_id: meal_time_id,
      name: plan_meal_time.name,
      total_consumed_calories: 0,
      max_calories: plan_meal_time.max_calories,
      items: []
    });
    // Set index to the newly added meal time
    meal_time_idx = diet_log.meal_times.length - 1;
  }
  
  // Find the item in the meal time
  const item_idx = diet_log.meal_times[meal_time_idx].items.findIndex(item => 
    item.diet_item_id && item.diet_item_id.toString() === diet_item_id.toString()
  );
  
  // Determine the checked status (use parameter if provided, otherwise toggle current status)
  let new_checked_status;
  if (typeof is_checked === 'boolean') {
    new_checked_status = is_checked;
  } else if (item_idx !== -1) {
    new_checked_status = !diet_log.meal_times[meal_time_idx].items[item_idx].is_checked;
  } else {
    new_checked_status = true; // Default to checked if item doesn't exist yet
  }

  if (item_idx !== -1) {
    // Item exists, update its checked status if different
    const current_status = diet_log.meal_times[meal_time_idx].items[item_idx].is_checked;
    
    if (current_status !== new_checked_status) {
      diet_log.meal_times[meal_time_idx].items[item_idx].is_checked = new_checked_status;
      diet_log.meal_times[meal_time_idx].items[item_idx].checked_at = new_checked_status ? new Date() : null;
      
      // Update consumed calories
      const item_calories = diet_log.meal_times[meal_time_idx].items[item_idx].calories;
      
      if (new_checked_status) {
        // Item is now checked - add calories
        diet_log.meal_times[meal_time_idx].total_consumed_calories += item_calories;
        diet_log.total_calories += item_calories;
      } else {
        // Item is now unchecked - reduce calories
        diet_log.meal_times[meal_time_idx].total_consumed_calories -= item_calories;
        diet_log.total_calories -= item_calories;
      }
    }
  } else {
    // Item doesn't exist, create it
    const new_item = {
      meal_time_id: meal_time_id,
      diet_item_id: diet_item_id,
      name: plan_item.name,
      calories: plan_item.calories,
      is_checked: new_checked_status,
      checked_at: new_checked_status ? new Date() : null,
      image: plan_item.image || '',
      best_choice: plan_item.best_choice || false
    };
    
    diet_log.meal_times[meal_time_idx].items.push(new_item);
    
    // If item is checked, add calories to totals
    if (new_checked_status) {
      diet_log.meal_times[meal_time_idx].total_consumed_calories += plan_item.calories;
      diet_log.total_calories += plan_item.calories;
    }
  }
  
  // Save changes
  await diet_log.save();
  
  res.status(200).json({
    success: true,
    data: diet_log
  });
});

/**
 * @desc    Add item to diet log (only from diet plan) using MongoDB _id
 * @route   POST /api/v1/diet/logs
 * @access  Private
 */
const addDietLogItem = async_handler(async (req, res) => {
  const { meal_time_id, diet_item_id } = req.body;
  
  if (!meal_time_id || !diet_item_id) {
    return res.status(400).json({
      success: false,
      error: 'Please provide meal_time_id and diet_item_id'
    });
  }
  
  // Find the diet plan to validate against available items
  const diet_plan = await DietPlan.findOne();
  if (!diet_plan) {
    return res.status(404).json({
      success: false,
      error: 'Diet plan not found'
    });
  }
  
  // Validate meal time exists in diet plan using MongoDB's id() method
  const plan_meal_time = diet_plan.meal_times.id(meal_time_id);
  if (!plan_meal_time) {
    return res.status(404).json({
      success: false,
      error: `Meal time with ID '${meal_time_id}' not found in diet plan`
    });
  }
  
  // Validate item exists in meal time using MongoDB's id() method
  const plan_item = plan_meal_time.options.id(diet_item_id);
  if (!plan_item) {
    return res.status(404).json({
      success: false,
      error: `Diet item with ID '${diet_item_id}' not found in meal time '${plan_meal_time.name}'`
    });
  }
  
  // Get current date (without time)
  const today = new Date();
  const log_date = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  
  // Find or create diet log for today
  let diet_log = await DietLog.findOne({
    user: req.user.id,
    date: log_date
  });
  
  if (!diet_log) {
    // If no log exists for today, create one with empty meal times
    const meal_times = diet_plan.meal_times.map(mt => ({
      meal_time_id: mt._id,
      name: mt.name,
      total_consumed_calories: 0,
      max_calories: mt.max_calories || 0,
      items: []
    }));
    
    diet_log = await DietLog.create({
      user: req.user.id,
      date: log_date,
      total_calories: 0,
      daily_target: diet_plan.daily_calories_target || 1200,
      meal_times: meal_times
    });
  }
  
  // Find the meal time in diet log by MongoDB _id
  let meal_time_idx = diet_log.meal_times.findIndex(mt => 
    mt.meal_time_id && mt.meal_time_id.toString() === meal_time_id.toString()
  );
  
  // If meal time doesn't exist in log, create it
  if (meal_time_idx === -1) {
    diet_log.meal_times.push({
      meal_time_id: meal_time_id,
      name: plan_meal_time.name,
      total_consumed_calories: 0,
      max_calories: plan_meal_time.max_calories || 0,
      items: []
    });
    meal_time_idx = diet_log.meal_times.length - 1;
  }
  
  // Check if item already exists in diet log
  const item_exists = diet_log.meal_times[meal_time_idx].items.some(item => 
    item.diet_item_id && item.diet_item_id.toString() === diet_item_id.toString()
  );
  
  if (item_exists) {
    return res.status(400).json({
      success: false,
      error: `Diet item already exists in this meal time`
    });
  }
  
  // Add the item to diet log with checked status
  const new_item = {
    meal_time_id: meal_time_id,
    diet_item_id: diet_item_id,
    name: plan_item.name,
    calories: plan_item.calories,
    is_checked: true,
    checked_at: new Date(),
    image: plan_item.image || '',
    best_choice: plan_item.best_choice || false
  };
  
  diet_log.meal_times[meal_time_idx].items.push(new_item);
  
  // Update consumed calories
  diet_log.meal_times[meal_time_idx].total_consumed_calories += plan_item.calories;
  diet_log.total_calories += plan_item.calories;
  
  await diet_log.save();
  
  res.status(201).json({
    success: true,
    data: diet_log
  });
});

/**
 * @desc    Remove item from diet log
 * @route   DELETE /api/v1/diet/logs/:item_id
 * @access  Private
 */
const removeDietLogItem = async_handler(async (req, res, next) => {
  const { date, item_index } = req.body;
  
  // Format date to store only the date part (no time)
  const log_date = date ? new Date(date) : new Date();
  log_date.setHours(0, 0, 0, 0);
  
  // Find the diet log
  const diet_log = await DietLog.findOne({
    user: req.user.id,
    date: log_date
  });
  
  if (!diet_log) {
    return next(new ErrorResponse(`Diet log not found for date ${log_date.toISOString().split('T')[0]}`, 404));
  }
  
  // Check if item index is valid
  if (item_index < 0 || item_index >= diet_log.consumed_items.length) {
    return next(new ErrorResponse(`Invalid item index: ${item_index}`, 400));
  }
  
  // Subtract calories from total
  const removed_item = diet_log.consumed_items[item_index];
  diet_log.total_calories -= removed_item.calories;
  
  // Remove the item
  diet_log.consumed_items.splice(item_index, 1);
  
  await diet_log.save();
  
  res.status(200).json({
    success: true,
    data: diet_log
  });
});

/**
 * @desc    Clear diet log for a specific date
 * @route   DELETE /api/v1/diet/logs
 * @access  Private
 */
const clearDietLog = async_handler(async (req, res, next) => {
  const { date } = req.body;
  
  // Format date to store only the date part (no time)
  const log_date = date ? new Date(date) : new Date();
  log_date.setHours(0, 0, 0, 0);
  
  // Find the diet log
  const diet_log = await DietLog.findOne({
    user: req.user.id,
    date: log_date
  });
  
  if (!diet_log) {
    return next(new ErrorResponse(`Diet log not found for date ${log_date.toISOString().split('T')[0]}`, 404));
  }
  
  // Clear consumed items and reset total calories
  diet_log.consumed_items = [];
  diet_log.total_calories = 0;
  
  await diet_log.save();
  
  res.status(200).json({
    success: true,
    data: diet_log
  });
});

/**
 * @desc    Upload diet image to S3
 * @route   POST /api/v1/diet/upload
 * @access  Private
 */
const upload_diet_image = async_handler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'No image uploaded'
    });
  }

  const file_data = req.uploaded_files[0];

  res.status(200).json({
    success: true,
    data: {
      key: file_data.key,
      url: file_data.url,
      original_name: file_data.original_name,
      mime_type: file_data.mime_type,
      size: file_data.size
    }
  });
});

module.exports = {
  getDietPlan,
  updateDietPlan,
  resetDietPlan,
  getUserDietLogs,
  getDietLogByDate,
  toggleDietItem,
  clearDietLog,
  upload_diet_image
};
