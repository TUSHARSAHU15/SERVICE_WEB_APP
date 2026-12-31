const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(helmet({ crossOriginResourcePolicy: false, contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

const { createRateLimiter } = require('./middleware/rateLimit');

const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many login/OTP attempts. Please try again later.' });

// routes
app.use('/api/auth/login-pin', authLimiter);
app.use('/api/auth/admin/login', authLimiter);
app.use('/api/auth/otp', authLimiter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/shops', require('./routes/shops'));
app.use('/api/mistris', require('./routes/mistris'));
app.use('/api/services', require('./routes/services'));
app.use('/api/slots', require('./routes/slots'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api/kyc', require('./routes/kyc'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/reviews', require('./routes/reviews'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Serve Admin Panel at /admin
const adminDir = path.join(__dirname, '../../admin-web');
if (fs.existsSync(adminDir)) {
  app.use('/admin', express.static(adminDir));
}

// Serve Customer/Provider Web App (exported Expo web build) at /
const customerDist = path.join(__dirname, '../../customer-app/dist');
if (fs.existsSync(customerDist)) {
  app.use(express.static(customerDist));
  app.get(/^(?!\/(api|admin|uploads|socket\.io)(\/|$)).*/, (req, res) => {
    res.sendFile(path.join(customerDist, 'index.html'));
  });
} else if (process.env.VERCEL) {
  app.get('/', (req, res) => res.json({ ok: true, service: 'mr-mistri-api' }));
} else {
  app.get('/', (req, res) => {
    res.status(503).send(
      '<h2>Customer web app is not built yet.</h2><p>Run <code>npm run build</code> in the project root, then refresh.</p><p><a href="/admin">Open Admin Panel</a></p>'
    );
  });
}

// error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Server error' });
});

module.exports = app;