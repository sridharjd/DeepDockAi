const express = require('express');
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');

module.exports = (io) => {
  const router = express.Router();
  
  const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'newpass123',
    database: process.env.DB_NAME || 'moldock_pro',
    port: process.env.DB_PORT || 3306,
  };

  // Get all proteins for authenticated user
  router.get('/', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const [rows] = await pool.execute(
        'SELECT * FROM proteins WHERE created_by = ? ORDER BY created_at DESC',
        [req.user.id]
      );
      await pool.end();
      res.json(rows);
    } catch (error) {
      console.error('Get proteins error:', error);
      res.status(500).json({ error: 'Failed to fetch proteins' });
    }
  });

  // Create new protein (without file columns)
  router.post('/', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const proteinId = uuidv4();
      
      const {
        name,
        pdb_id = null,
        uniprot_id = null,
        description = null,
        sequence = null,
        prepared_sequence = null,
        preparation_status = 'pending',
        preparation_settings = {},
        resolution = null,
        method = null,
        chains = null,
        residues = null,
        selected_chains = [],
        binding_sites = null,
        grid_settings = null
      } = req.body;

      const [result] = await pool.execute(
        `INSERT INTO proteins (
          id, name, pdb_id, uniprot_id, description, sequence, prepared_sequence,
          preparation_status, preparation_settings, resolution, method, chains, residues,
          selected_chains, binding_sites, grid_settings, selected, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          proteinId, name, pdb_id, uniprot_id, description, sequence, prepared_sequence,
          preparation_status, JSON.stringify(preparation_settings), resolution, method, chains, residues,
          JSON.stringify(selected_chains), JSON.stringify(binding_sites), JSON.stringify(grid_settings), false, req.user.id,
          new Date().toISOString().slice(0, 19).replace('T', ' '),
          new Date().toISOString().slice(0, 19).replace('T', ' ')
        ]
      );

      await pool.end();
      res.status(201).json({ id: proteinId, message: 'Protein created successfully' });
    } catch (error) {
      console.error('Create protein error:', error);
      res.status(500).json({ error: 'Failed to create protein' });
    }
  });

  // Update protein (without file columns)
  router.put('/:id', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const { id } = req.params;
      
      const updateFields = [];
      const updateValues = [];
      
      // Only include defined values to avoid undefined binding
      const allowedFields = [
        'name', 'pdb_id', 'uniprot_id', 'description', 'sequence', 'prepared_sequence',
        'preparation_status', 'preparation_settings', 'resolution', 'method', 'chains', 'residues',
        'selected_chains', 'binding_sites', 'grid_settings', 'selected'
      ];
      
      allowedFields.forEach(field => {
        if (req.body[field] !== undefined) {
          updateFields.push(`${field} = ?`);
          if (['preparation_settings', 'selected_chains', 'binding_sites', 'grid_settings'].includes(field)) {
            updateValues.push(JSON.stringify(req.body[field]));
          } else {
            updateValues.push(req.body[field]);
          }
        }
      });

      if (updateFields.length === 0) {
        await pool.end();
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      updateFields.push('updated_at = NOW()');
      updateValues.push(id, req.user.id);

      const [result] = await pool.execute(
        `UPDATE proteins SET ${updateFields.join(', ')} WHERE id = ? AND created_by = ?`,
        updateValues
      );

      await pool.end();
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Protein not found' });
      }

      res.json({ message: 'Protein updated successfully' });
    } catch (error) {
      console.error('Update protein error:', error);
      res.status(500).json({ error: 'Failed to update protein' });
    }
  });

  // Delete protein
  router.delete('/:id', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const { id } = req.params;

      const [result] = await pool.execute(
        'DELETE FROM proteins WHERE id = ? AND created_by = ?',
        [id, req.user.id]
      );

      await pool.end();
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Protein not found' });
      }

      res.json({ message: 'Protein deleted successfully' });
    } catch (error) {
      console.error('Delete protein error:', error);
      res.status(500).json({ error: 'Failed to delete protein' });
    }
  });

  return router;
};
