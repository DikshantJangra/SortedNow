#!/bin/bash

# Generate a random email for testing
RANDOM_EMAIL="test$(date +%s)@example.com"

echo "Testing signup with: $RANDOM_EMAIL"

curl -X POST http://localhost:3000/api/auth/sign-up/email \
  -H "Content-Type: application/json" \
  -d "{\"email\": \"$RANDOM_EMAIL\", \"password\": \"testpassword123\", \"name\": \"Test User\"}"

echo ""
echo "Check your logs for email sending confirmation"
