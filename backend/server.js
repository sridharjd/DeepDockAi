const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
require('dotenv').config();
console.log('[server.js] process.env.OPENBABEL_PATH:', process.env.OPENBABEL_PATH);
process.env.PYTHON_PATH = 'C:\\Users\\mukes\\miniconda3\\envs\\openbabel_env\\python.exe';

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// --- MySQL connection pool setup ---
const mysql = require('mysql2/promise');
(async () => {
  const db = await mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'moldock_pro',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
  });
  app.set('db', db);

  // Middleware
  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  // Socket.IO setup
  io.on('connection', (socket) => {
    console.log('New client connected');

    socket.on('disconnect', () => {
      console.log('Client disconnected');
    });
  });

  // Routes - Register specific routes first
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/proteins-fasta', require('./routes/proteins-fasta'));
  app.use('/api/protein-processing', require('./routes/proteins-process'));
  app.use('/api/visualization', require('./routes/visualization'));

  // Routes with Socket.IO - Register after specific routes
  app.use('/api/proteins', require('./routes/proteins')(io));
  app.use('/api/ligands', require('./routes/ligands')(io, process.env.OPENBABEL_PATH));
  app.use('/api/docking', require('./routes/docking')(io));

  // Error handling middleware
  app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something broke!' });
  });

  // 404 handler - Add this after all routes
  app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
  });

  // Start server
  const port = process.env.PORT || 5000;
  server.listen(port, () => {
    console.log(`Server is running on port ${port}`);
  });
})();
