const { body } = require('express-validator');

/**
 * Company data validation rules
 */
exports.company_validator = [
  // Company details
  body('name')
    .notEmpty()
    .withMessage('Company name is required')
    .trim(),
  
  body('tagline')
    .optional()
    .trim(),
  
  // Contact information
  body('email')
    .optional()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .trim(),
  
  body('phone')
    .optional()
    .trim(),
  
  body('website')
    .optional()
    .isURL()
    .withMessage('Please provide a valid URL for the website')
    .trim(),
  
  // Doctor information
  body('doctor.name')
    .optional()
    .trim(),
  
  body('doctor.degree')
    .optional()
    .trim(),
  
  body('doctor.registration_number')
    .optional()
    .trim(),
  
  body('doctor.signature_image')
    .optional()
    .isURL()
    .withMessage('Please provide a valid URL for signature image')
    .trim(),
  
  // Address information
  body('address.line1')
    .optional()
    .trim(),
  
  body('address.line2')
    .optional()
    .trim(),
  
  body('address.city')
    .optional()
    .trim(),
  
  body('address.state')
    .optional()
    .trim(),
  
  body('address.zipcode')
    .optional()
    .trim(),
  
  body('address.country')
    .optional()
    .trim(),
  
  // Social media
  body('social.facebook')
    .optional()
    .isURL()
    .withMessage('Please provide a valid URL for Facebook')
    .trim(),
  
  body('social.instagram')
    .optional()
    .isURL()
    .withMessage('Please provide a valid URL for Instagram')
    .trim(),
  
  body('social.twitter')
    .optional()
    .isURL()
    .withMessage('Please provide a valid URL for Twitter')
    .trim(),
  
  // Logo
  body('logo.url')
    .optional()
    .isURL()
    .withMessage('Please provide a valid URL for logo')
    .trim(),
  
  body('logo.width')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Logo width must be a positive integer'),
  
  body('logo.height')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Logo height must be a positive integer'),
  
  // Legal information
  body('legal.company_registration')
    .optional()
    .trim(),
  
  body('legal.gst')
    .optional()
    .trim(),
  
  body('legal.terms')
    .optional()
    .isURL()
    .withMessage('Please provide a valid URL for terms')
    .trim(),
  
  body('legal.privacy')
    .optional()
    .isURL()
    .withMessage('Please provide a valid URL for privacy policy')
    .trim(),
  
  // Product settings
  body('product.auto_add_threshold_days')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Auto add threshold days must be a positive integer'),
  
  // Invoice settings
  body('invoice.prefix')
    .optional()
    .trim(),
  
  body('invoice.footer.text')
    .optional()
    .trim(),
  
  body('invoice.footer.subtext')
    .optional()
    .trim(),
  
  body('invoice.terms')
    .optional()
    .isArray()
    .withMessage('Invoice terms must be an array')
];
