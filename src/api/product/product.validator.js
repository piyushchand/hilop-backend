/**
 * Product Validators
 * Validation rules for product operations
 */
const { body, query, param } = require('express-validator');

/**
 * Validation for translated string fields
 */
const translated_string_validation = (field_path) => [
  body(`${field_path}.en`)
    .notEmpty().withMessage(`English ${field_path} is required`)
    .isString().withMessage(`English ${field_path} must be a string`),
  
  body(`${field_path}.hi`)
    .optional()
    .isString().withMessage(`Hindi ${field_path} must be a string`)
];

/**
 * Validation for translated array fields
 */
const translated_array_validation = (field_path) => [
  body(`${field_path}.en`)
    .optional()
    .isArray().withMessage(`English ${field_path} must be an array`),
  
  body(`${field_path}.hi`)
    .optional()
    .isArray().withMessage(`Hindi ${field_path} must be an array`)
];

/**
 * Validation rules for price object
 */
const price_validation = [
  body('price.base_price')
    .notEmpty().withMessage('Base price is required')
    .isNumeric().withMessage('Base price must be a number')
    .custom(value => value >= 0).withMessage('Base price cannot be negative'),
  
  body('price.final_price')
    .notEmpty().withMessage('Final price is required')
    .isNumeric().withMessage('Final price must be a number')
    .custom(value => value >= 0).withMessage('Final price cannot be negative'),
  
  body('price.discount')
    .optional()
    .isNumeric().withMessage('Discount must be a number')
    .custom(value => value >= 0).withMessage('Discount cannot be negative'),
  
  body('price.discount_type')
    .optional()
    .isIn(['percentage', 'fixed']).withMessage('Discount type must be either percentage or fixed')
];

/**
 * Validation rules for FAQ objects
 */
const faq_validation = [
  body('faqs')
    .optional()
    .isArray().withMessage('FAQs must be an array'),
  
  body('faqs.*.question.en')
    .notEmpty().withMessage('English FAQ question is required')
    .isString().withMessage('English FAQ question must be a string'),
  
  body('faqs.*.question.hi')
    .optional()
    .isString().withMessage('Hindi FAQ question must be a string'),
  
  body('faqs.*.answer.en')
    .notEmpty().withMessage('English FAQ answer is required')
    .isString().withMessage('English FAQ answer must be a string'),
  
  body('faqs.*.answer.hi')
    .optional()
    .isString().withMessage('Hindi FAQ answer must be a string')
];

/**
 * Validation rules for why_choose_us objects
 */
const why_choose_us_validation = [
  body('why_choose_us')
    .optional()
    .isArray().withMessage('Why choose us must be an array'),
  
  body('why_choose_us.*.title.en')
    .notEmpty().withMessage('English title is required')
    .isString().withMessage('English title must be a string'),
  
  body('why_choose_us.*.title.hi')
    .optional()
    .isString().withMessage('Hindi title must be a string'),
  
  body('why_choose_us.*.description.en')
    .notEmpty().withMessage('English description is required')
    .isString().withMessage('English description must be a string'),
  
  body('why_choose_us.*.description.hi')
    .optional()
    .isString().withMessage('Hindi description must be a string')
];

/**
 * Validation rules for key_ingredients objects
 */
const key_ingredients_validation = [
  body('key_ingredients')
    .optional()
    .isArray().withMessage('Key ingredients must be an array'),
  
  body('key_ingredients.*.image')
    .notEmpty().withMessage('Ingredient image is required')
    .isString().withMessage('Image must be a string URL'),
  
  body('key_ingredients.*.title.en')
    .notEmpty().withMessage('English ingredient title is required')
    .isString().withMessage('English title must be a string'),
  
  body('key_ingredients.*.title.hi')
    .optional()
    .isString().withMessage('Hindi title must be a string'),
  
  body('key_ingredients.*.description.en')
    .notEmpty().withMessage('English ingredient description is required')
    .isString().withMessage('English description must be a string'),
  
  body('key_ingredients.*.description.hi')
    .optional()
    .isString().withMessage('Hindi description must be a string')
];

/**
 * Validation rules for creating a product
 */
