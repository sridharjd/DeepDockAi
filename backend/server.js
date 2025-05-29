
const http = require('http');
const { Server } = require('socket.io');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const { testConnection } = require('./config/database');
const authRoutes = require('./routes/auth');
const proteinRoutes = require('./routes/proteins');
const ligandRoutes = require('./routes/ligands');
const jobRoutes = require('./routes/jobs');
const organizationRoutes = require('./routes/organizations');

const app = express();
const server = http.createServer(app);

// Define allowed origins globally
const allowedOrigins = [
  process.env.FRONTEND_URL,
  process.env.FRONTEND_PREVIEW_URL,
  process.env.FRONTEND_PROD_URL,
  'http://localhost:8080', // Vite dev server
  'http://localhost:3000', // Alternative frontend port
  'http://127.0.0.1:3000',
].filter(Boolean); // Remove undefined/null values

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.warn(`CORS rejected origin for Socket.IO: ${origin}`);
        callback(new Error('Not allowed by CORS'));
      }
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Make io accessible to routes
app.set('io', io);

// Security middleware
app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
  })
);

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
});
app.use(limiter);

// CORS configuration for Express
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.warn(`CORS rejected origin for Express: ${origin}`);
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Ligand-Name'],
    exposedHeaders: ['Content-Length', 'X-Requested-With'],
    preflightContinue: false,
    optionsSuccessStatus: 204,
  })
);

// Handle preflight requests
app.options('*', cors());

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Initialize RDKit (placeholder - replace with actual RDKit initialization)
const RDKit = require('@rdkit/rdkit');
let rdkit = null;
try {
  rdkit = RDKit.initRDKitModule(); // Initialize RDKit
  console.log('RDKit initialized successfully');
} catch (error) {
  console.error('Failed to initialize RDKit:', error.message);
}

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/proteins', proteinRoutes(io));
app.use('/api/ligands', ligandRoutes(rdkit));
app.use('/api/jobs', jobRoutes);
app.use('/api/organizations', organizationRoutes);

// Socket.IO connection
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);
  socket.on('join', (userId) => {
    if (userId) {
      socket.join(userId);
      console.log(`User ${userId} joined room`);
    }
  });
  socket.on('leave', (userId) => {
    if (userId) {
      socket.leave(userId);
      console.log(`User ${userId} left room`);
    }
  });
  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

// Health check endpoint
app.get('/api/health', async (req, res) => {
  let dbStatus = 'OK';
  try {
    await testConnection();
  } catch (error) {
    console.error('Database health check failed:', error.message);
    dbStatus = 'FAILED';
  }

  res.status(200).json({
    status: 'OK',
    message: 'MolDock Pro Backend Server',
    timestamp: new Date().toISOString(),
    database: dbStatus,
    environment: process.env.NODE_ENV || 'development',
    port: process.env.PORT || 5000,
    corsOrigins: allowedOrigins,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(`Error in ${req.method} ${req.originalUrl}:`, err.stack);
  res.status(err.status || 500).json({
    error: 'Internal Server Error',
    message: err.message,
    timestamp: new Date().toISOString(),
  });
});

// Handle 404
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.originalUrl,
    method: req.method,
  });
});

const startServer = async () => {
  try {
    await testConnection();
    const port = process.env.PORT || 5000;
    server.listen(port, () => {
      console.log(`🚀 Server running on port ${port}`);
      console.log(`📖 API Documentation: http://localhost:${port}/api/health`);
      console.log(`CORS allowed origins: ${allowedOrigins.join(', ')}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();

module.exports = { server };
