const express = require('express');
const session = require('express-session'); // NEW: Require express-session
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const app = express();
const port = process.env.PORT || 3000;

// --- Configuration ---
// In a real application, use an environment variable for the password
const ADMIN_PASSWORD = 'barber123';

// Set up EJS for templates
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'templates'));

// Parse form data
app.use(express.urlencoded({ extended: true }));

// NEW: Set up session management
app.use(session({
  secret: 'a-very-secret-key-that-is-long-and-random', // IMPORTANT: Change this to a random, long string
  resave: false,
  saveUninitialized: true,
  cookie: { secure: false } // Set to true if you're using HTTPS
}));

// --- Database Setup ---
const db = new sqlite3.Database('bookings.db');
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slot_time TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    booked_date TEXT NOT NULL
  )`);
});

// --- Helper Functions ---

// Clear old bookings (anything not today)
function clearOldBookings() {
  const today = new Date().toLocaleDateString('en-CA'); // 'YYYY-MM-DD' format
  db.run(`DELETE FROM bookings WHERE booked_date != ?`, [today], (err) => {
    if (err) {
      console.error("Error clearing old bookings:", err.message);
    }
  });
}

// Generate time slots: every 60 min from 3PM to 8PM (inclusive)
function getTimeSlots() {
  const slots = [];
  const now = new Date();
  let start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 15, 0); // 3:00 PM
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 20, 0);   // 8:00 PM
  while (start <= end) {
    slots.push(start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    start.setMinutes(start.getMinutes() + 60);
  }
  return slots;
}

// Get all bookings for today
function getTodaysBookings(callback) {
  const today = new Date().toLocaleDateString('en-CA');
  db.all(`SELECT * FROM bookings WHERE booked_date = ? ORDER BY slot_time`, [today], (err, rows) => {
    if (err) {
      console.error("Error getting today's bookings:", err.message);
      return callback([]);
    }
    callback(rows);
  });
}

// --- Middleware ---

// MODIFIED: Middleware to protect admin routes. Now checks for a session variable.
function adminAuth(req, res, next) {
  if (req.session.isAdmin) {
    return next(); // User is logged in as admin, proceed.
  }
  // User is not logged in, redirect to the login page.
  res.redirect('/admin-login');
}


// --- Routes ---

// Home page: Show available slots and booking form
app.get('/', (req, res) => {
  clearOldBookings();
  const allSlots = getTimeSlots();
  getTodaysBookings(bookedSlots => {
    const bookedTimes = bookedSlots.map(b => b.slot_time);
    const availableSlots = allSlots.filter(slot => !bookedTimes.includes(slot));
    res.render('index', { availableSlots, message: req.query.message });
  });
});

// Book a slot (This logic already prevents double-booking)
app.post('/book', (req, res) => {
  const { slot_time, customer_name, customer_phone } = req.body;
  const today = new Date().toLocaleDateString('en-CA');

  if (!slot_time || !customer_name.trim() || !customer_phone.trim()) {
    return res.redirect('/?message=Error: All fields are required.');
  }

  // Check if slot is already taken to prevent double-booking
  db.get(`SELECT id FROM bookings WHERE slot_time = ? AND booked_date = ?`, [slot_time, today], (err, row) => {
    if (err) {
      console.error("Database error during booking check:", err.message);
      return res.redirect('/?message=Error: A database error occurred.');
    }

    if (row) {
      // The slot is already booked
      return res.redirect('/?message=Error: This slot was just booked. Please choose another.');
    } else {
      // Slot is available, proceed with booking
      db.run(`INSERT INTO bookings (slot_time, customer_name, customer_phone, booked_date) VALUES (?, ?, ?, ?)`,
        [slot_time, customer_name, customer_phone, today],
        function(err) {
          if (err) {
            console.error("Error inserting booking:", err.message);
            return res.redirect('/?message=Error: Could not complete booking.');
          }
          res.redirect('/?message=Success! Your slot is booked.');
        }
      );
    }
  });
});

// NEW: Route to display the admin login form
app.get('/admin-login', (req, res) => {
  res.render('admin-login', { error: req.query.error });
});

// NEW: Route to handle admin login form submission
app.post('/admin-login', (req, res) => {
  const { password } = req.body;
  if (password === ADMIN_PASSWORD) {
    // Password is correct, set session variable
    req.session.isAdmin = true;
    res.redirect('/admin');
  } else {
    // Password is incorrect, redirect back with an error message
    res.redirect('/admin-login?error=Invalid password');
  }
});

// NEW: Route to handle admin logout
app.get('/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      return res.redirect('/admin');
    }
    res.clearCookie('connect.sid');
    res.redirect('/?message=You have been logged out.');
  });
});

// Admin page: View all bookings and cancel
app.get('/admin', adminAuth, (req, res) => {
  getTodaysBookings(bookings => {
    res.render('admin', { bookings });
  });
});

// Cancel a booking
app.get('/cancel/:id', adminAuth, (req, res) => {
  db.run(`DELETE FROM bookings WHERE id = ?`, [req.params.id], function(err) {
    if (err) {
      console.error("Error deleting booking:", err.message);
    }
    // MODIFIED: Redirect no longer needs password in URL
    res.redirect('/admin');
  });
});

// Clear all (manual next day reset)
app.get('/clear', adminAuth, (req, res) => {
  const today = new Date().toLocaleDateString('en-CA');
  db.run(`DELETE FROM bookings WHERE booked_date = ?`, [today], (err) => {
    if (err) {
        console.error("Error clearing today's bookings:", err.message);
    }
    // MODIFIED: Redirect no longer needs password in URL
    res.redirect('/admin');
  });
});


app.listen(port, () => console.log(`App running on http://localhost:${port}`));