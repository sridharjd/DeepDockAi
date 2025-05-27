
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/database');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Sign Up
router.post('/signup', async (req, res) => {
  const { email, password, fullName } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    // Check if user already exists
    const [existingUsers] = await connection.execute(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );
    
    if (existingUsers.length > 0) {
      return res.status(400).json({ error: 'User already exists' });
    }
    
    const userId = uuidv4();
    const passwordHash = await bcrypt.hash(password, 12);
    
    // Create user
    await connection.execute(
      'INSERT INTO users (id, email, password_hash, full_name) VALUES (?, ?, ?, ?)',
      [userId, email, passwordHash, fullName]
    );
    
    // Create profile
    await connection.execute(
      'INSERT INTO profiles (id, email, full_name) VALUES (?, ?, ?)',
      [userId, email, fullName]
    );
    
    // Create session
    const token = jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
    
    await connection.execute(
      'INSERT INTO user_sessions (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)',
      [uuidv4(), userId, token, expiresAt]
    );
    
    await connection.commit();
    
    const [users] = await connection.execute(
      'SELECT id, email, full_name, avatar_url, email_verified, created_at, updated_at FROM users WHERE id = ?',
      [userId]
    );
    
    const user = users[0];
    const session = {
      id: uuidv4(),
      user_id: userId,
      token,
      expires_at: expiresAt.toISOString(),
      created_at: new Date().toISOString()
    };
    
    res.status(201).json({ user, session });
  } catch (error) {
    await connection.rollback();
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    connection.release();
  }
});

// Sign In
router.post('/signin', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const connection = await pool.getConnection();
  
  try {
    const [users] = await connection.execute(
      'SELECT id, email, password_hash, full_name, avatar_url, email_verified, created_at, updated_at FROM users WHERE email = ?',
      [email]
    );
    
    const user = users[0];
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    // Clean up expired sessions
    await connection.execute(
      'DELETE FROM user_sessions WHERE expires_at < NOW()'
    );
    
    // Create new session
    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
    const sessionId = uuidv4();
    
    await connection.execute(
      'INSERT INTO user_sessions (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)',
      [sessionId, user.id, token, expiresAt]
    );
    
    const session = {
      id: sessionId,
      user_id: user.id,
      token,
      expires_at: expiresAt.toISOString(),
      created_at: new Date().toISOString()
    };
    
    // Remove password hash from response
    delete user.password_hash;
    
    res.json({ user, session });
  } catch (error) {
    console.error('Signin error:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    connection.release();
  }
});

// Sign Out
router.post('/signout', authenticateToken, async (req, res) => {
  try {
    await pool.execute(
      'DELETE FROM user_sessions WHERE token = ?',
      [req.token]
    );
    
    res.json({ message: 'Signed out successfully' });
  } catch (error) {
    console.error('Signout error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Validate Session
router.get('/validate', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
