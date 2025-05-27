
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/database');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Get user organizations
router.get('/', authenticateToken, async (req, res) => {
  try {
    const [organizations] = await pool.execute(`
      SELECT o.*, om.role, om.joined_at
      FROM organizations o
      JOIN organization_members om ON o.id = om.organization_id
      WHERE om.user_id = ?
      ORDER BY om.joined_at DESC
    `, [req.user.id]);
    
    res.json(organizations);
  } catch (error) {
    console.error('Get organizations error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create organization
router.post('/', authenticateToken, async (req, res) => {
  const { name, description, settings = {} } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Organization name is required' });
  }

  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();
    
    const orgId = uuidv4();
    
    // Create organization
    await connection.execute(`
      INSERT INTO organizations (id, name, description, settings, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, NOW(), NOW())
    `, [orgId, name, description, JSON.stringify(settings), req.user.id]);
    
    // Add creator as owner
    await connection.execute(`
      INSERT INTO organization_members (id, organization_id, user_id, role, joined_at)
      VALUES (?, ?, ?, 'owner', NOW())
    `, [uuidv4(), orgId, req.user.id]);
    
    await connection.commit();
    
    const [organizations] = await connection.execute(
      'SELECT * FROM organizations WHERE id = ?',
      [orgId]
    );
    
    res.status(201).json(organizations[0]);
  } catch (error) {
    await connection.rollback();
    console.error('Create organization error:', error);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    connection.release();
  }
});

module.exports = router;
