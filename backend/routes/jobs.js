
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { pool } = require('../config/database');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Get all jobs for user
router.get('/', authenticateToken, async (req, res) => {
  try {
    const [jobs] = await pool.execute(
      'SELECT * FROM jobs WHERE created_by = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    
    res.json(jobs);
  } catch (error) {
    console.error('Get jobs error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create job
router.post('/', authenticateToken, async (req, res) => {
  const {
    name,
    description,
    job_type,
    protein_id,
    ligand_id,
    docking_settings = {}
  } = req.body;

  if (!name || !job_type) {
    return res.status(400).json({ error: 'Job name and type are required' });
  }

  try {
    const jobId = uuidv4();
    
    await pool.execute(`
      INSERT INTO jobs (
        id, name, description, job_type, status, progress, protein_id, ligand_id,
        docking_settings, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'queued', 0, ?, ?, ?, ?, NOW(), NOW())
    `, [
      jobId, name, description, job_type, protein_id, ligand_id,
      JSON.stringify(docking_settings), req.user.id
    ]);
    
    const [jobs] = await pool.execute(
      'SELECT * FROM jobs WHERE id = ?',
      [jobId]
    );
    
    res.status(201).json(jobs[0]);
  } catch (error) {
    console.error('Create job error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update job progress
router.patch('/:id/progress', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { progress, status } = req.body;

  try {
    const updateFields = ['updated_at = NOW()'];
    const updateValues = [];

    if (progress !== undefined) {
      updateFields.push('progress = ?');
      updateValues.push(progress);
    }

    if (status) {
      updateFields.push('status = ?');
      updateValues.push(status);
    }

    updateValues.push(id, req.user.id);

    await pool.execute(
      `UPDATE jobs SET ${updateFields.join(', ')} WHERE id = ? AND created_by = ?`,
      updateValues
    );

    const [jobs] = await pool.execute(
      'SELECT * FROM jobs WHERE id = ?',
      [id]
    );

    res.json(jobs[0]);
  } catch (error) {
    console.error('Update job progress error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
