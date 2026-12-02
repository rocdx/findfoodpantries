require('dotenv').config();
const bodyParser = require('body-parser');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');
const cors = require('cors');
const connectDB = require('./db');
const userController = require("./routes/api/userController");

const app = express();

// Sites allowed to call this API from the browser.
// Override with a comma-separated ALLOWED_ORIGINS env var if needed.
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  'http://localhost:3000,https://findfoodpantries.com,https://www.findfoodpantries.com'
).split(',').map((origin) => origin.trim());

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin, like server-to-server calls or curl
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true, // Needed for cookies to work
}));

app.use(bodyParser.urlencoded({ extended: false, limit: '10mb' }));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(morgan("dev"));
app.use(helmet());

app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

// TEMPORARY: shows which config variable NAMES the server sees (never values).
// Remove once the Maps key issue is solved.
app.get('/debug/env-names', (req, res) => {
  const names = Object.keys(process.env)
    .filter((name) => /GOOGLE|MAPS|GMAIL|BLOB|DATABASE/i.test(name))
    .map((name) => ({ name: JSON.stringify(name), hasValue: Boolean(process.env[name]) }));
  res.status(200).json({ vercelEnv: process.env.VERCEL_ENV || null, names });
});

// Make sure the database is connected before handling API requests.
// On Vercel the connection is reused between requests while the function is warm.
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("Database connection failed:", error.message);
    res.status(503).json({ message: "Database unavailable. Please try again later." });
  }
});

app.use("/api/v1/user", userController);

// Running locally with `node server.js`: start a normal server.
// On Vercel, api/index.js imports the app instead and this block is skipped.
if (require.main === module) {
  const PORT = process.env.PORT || 4000;
  app.listen(PORT, () => console.log(`API is listening on port ${PORT}`));
}

module.exports = app;
