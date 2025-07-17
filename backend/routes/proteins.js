const express = require('express');
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');
const https = require('https');

module.exports = (io) => {
  const router = express.Router();
  
  const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'newpass123',
    database: process.env.DB_NAME || 'moldock_pro',
    port: process.env.DB_PORT || 3306,
  };

  // Helper function to safely parse JSON
  const safeJsonParse = (value, defaultValue = null) => {
    if (!value || value === 'null') return defaultValue;
    if (typeof value === 'object') return value;
    try {
      return JSON.parse(value);
    } catch (error) {
      console.warn('Failed to parse JSON:', value, error.message);
      return defaultValue;
    }
  };

  // Helper to check PDB ID via RCSB GraphQL
  async function checkPdbDownloadable(pdb_id) {
    return new Promise((resolve) => {
      const query = `query structure($id: String!) { entry(entry_id: $id) { pdbx_database_status { pdb_format_compatible } rcsb_accession_info { initial_release_date } } }`;
      const variables = { id: pdb_id.toUpperCase() };
      const data = JSON.stringify({ query, variables });
      const req = https.request({
        hostname: 'data.rcsb.org',
        path: '/graphql',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      }, (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          try {
            const resp = JSON.parse(body);
            const entry = resp.data?.entry;
            if (!entry || !entry.pdbx_database_status?.pdb_format_compatible) {
              resolve({ valid: false, message: 'PDB ID is not downloadable or not yet released. Please check the PDB ID.' });
            } else {
              resolve({ valid: true });
            }
          } catch {
            resolve({ valid: false, message: 'Could not validate PDB ID. Please check your connection or try again.' });
          }
        });
      });
      req.on('error', () => resolve({ valid: false, message: 'Could not validate PDB ID. Please check your connection or try again.' }));
      req.write(data);
      req.end();
    });
  }

  // Get all proteins for authenticated user
  router.get('/', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const [rows] = await pool.execute(
        'SELECT * FROM proteins WHERE created_by = ? ORDER BY created_at DESC',
        [req.user.id]
      );
      
      // Convert snake_case to camelCase for frontend compatibility
      const proteins = rows.map(row => ({
        ...row,
        preparationSettings: safeJsonParse(row.preparation_settings, {}),
        preparation_status_details: safeJsonParse(row.preparation_status_details, {}),
        selected_chains: safeJsonParse(row.selected_chains, []),
        pockets: safeJsonParse(row.pockets, []),
        pocket_ids: safeJsonParse(row.pocket_ids, [])
      }));
      
      await pool.end();
      res.json(proteins);
    } catch (error) {
      console.error('Get proteins error:', error);
      res.status(500).json({ error: 'Failed to fetch proteins' });
    }
  });

  // Create new protein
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
        preparationSettings = {}, // Frontend sends camelCase
        pockets = [],
        selected = false
      } = req.body;

      // If pdb_id is provided, validate it before inserting
      if (pdb_id) {
        const check = await checkPdbDownloadable(pdb_id);
        if (!check.valid) {
          await pool.end();
          return res.status(400).json({ error: check.message });
        }
      }

      const [result] = await pool.execute(
        `INSERT INTO proteins (
          id, name, pdb_id, uniprot_id, description, sequence, prepared_sequence,
          preparation_status, preparation_settings, pockets, selected, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          proteinId, name, pdb_id, uniprot_id, description, sequence, prepared_sequence,
          preparation_status, JSON.stringify(preparationSettings), JSON.stringify(pockets), selected, req.user.id
        ]
      );

      await pool.end();
      res.status(201).json({ id: proteinId, message: 'Protein created successfully' });
    } catch (error) {
      console.error('Create protein error:', error);
      res.status(500).json({ error: 'Failed to create protein' });
    }
  });

  // Update protein
  router.put('/:id', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const { id } = req.params;
      
      const updateFields = [];
      const updateValues = [];
      
      const allowedFields = [
        'name', 'pdb_id', 'uniprot_id', 'description', 'sequence', 'prepared_sequence',
        'preparation_status', 'preparation_settings', 'pockets', 'selected', 'pocket_ids'
      ];
      
      allowedFields.forEach(field => {
        if (req.body[field] !== undefined) {
          updateFields.push(`${field} = ?`);
          if (['preparation_settings', 'pockets', 'pocket_ids'].includes(field)) {
            updateValues.push(JSON.stringify(req.body[field]));
          } else {
            updateValues.push(req.body[field]);
          }
        }
      });

      // Handle preparationSettings (camelCase from frontend)
      if (req.body.preparationSettings !== undefined) {
        updateFields.push('preparation_settings = ?');
        updateValues.push(JSON.stringify(req.body.preparationSettings));
      }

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