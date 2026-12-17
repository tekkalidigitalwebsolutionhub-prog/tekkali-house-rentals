require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const connectDB = require('./config/db');
const apiRoutes = require('./routes/api');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Redirect .html URLs to clean URLs (MUST be before express.static)
app.use((req, res, next) => {
  if (req.method === 'GET') {
    if (req.path === '/index.html') {
      return res.redirect(301, '/');
    }
    if (req.path.endsWith('.html')) {
      const cleanPath = req.path.slice(0, -5);
      return res.redirect(301, cleanPath || '/');
    }
  }
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

// Clean URL routes (without .html)
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/post-property', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'post-property.html'));
});

app.get('/trust', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'trust.html'));
});

app.get('/policy', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'policy.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.use('/api', apiRoutes);

app.use((err, req, res, next) => {
  console.error('Server Error:', err.message);
  res.status(500).json({ success: false, message: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Tekkali House Rentals running on http://localhost:${PORT}`);
  });
});
