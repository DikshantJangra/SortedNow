# Electrical and Plumbing Services API

Backend API built with Hono, Better Auth, MongoDB, and Scalar documentation.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Make sure MongoDB is running:
```bash
# If using local MongoDB
mongod

# Or use MongoDB Atlas (cloud)
```

3. Create `.env` file:
```bash
cp .env.example .env
```

4. Update your MongoDB connection in `.env`:
```
DATABASE_URL=mongodb://localhost:27017
DB_NAME=electrical_plumbing_services
```

5. Run development server:
```bash
npm run dev
```

## API Documentation

Visit `http://localhost:3000/docs` to view the interactive API documentation powered by Scalar.

## Endpoints

- `GET /` - Health check
- `GET /docs` - API documentation (Scalar)
- `POST /api/auth/sign-in/email` - Sign in
- `POST /api/auth/sign-up/email` - Sign up
- `POST /api/auth/sign-out` - Sign out
- `GET /api/auth/get-session` - Get session
- `GET /api/services` - Get all services
- `POST /api/services` - Create a service (protected)

## Tech Stack

- **Hono** - Fast web framework
- **Better Auth** - Authentication
- **MongoDB** - NoSQL database
- **Scalar** - API documentation
- **TypeScript** - Type safety

## MongoDB Collections

- `user` - User accounts
- `session` - User sessions
- `account` - OAuth accounts
- `verification` - Email verification
- `services` - Services data
