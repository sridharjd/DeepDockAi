const express = require('express');
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');
const https = require('https');
const { pool } = require('../config/database'); // Use the same pool instance

module.exports = (io) => {
  const router = express.Router();
  
  // Helper function to safely parse JSON
  const safeJsonParse = (value, defaultValue = null) => {
    console.log('[DEBUG] safeJsonParse input:', { value, type: typeof value, defaultValue });
    if (!value || value === 'null') return defaultValue;
    if (typeof value === 'object') {
      console.log('[DEBUG] safeJsonParse: value is already object, returning as-is');
      return value;
    }
    try {
      const parsed = JSON.parse(value);
      console.log('[DEBUG] safeJsonParse: successfully parsed JSON');
      return parsed;
    } catch (error) {
      console.warn('Failed to parse JSON:', value, error.message);
      return defaultValue;
    }
  };
  
  // Special function for parsing pockets TEXT
  const parsePockets = (pocketsText, defaultValue = []) => {
    console.log('[DEBUG] parsePockets input:', {
      pocketsText,
      pocketsTextType: typeof pocketsText,
      defaultValue
    });
    
    if (!pocketsText || pocketsText === 'null' || pocketsText === '') {
      console.log('[DEBUG] parsePockets: empty text, returning default');
      return defaultValue;
    }
    
    try {
      const parsed = JSON.parse(pocketsText);
      console.log('[DEBUG] parsePockets: successfully parsed JSON from TEXT');
      return parsed;
    } catch (error) {
      console.warn('Failed to parse pockets TEXT as JSON:', pocketsText, error.message);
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
      // Use the same pool instance as the processing route
      const [rows] = await pool.execute(
        `SELECT *, 
              pockets as pockets_text,
              LENGTH(pockets) as pockets_length
       FROM proteins WHERE created_by = ? ORDER BY created_at DESC`,
      [req.user.id]
    );
    
    console.log('[DEBUG] Raw proteins from DB for user', req.user.id, ':', rows.map(r => ({
      id: r.id,
      name: r.name,
      preparation_status: r.preparation_status,
      pockets_text: r.pockets_text,
      pockets_length: r.pockets_length,
      p2rank_pocket_count: r.p2rank_pocket_count
    })));
    
    // Add a small delay to ensure any recent transactions are committed
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Query again after delay to see if data is now available
    const [delayedRows] = await pool.execute(
      `SELECT *, 
              pockets as pockets_text,
              LENGTH(pockets) as pockets_length
       FROM proteins WHERE created_by = ? ORDER BY created_at DESC`,
      [req.user.id]
    );
    
    console.log('[DEBUG] Delayed query results for user', req.user.id, ':', delayedRows.map(r => ({
      id: r.id,
      name: r.name,
      preparation_status: r.preparation_status,
      pockets_text: r.pockets_text,
      pockets_length: r.pockets_length,
      p2rank_pocket_count: r.p2rank_pocket_count
    })));
    
    // Use the delayed results
    const finalRows = delayedRows;
      
      // Direct verification of pockets column for completed proteins
      for (const row of finalRows) {
        if (row.preparation_status === 'completed') {
          const [verifyResult] = await pool.execute(
            `SELECT pockets as pockets_text, 
                    LENGTH(pockets) as pockets_length,
                    p2rank_pocket_count 
             FROM proteins WHERE id = ?`,
            [row.id]
          );
          console.log(`[DEBUG] Direct verification for protein ${row.id}:`, {
            pockets_text: verifyResult[0]?.pockets_text,
            pockets_length: verifyResult[0]?.pockets_length,
            p2rank_pocket_count: verifyResult[0]?.p2rank_pocket_count
          });
        }
      }
      
      // Convert snake_case to camelCase for frontend compatibility
      const proteins = finalRows.map(row => ({
        ...row,
        preparationSettings: safeJsonParse(row.preparation_settings, {}),
        maps: safeJsonParse(row.maps, {}),
        chains: safeJsonParse(row.chains, []),
        residues: safeJsonParse(row.residues, []),
        selectedChains: safeJsonParse(row.selected_chains, []),
        preparationStatusDetails: safeJsonParse(row.preparation_status_details, {}),
        preparedSequence: row.prepared_sequence,
        preparedGpfPath: row.prepared_gpf_path,
        preparedGlgPath: row.prepared_glg_path,
        preparedMapPathsJson: safeJsonParse(row.prepared_map_paths_json, {}),
        gridStatus: row.grid_status,
        gridStatusDetails: safeJsonParse(row.grid_status_details, {}),
        p2rankOutputPath: row.p2rank_output_path,
        p2rankStatus: row.p2rank_status,
        p2rankErrorMessage: row.p2rank_error_message,
        p2rankCompletedAt: row.p2rank_completed_at,
        p2rankSettings: safeJsonParse(row.p2rank_settings, {}),
        pockets: parsePockets(row.pockets, []),
        p2rankPocketCount: row.p2rank_pocket_count,
        p2rankMeanScore: row.p2rank_mean_score,
        pocketIds: safeJsonParse(row.pocket_ids, []),
        createdBy: row.created_by,
        organizationId: row.organization_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
      
      console.log('[DEBUG] Processed proteins for frontend:', proteins.map(p => ({
        id: p.id,
        name: p.name,
        preparation_status: p.preparation_status,
        pockets_length: p.pockets.length,
        p2rank_pocket_count: p.p2rank_pocket_count
      })));
      
      res.json(proteins);
    } catch (error) {
      console.error('Error fetching proteins:', error);
      res.status(500).json({ error: 'Failed to fetch proteins' });
    }
  });

  // Create new protein
  router.post('/', authenticateToken, async (req, res) => {
    try {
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

      res.status(201).json({ id: proteinId, message: 'Protein created successfully' });
    } catch (error) {
      console.error('Create protein error:', error);
      res.status(500).json({ error: 'Failed to create protein' });
    }
  });

  // Update protein
  router.put('/:id', authenticateToken, async (req, res) => {
    try {
      const { id } = req.params;
      
      const updateFields = [];
      const updateValues = [];
      
      const allowedFields = [
        'name', 'pdb_id', 'uniprot_id', 'description', 'sequence', 'prepared_sequence',
        'preparation_status', 'preparation_settings', 'pockets', 'selected', 'pocket_ids'
      ];
      
      allowedFields.forEach(field => {
        if (field === 'pockets') {
          // Only allow pockets update if explicitly requested and not empty
          if (Array.isArray(req.body.pockets) && req.body.pockets.length > 0) {
            updateFields.push('pockets = ?');
            updateValues.push(JSON.stringify(req.body.pockets));
          }
        } else if (req.body[field] !== undefined) {
          updateFields.push(`${field} = ?`);
          if (['preparation_settings', 'pocket_ids'].includes(field)) {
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
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      updateFields.push('updated_at = NOW()');
      updateValues.push(id, req.user.id);

      const [result] = await pool.execute(
        `UPDATE proteins SET ${updateFields.join(', ')} WHERE id = ? AND created_by = ?`,
        updateValues
      );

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
      const { id } = req.params;

      const [result] = await pool.execute(
        'DELETE FROM proteins WHERE id = ? AND created_by = ?',
        [id, req.user.id]
      );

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