const create_product_validation = [
  body('images')
    .isArray({ min: 1 }).withMessage('At least one product image is required')
    .custom(images => {
      return images.every(url => typeof url === 'string' && url.trim() !== '');
    }).withMessage('All image URLs must be non-empty strings'),
  
  ...translated_string_validation('name'),
  ...translated_string_validation('label'),
  ...translated_string_validation('description'),
  ...translated_array_validation('description_tags'),
  ...translated_string_validation('how_to_use'),
  ...translated_string_validation('how_it_works'),
  
  body('prescription')
    .optional()
    .isBoolean().withMessage('Prescription must be a boolean'),
    
  body('duration_days')
    .optional()
    .isInt({ min: 1 }).withMessage('Duration must be a positive integer'),
  
  ...price_validation,
  ...faq_validation,
  ...why_choose_us_validation,
  ...key_ingredients_validation
];

/**
 * Validation rules for updating a product
 */
const update_product_validation = [
  param('id')
    .isMongoId().withMessage('Invalid product ID format'),
  
  body('images')
    .optional()
    .isArray({ min: 1 }).withMessage('At least one product image is required')
    .custom(images => {
      return images.every(url => typeof url === 'string' && url.trim() !== '');
    }).withMessage('All image URLs must be non-empty strings'),
  
  body('name')
    .optional()
    .isObject().withMessage('Name must be an object with language keys'),
  
  body('name.en')
    .if(body('name').exists())
    .notEmpty().withMessage('English name is required')
    .isString().withMessage('English name must be a string'),
  
  body('name.hi')
    .if(body('name').exists())
    .optional()
    .isString().withMessage('Hindi name must be a string'),
  
  body('label')
    .optional()
    .isObject().withMessage('Label must be an object with language keys'),
  
  body('label.en')
    .if(body('label').exists())
    .optional()
    .isString().withMessage('English label must be a string'),
  
  body('label.hi')
    .if(body('label').exists())
    .optional()
    .isString().withMessage('Hindi label must be a string'),
  
  body('description')
    .optional()
    .isObject().withMessage('Description must be an object with language keys'),
  
  body('description.en')
    .if(body('description').exists())
    .notEmpty().withMessage('English description is required')
    .isString().withMessage('English description must be a string'),
  
  body('description.hi')
    .if(body('description').exists())
    .optional()
    .isString().withMessage('Hindi description must be a string'),
  
  body('description_tags')
    .optional()
    .isObject().withMessage('Description tags must be an object with language keys'),
  
  body('description_tags.en')
    .if(body('description_tags').exists())
    .optional()
    .isArray().withMessage('English description tags must be an array'),
  
  body('description_tags.hi')
    .if(body('description_tags').exists())
    .optional()
    .isArray().withMessage('Hindi description tags must be an array'),
  
  body('how_to_use')
    .optional()
    .isObject().withMessage('How to use must be an object with language keys'),
  
  body('how_to_use.en')
    .if(body('how_to_use').exists())
    .optional()
    .isString().withMessage('English how to use must be a string'),
  
  body('how_to_use.hi')
    .if(body('how_to_use').exists())
    .optional()
    .isString().withMessage('Hindi how to use must be a string'),
  
  body('how_it_works')
    .optional()
    .isObject().withMessage('How it works must be an object with language keys'),
  
  body('how_it_works.en')
    .if(body('how_it_works').exists())
    .optional()
    .isString().withMessage('English how it works must be a string'),
  
  body('how_it_works.hi')
    .if(body('how_it_works').exists())
    .optional()
    .isString().withMessage('Hindi how it works must be a string'),
  
  body('is_active')
    .optional()
    .isBoolean().withMessage('Is active must be a boolean'),
  
  body('prescription')
    .optional()
    .isBoolean().withMessage('Prescription must be a boolean'),
    
  body('duration_days')
    .optional()
    .isInt({ min: 1 }).withMessage('Duration must be a positive integer'),
  
  body('price')
    .optional()
    .isObject().withMessage('Price must be an object'),
  
  body('faqs')
    .optional()
    .isArray().withMessage('FAQs must be an array'),
  
  body('why_choose_us')
    .optional()
    .isArray().withMessage('Why choose us must be an array'),
  
  body('key_ingredients')
    .optional()
    .isArray().withMessage('Key ingredients must be an array'),
  
  // Only validate price fields if price is provided
  body('price.base_price')
    .if(body('price').exists())
    .notEmpty().withMessage('Base price is required')
    .isNumeric().withMessage('Base price must be a number')
    .custom(value => value >= 0).withMessage('Base price cannot be negative'),
  
  body('price.final_price')
    .if(body('price').exists())
    .notEmpty().withMessage('Final price is required')
    .isNumeric().withMessage('Final price must be a number')
    .custom(value => value >= 0).withMessage('Final price cannot be negative'),
  
  body('price.discount')
    .if(body('price').exists())
    .optional()
    .isNumeric().withMessage('Discount must be a number')
    .custom(value => value >= 0).withMessage('Discount cannot be negative'),
  
  body('price.discount_type')
    .if(body('price').exists())
    .optional()
    .isIn(['percentage', 'fixed']).withMessage('Discount type must be either percentage or fixed'),
  
  // Nested field validations for arrays
  body('faqs.*.question')
    .if(body('faqs').exists())
    .isObject().withMessage('FAQ question must be an object with language keys'),
  
  body('faqs.*.question.en')
    .if(body('faqs').exists())
    .notEmpty().withMessage('English FAQ question is required')
    .isString().withMessage('English FAQ question must be a string'),
  
  body('faqs.*.question.hi')
    .if(body('faqs').exists())
    .optional()
    .isString().withMessage('Hindi FAQ question must be a string'),
  
  body('faqs.*.answer')
    .if(body('faqs').exists())
    .isObject().withMessage('FAQ answer must be an object with language keys'),
  
  body('faqs.*.answer.en')
    .if(body('faqs').exists())
    .notEmpty().withMessage('English FAQ answer is required')
    .isString().withMessage('English FAQ answer must be a string'),
  
  body('faqs.*.answer.hi')
    .if(body('faqs').exists())
    .optional()
    .isString().withMessage('Hindi FAQ answer must be a string'),
  
  body('why_choose_us.*.title')
    .if(body('why_choose_us').exists())
    .isObject().withMessage('Title must be an object with language keys'),
  
  body('why_choose_us.*.title.en')
    .if(body('why_choose_us').exists())
    .notEmpty().withMessage('English title is required')
    .isString().withMessage('English title must be a string'),
  
  body('why_choose_us.*.title.hi')
    .if(body('why_choose_us').exists())
    .optional()
    .isString().withMessage('Hindi title must be a string'),
  
  body('why_choose_us.*.description')
    .if(body('why_choose_us').exists())
    .isObject().withMessage('Description must be an object with language keys'),
  
  body('why_choose_us.*.description.en')
    .if(body('why_choose_us').exists())
    .notEmpty().withMessage('English description is required')
    .isString().withMessage('English description must be a string'),
  
  body('why_choose_us.*.description.hi')
    .if(body('why_choose_us').exists())
    .optional()
    .isString().withMessage('Hindi description must be a string'),
  
  body('key_ingredients.*.image')
    .if(body('key_ingredients').exists())
    .notEmpty().withMessage('Ingredient image is required')
    .isString().withMessage('Image must be a string URL'),
  
  body('key_ingredients.*.title')
    .if(body('key_ingredients').exists())
    .isObject().withMessage('Title must be an object with language keys'),
  
  body('key_ingredients.*.title.en')
    .if(body('key_ingredients').exists())
    .notEmpty().withMessage('English ingredient title is required')
    .isString().withMessage('English title must be a string'),
  
  body('key_ingredients.*.title.hi')
    .if(body('key_ingredients').exists())
    .optional()
    .isString().withMessage('Hindi title must be a string'),
  
  body('key_ingredients.*.description')
    .if(body('key_ingredients').exists())
    .isObject().withMessage('Description must be an object with language keys'),
  
  body('key_ingredients.*.description.en')
    .if(body('key_ingredients').exists())
    .notEmpty().withMessage('English ingredient description is required')
    .isString().withMessage('English description must be a string'),
  
  body('key_ingredients.*.description.hi')
    .if(body('key_ingredients').exists())
    .optional()
    .isString().withMessage('Hindi description must be a string')
];

/**
 * Validation rules for pagination parameters
 */
const pagination_validation = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    
  query('show_inactive')
    .optional()
    .isBoolean().withMessage('Show inactive must be a boolean'),
    
  query('lang')
    .optional()
    .isIn(['en', 'hi']).withMessage('Language must be either "en" or "hi"')
];

module.exports = {
  create_product_validation,
  update_product_validation,
  pagination_validation
};
