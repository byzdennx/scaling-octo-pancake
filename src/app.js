'use strict';
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const env = require('./config/env');
const security = require('./middleware/security');
const { general } = require('./middleware/rateLimiter');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const registryRoutes = require('./routes/registryRoutes');
const telemetryRoutes = require('./routes/telemetryRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');

const app = express();
if (env.trustProxy) app.set('trust proxy', env.trustProxy);

app.use(security());
app.use(express.json({ limit: '128kb' }));
app.use(express.urlencoded({ extended: false, limit: '128kb' }));
app.use(cookieParser(env.cookieSecret));
app.use(cors({
  origin: env.corsOrigins.length ? env.corsOrigins : false,
  credentials: true,
}));
app.use(general);

// Static dashboard (Light Natural)
app.use('/', express.static(path.join(__dirname, '..', 'public'), {
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));

app.use('/api/auth', authRoutes);
app.use('/api/registry', registryRoutes);
app.use('/api/telemetry', telemetryRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.use(notFound);
app.use(errorHandler);
module.exports = app;