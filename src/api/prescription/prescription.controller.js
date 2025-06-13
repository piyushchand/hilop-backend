/**
 * Prescription Controller
 * Handles prescription-related API endpoints
 */
const asyncHandler = require('../../../middleware/async');
const ErrorResponse = require('../../../utils/errorResponse');
const Prescription = require('./prescription.model');
const Order = require('../order/order.model');
const User = require('../user/user.model');
const Product = require('../product/product.model');
const { get_company_data } = require('../../../utils/companyService');
const mongoose = require('mongoose');

/**
 * @desc    Get prescription by order ID
 * @route   GET /api/v1/prescriptions/:id
 * @access  Private
 */
exports.getPrescriptionByOrderId = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  // Find the order first to check if it exists and belongs to the user
  const order = await Order.findOne({ 
    _id: id,
    user: req.user.id 
  });

  if (!order) {
    return next(new ErrorResponse(`Order with ID ${id} not found`, 404));
  }

  // Find prescription or create one if it doesn't exist
  let prescription = await Prescription.findOne({ order: id })
    .populate({
      path: 'user',
      select: 'name email mobile_number birthdate gender'
    });

  if (!prescription) {
    // Create a new prescription if it doesn't exist
    const user = await User.findById(order.user);
    
    // Get prescription items from order
    const prescriptionItems = await Promise.all(
      order.items.map(async (item) => {
        const product = await Product.findById(item.product);
        
        if (!product) {
          return null;
        }
        
        return {
          product: product._id,
          name: item.name,
          dosage_instruction: product.dosage_instruction || { en: '', hi: '' },
          take_in_morning: product.take_in_morning || false,
          morning_time: product.default_morning_time || "08:00",
          take_in_afternoon: product.take_in_afternoon || false,
          afternoon_time: product.default_afternoon_time || "13:00",
          take_in_night: product.take_in_night || false,
          night_time: product.default_night_time || "20:00"
        };
      })
    );
    
    // Filter out null items
    const validPrescriptionItems = prescriptionItems.filter(item => item !== null);
    
    prescription = await Prescription.create({
      user: user._id,
      order: order._id,
      order_number: order.order_number || '',
      order_date: order.createdAt,
      items: validPrescriptionItems
    });
    
    // Populate user information
    prescription = await Prescription.findById(prescription._id)
      .populate({
        path: 'user',
        select: 'name email mobile_number birthdate gender'
      });
  }

  // Calculate age from birthdate
  const birthdate = prescription.user.birthdate;
  const today = new Date();
  const age = today.getFullYear() - birthdate.getFullYear() - 
    (today.getMonth() < birthdate.getMonth() || 
    (today.getMonth() === birthdate.getMonth() && today.getDate() < birthdate.getDate()) ? 1 : 0);

  // Get company data
  const company_data = await get_company_data();

  // Format the response
  const response = {
    prescription_id: prescription._id,
    order_number: prescription.order_number,
    order_date: prescription.order_date,
    patient: {
      name: prescription.user.name,
      age: age,
      gender: prescription.user.gender,
      mobile_number: prescription.user.mobile_number
    },
    doctor: {
      name: company_data.doctor.name,
      degree: company_data.doctor.degree,
      registration_number: company_data.doctor.registration_number,
      signature_image: company_data.doctor.signature_image
    },
    medications: prescription.items.map(item => ({
      name: item.name,
      dosage_instruction: item.dosage_instruction,
      timing: {
        morning: item.take_in_morning ? item.morning_time : null,
        afternoon: item.take_in_afternoon ? item.afternoon_time : null,
        night: item.take_in_night ? item.night_time : null
      }
    })),
    notes: prescription.notes || '',
    created_at: prescription.createdAt,
    updated_at: prescription.updatedAt
  };

  res.status(200).json({
    success: true,
    data: response
  });
});

/**
 * @desc    Get all prescriptions for the authenticated user
 * @route   GET /api/v1/prescriptions
 * @access  Private
 */
exports.getUserPrescriptions = asyncHandler(async (req, res, next) => {
  const prescriptions = await Prescription.find({ user: req.user.id })
    .select('order_number order_date createdAt')
    .sort('-createdAt');

  res.status(200).json({
    success: true,
    count: prescriptions.length,
    data: prescriptions
  });
});

/**
 * @desc    Get prescription by prescription ID
 * @route   GET /api/v1/prescriptions/:id
 * @access  Private
 */
exports.getPrescriptionById = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  
  // Validate if ID is a valid MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new ErrorResponse(`Invalid prescription ID format`, 400));
  }

  // Find the prescription by ID
  let prescription = await Prescription.findById(id)
    .populate({
      path: 'user',
      select: 'name email mobile_number birthdate gender'
    });

  if (!prescription) {
    return next(new ErrorResponse(`Prescription with ID ${id} not found`, 404));
  }

  // Check if the user has access to this prescription
  if (prescription.user._id.toString() !== req.user.id && !req.user.is_admin) {
    return next(new ErrorResponse(`Not authorized to access this prescription`, 403));
  }

  // Calculate age from birthdate
  const birthdate = prescription.user.birthdate;
  const today = new Date();
  const age = today.getFullYear() - birthdate.getFullYear() - 
    (today.getMonth() < birthdate.getMonth() || 
    (today.getMonth() === birthdate.getMonth() && today.getDate() < birthdate.getDate()) ? 1 : 0);

  // Get company data
  const company_data = await get_company_data();

  // Format the response
  const response = {
    prescription_id: prescription._id,
    order_number: prescription.order_number,
    order_date: prescription.order_date,
    patient: {
      name: prescription.user.name,
      age: age,
      gender: prescription.user.gender,
      mobile_number: prescription.user.mobile_number
    },
    doctor: {
      name: company_data.doctor.name,
      degree: company_data.doctor.degree,
      registration_number: company_data.doctor.registration_number,
      signature_image: company_data.doctor.signature_image
    },
    medications: prescription.items.map(item => ({
      name: item.name,
      dosage_instruction: item.dosage_instruction,
      timing: {
        morning: item.take_in_morning ? item.morning_time : null,
        afternoon: item.take_in_afternoon ? item.afternoon_time : null,
        night: item.take_in_night ? item.night_time : null
      }
    })),
    notes: prescription.notes || '',
    created_at: prescription.createdAt,
    updated_at: prescription.updatedAt
  };

  res.status(200).json({
    success: true,
    data: response
  });
});

/**
 * @desc    Update prescription notes
 * @route   PUT /api/v1/prescriptions/:id
 * @access  Private (Admin only)
 */
exports.updatePrescriptionNotes = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  const { notes } = req.body;

  // Check if user is admin
  if (!req.user.is_admin) {
    return next(new ErrorResponse('Not authorized to update prescription notes', 403));
  }

  const prescription = await Prescription.findOne({ order: id });

  if (!prescription) {
    return next(new ErrorResponse(`Prescription with order ID ${id} not found`, 404));
  }

  prescription.notes = notes;
  await prescription.save();

  res.status(200).json({
    success: true,
    data: prescription
  });
});
