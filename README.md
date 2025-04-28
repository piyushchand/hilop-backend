# Hilop Backend

A Node.js Express API backend for the Hilop application.

## Tech Stack

- **Language**: JavaScript
- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: MongoDB with Mongoose
- **Authentication**: JWT

## Project Structure

```
hilop-backend/
├── src/
│   ├── api/          # Controllers, models, and routes
│   ├── app.js        # Express app instance
│   └── server.js     # Server bootstrapper
├── config/           # Configuration files
├── middleware/       # Custom Express middleware
├── utils/            # Utility functions
├── scripts/          # Custom scripts
├── public/           # Static assets
└── tests/            # Unit and integration tests
```

## Getting Started

### Prerequisites

- Node.js (v14 or higher)
- MongoDB (local or Atlas)

### Installation

1. Clone the repository
2. Install dependencies:
   ```
   npm install
   ```
3. Create a `.env` file in the root directory with the following variables:
   ```
   NODE_ENV=development
   PORT=3000
   MONGODB_URI=mongodb://localhost:27017/hilop
   JWT_SECRET=your_jwt_secret_key_here
   JWT_EXPIRE=30d
   ```

### Running the Application

Development mode:
```
npm run dev
```

Production mode:
```
npm start
```

## API Endpoints

All API routes are prefixed with `/api/v1`.

## License

This project is licensed under the MIT License.
