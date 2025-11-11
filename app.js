// app.js

const express = require('express');
const session = require('express-session');
// MODIFIED: Replace sqlite3 with pg
const { Pool } = require('pg');
const path = require('path');
const app = express();
const port = process.env.PORT || 3000; // IMPORTANT: Use process.env.PORT

// --- Configuration ---
// Use environment variables for secrets
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'barber123';
const SESSION_SECRET = process.env.SESSION_SECRET || 'a-very-secret-key-that-is-long-and-random';

// Set up EJS for templates
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'templates'));

// Parse form data
app.use(express.urlencoded({ extended: true }));

// Set up session management
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false } // Set to true if using HTTPS
}));

// --- Database Setup ---
// MODIFIED: Connect to Supabase PostgreSQL using the Pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

// Helper function to run queries
const query = async (text, params) => {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    console.log('Executed query', { text, duration, rows: res.rowCount });
    return res;
  } catch (error) {
    console.error('Database query error', error);
    throw error;
  }
};

// The rest of your app.js code will need to be updated to use async/await with the new `query` function.
// See the full updated app.js at the end of this guide.