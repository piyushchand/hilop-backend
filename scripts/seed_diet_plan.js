/**
 * Seed script for diet plan data
 * Adds meal times and options with calorie information
 */
require('dotenv').config();
const mongoose = require('mongoose');
const DietPlan = require('../src/api/diet/diet_plan.model');
const config = require('../config/config');

// Define seedDietPlan function
const seedDietPlan = async () => {
  try {
    // Clear existing data
    await DietPlan.deleteMany({});
    console.log('Cleared existing diet plans');

    // Create diet plan with meal times and options
    const dietPlan = {
      daily_calories_target: 1200,
      meal_times: [
        {
          time_id: 'early_morning',
          name: 'Early Morning',
          max_calories: 100,
          options: [
            {
              item_id: 'early_morning_1',
              name: 'Warm water with lemon & honey',
              calories: 30,
              image: ''
            },
            {
              item_id: 'early_morning_2',
              name: 'Green tea (no sugar)',
              calories: 5,
              image: ''
            },
            {
              name: "Soaked almonds (4-6)",
              calories: 42,
              image: ''
            }
          ]
        },
        {
          name: "Breakfast",
          max_calories: 320,
          options: [
            {
              name: "2 boiled eggs + 1 slice multigrain toast + green tea",
              calories: 285,
              image: ''
            },
            {
              name: "Oats porridge with skim milk + chopped fruits",
              calories: 320,
              image: ''
            },
            {
              name: "Vegetable upma or poha + 1 cup low-fat curd",
              calories: 310,
              image: ''
            },
            {
              name: "Smoothie with spinach, banana, and protein powder (or Greek yogurt)",
              calories: 295,
              image: ''
            }
          ]
        },
        {
          name: "Mid-Morning Snack",
          max_calories: 130,
          options: [
            {
              name: "1 fruit (apple/orange/pear/papaya)",
              calories: 85,
              image: ''
            },
            {
              name: "Coconut water with a few soaked walnuts",
              calories: 130,
              image: ''
            },
            {
              name: "Roasted chana or foxnuts (makhana) – handful",
              calories: 120,
              image: ''
            }
          ]
        },
        {
          name: "Lunch",
          max_calories: 420,
          options: [
            {
              name: "1 cup brown rice + dal + mixed veg curry + salad",
              calories: 420,
              image: ''
            },
            {
              name: "2 chapatis + paneer or tofu bhurji + sautéed vegetables",
              calories: 380,
              image: ''
            },
            {
              name: "Quinoa salad with beans, cucumber, bell peppers, and olive oil",
              calories: 350,
              image: ''
            },
            {
              name: "Grilled chicken/fish + boiled veggies + 1 small bowl rice",
              calories: 400,
              image: ''
            }
          ]
        },
        {
          name: "Evening Snack",
          max_calories: 160,
          options: [
            {
              name: "Herbal tea + roasted makhana or 1 multigrain cracker",
              calories: 85,
              image: ''
            },
            {
              name: "Fruit + 10 nuts (almonds/walnuts)",
              calories: 160,
              image: ''
            },
            {
              name: "Low-fat yogurt with flaxseeds",
              calories: 120,
              image: ''
            }
          ]
        },
        {
          name: "Dinner",
          max_calories: 360,
          options: [
            {
              name: "Grilled paneer/tofu + vegetable soup + sautéed greens",
              calories: 360,
              image: ''
            },
            {
              name: "Zucchini noodles or cauliflower rice stir-fry",
              calories: 280,
              image: ''
            },
            {
              name: "1 bowl moong dal + steamed vegetables",
              calories: 320,
              image: ''
            },
            {
              name: "Egg white omelet + green salad",
              calories: 220,
              image: ''
            }
          ]
        },
        {
          name: "Post-Dinner",
          max_calories: 100,
          options: [
            {
              name: "Warm turmeric milk (low-fat)",
              calories: 80,
              image: ''
            },
            {
              name: "Chamomile tea",
              calories: 5,
              image: ''
            },
            {
              name: "1-2 soaked figs or dates (if sugar cravings)",
              calories: 100,
              image: ''
            }
          ]
        },
        {
          time_id: 'bed_time',
          name: 'Bed time',
          max_calories: 55,
          options: [
            {
              item_id: 'bed_time_1',
              name: 'Warm milk with turmeric (golden milk)',
              calories: 55,
              image: ''
            },
            {
              item_id: 'bed_time_2',
              name: 'Chamomile tea',
              calories: 5,
              image: ''
            },
            {
              item_id: 'bed_time_3',
              name: 'Small cup of yogurt',
              calories: 45,
              image: ''
            },
            {
              item_id: 'bed_time_4',
              name: 'Herbal sleep tea',
              calories: 0,
              image: ''
            }
          ]
        }
      ]
    };

    await DietPlan.create(dietPlan);
    console.log('Diet plan data added successfully');
    
    process.exit(0);
  } catch (error) {
    console.error('Error seeding diet plan data:', error);
    process.exit(1);
  }
};

// Connect to MongoDB
mongoose.connect(config.mongo_uri, {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => {
  console.log('MongoDB Connected');
  seedDietPlan();
}).catch(err => {
  console.error('Error connecting to MongoDB:', err);
  process.exit(1);
});
