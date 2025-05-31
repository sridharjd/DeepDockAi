const express = require('express');
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');
const path = require('path');
const { spawn } = require('child_process');

module.exports = (rdkit) => {
  const router = express.Router();
  
  const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'newpass123',
    database: process.env.DB_NAME || 'moldock_pro',
    port: process.env.DB_PORT || 3306,
  };

  // Get all ligands for authenticated user
  router.get('/', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const [rows] = await pool.execute(
        'SELECT * FROM ligands WHERE created_by = ? ORDER BY created_at DESC',
        [req.user.id]
      );
      await pool.end();
      res.json(rows);
    } catch (error) {
      console.error('Get ligands error:', error);
      res.status(500).json({ error: 'Failed to fetch ligands' });
    }
  });

  // Create new ligand (without file columns)
  router.post('/', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const ligandId = uuidv4();
      
      const {
        name,
        pubchem_id = null,
        smiles_string = null,
        prepared_smiles = null,
        molecular_formula = null,
        molecular_weight = null,
        logp = null,
        hbd = null,
        hba = null,
        rotatable_bonds = null,
        tpsa = null,
        lipinski_compliant = false,
        description = null,
        preparation_status = 'pending',
        preparation_settings = {}
      } = req.body;

      const [result] = await pool.execute(
        `INSERT INTO ligands (
          id, name, pubchem_id, smiles_string, prepared_smiles, molecular_formula,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
          description, preparation_status, preparation_settings, selected, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          ligandId, name, pubchem_id, smiles_string, prepared_smiles, molecular_formula,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
          description, preparation_status, JSON.stringify(preparation_settings), false, req.user.id
        ]
      );

      await pool.end();
      res.status(201).json({ id: ligandId, message: 'Ligand created successfully' });
    } catch (error) {
      console.error('Create ligand error:', error);
      res.status(500).json({ error: 'Failed to create ligand' });
    }
  });

  // Update ligand (without file columns)
  router.put('/:id', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const { id } = req.params;
      
      const updateFields = [];
      const updateValues = [];
      
      // Only include defined values to avoid undefined binding
      const allowedFields = [
        'name', 'pubchem_id', 'smiles_string', 'prepared_smiles', 'molecular_formula',
        'molecular_weight', 'logp', 'hbd', 'hba', 'rotatable_bonds', 'tpsa', 
        'lipinski_compliant', 'description', 'preparation_status', 'preparation_settings', 'selected'
      ];
      
      allowedFields.forEach(field => {
        if (req.body[field] !== undefined) {
          updateFields.push(`${field} = ?`);
          if (field === 'preparation_settings') {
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
        `UPDATE ligands SET ${updateFields.join(', ')} WHERE id = ? AND created_by = ?`,
        updateValues
      );

      await pool.end();
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Ligand not found' });
      }

      res.json({ message: 'Ligand updated successfully' });
    } catch (error) {
      console.error('Update ligand error:', error);
      res.status(500).json({ error: 'Failed to update ligand' });
    }
  });

  // Delete ligand
  router.delete('/:id', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const { id } = req.params;

      const [result] = await pool.execute(
        'DELETE FROM ligands WHERE id = ? AND created_by = ?',
        [id, req.user.id]
      );

      await pool.end();
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Ligand not found' });
      }

      res.json({ message: 'Ligand deleted successfully' });
    } catch (error) {
      console.error('Delete ligand error:', error);
      res.status(500).json({ error: 'Failed to delete ligand' });
    }
  });

  // Fetch ligand from PubChem
  router.post('/fetch-pubchem', authenticateToken, async (req, res) => {
    try {
      const { cid, name } = req.body;
      
      if (!cid) {
        return res.status(400).json({ error: 'PubChem CID is required' });
      }

      // Fetch SMILES only
      const smilesResponse = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/CanonicalSMILES/JSON`);
      const smilesData = await smilesResponse.json();
      const smiles = smilesData.PropertyTable.Properties[0].CanonicalSMILES;

      // Save to database with pending status
      const pool = mysql.createPool(dbConfig);
      const ligandId = uuidv4();
      
      await pool.execute(
        `INSERT INTO ligands (
          id, name, pubchem_id, smiles_string, preparation_status, 
          preparation_settings, selected, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          ligandId, 
          name || `PubChem_${cid}`, 
          cid.toString(), 
          smiles, 
          'pending',
          JSON.stringify({}), 
          false, 
          req.user.id
        ]
      );

      await pool.end();
      res.status(201).json({ 
        id: ligandId, 
        name: name || `PubChem_${cid}`,
        pubchem_id: cid.toString(),
        smiles_string: smiles,
        preparation_status: 'pending'
      });
    } catch (error) {
      console.error('PubChem fetch error:', error);
      res.status(500).json({ error: 'Failed to fetch ligand from PubChem' });
    }
  });

  // Debug route to check database state
  router.get('/debug/state', authenticateToken, async (req, res) => {
    let pool;
    try {
      pool = mysql.createPool(dbConfig);
      
      // Get all ligands
      const [allLigands] = await pool.execute('SELECT * FROM ligands');
      
      // Get user's ligands
      const [userLigands] = await pool.execute(
        'SELECT * FROM ligands WHERE created_by = ?',
        [req.user.id]
      );
      
      // Get database info
      const [dbInfo] = await pool.execute('SELECT DATABASE() as db_name');
      
      await pool.end();
      
      res.json({
        database: dbInfo[0].db_name,
        total_ligands: allLigands.length,
        user_ligands: userLigands.length,
        user_id: req.user.id,
        all_ligands: allLigands,
        user_ligands_details: userLigands
      });
    } catch (error) {
      console.error('Debug state error:', error);
      if (pool) {
        await pool.end();
      }
      res.status(500).json({ 
        error: 'Failed to get debug state',
        details: error.message
      });
    }
  });

  // Process ligands
  router.post('/process', authenticateToken, async (req, res) => {
    let pool;
    try {
      console.log('Processing ligands request received:', req.body);
      console.log('User ID:', req.user.id);
      console.log('User email:', req.user.email);
      const { ligand_ids, preparation_settings } = req.body;
      
      if (!ligand_ids || !Array.isArray(ligand_ids) || ligand_ids.length === 0) {
        console.log('Invalid ligand_ids:', ligand_ids);
        return res.status(400).json({ error: 'No ligands selected for processing' });
      }

      // Create database connection with error handling
      try {
        console.log('Creating database connection with config:', {
          host: dbConfig.host,
          database: dbConfig.database,
          user: dbConfig.user,
          port: dbConfig.port
        });
        pool = mysql.createPool(dbConfig);
        console.log('Database connection created successfully');
      } catch (error) {
        console.error('Failed to create database connection:', error);
        return res.status(500).json({ error: 'Database connection failed' });
      }
      
      // Get ligand data from database
      console.log('Fetching ligands from database:', ligand_ids);
      console.log('User ID:', req.user.id);
      
      // First check if ligands exist at all
      try {
        console.log('Executing query to find ligands:', ligand_ids);
        // Modified query to handle single ID case
        const query = ligand_ids.length === 1 
          ? 'SELECT id, name, created_by FROM ligands WHERE id = ?'
          : 'SELECT id, name, created_by FROM ligands WHERE id IN (?)';
        
        const [allLigands] = await pool.execute(
          query,
          ligand_ids.length === 1 ? [ligand_ids[0]] : [ligand_ids]
        );
        
        console.log('Query executed:', query);
        console.log('Query parameters:', ligand_ids.length === 1 ? [ligand_ids[0]] : [ligand_ids]);
        console.log('All ligands found (regardless of user):', allLigands.length);
        console.log('Found ligands:', allLigands);
        
        if (allLigands.length === 0) {
          // Check if any ligands exist at all
          const [totalLigands] = await pool.execute('SELECT COUNT(*) as count FROM ligands');
          console.log('Total ligands in database:', totalLigands[0].count);
          
          // Check if any ligands exist for this user
          const [userLigands] = await pool.execute(
            'SELECT COUNT(*) as count FROM ligands WHERE created_by = ?',
            [req.user.id]
          );
          console.log('Total ligands for user:', userLigands[0].count);
          
          // Get all ligand IDs for this user
          const [userLigandDetails] = await pool.execute(
            'SELECT id, name FROM ligands WHERE created_by = ?',
            [req.user.id]
          );
          console.log('User ligand IDs:', userLigandDetails.map(l => ({ id: l.id, name: l.name })));
          
          // Try a direct query for the specific ligand
          const [specificLigand] = await pool.execute(
            'SELECT * FROM ligands WHERE id = ?',
            [ligand_ids[0]]
          );
          console.log('Direct query for specific ligand:', specificLigand);
          
          await pool.end();
          return res.status(404).json({ 
            error: 'No ligands found with the provided IDs',
            requested_ids: ligand_ids,
            user_id: req.user.id,
            total_ligands: totalLigands[0].count,
            user_ligands: userLigands[0].count,
            available_ligand_ids: userLigandDetails.map(l => l.id),
            specific_ligand_query: specificLigand
          });
        }
      } catch (error) {
        console.error('Error querying ligands:', error);
        await pool.end();
        return res.status(500).json({ 
          error: 'Database query failed',
          details: error.message
        });
      }
      
      // Then get ligands for this user
      try {
        console.log('Executing user-specific query for ligands');
        // Use the same query structure as the first query
        const userQuery = ligand_ids.length === 1 
          ? 'SELECT * FROM ligands WHERE id = ? AND created_by = ?'
          : 'SELECT * FROM ligands WHERE id IN (?) AND created_by = ?';
        
        const [ligands] = await pool.execute(
          userQuery,
          ligand_ids.length === 1 
            ? [ligand_ids[0], req.user.id]
            : [ligand_ids, req.user.id]
        );

        console.log('User query executed:', userQuery);
        console.log('User query parameters:', ligand_ids.length === 1 
          ? [ligand_ids[0], req.user.id]
          : [ligand_ids, req.user.id]);
        console.log('Found ligands for user:', ligands.length);
        console.log('User ligands:', ligands);
        
        if (ligands.length === 0) {
          await pool.end();
          return res.status(403).json({ 
            error: 'No ligands found for your user account',
            requested_ids: ligand_ids,
            user_id: req.user.id
          });
        }

        const results = [];
        const errors = [];

        // Process each ligand
        for (const ligand of ligands) {
          try {
            console.log('Processing ligand:', ligand.id, ligand.name);
            // Update status to processing
            await pool.execute(
              'UPDATE ligands SET preparation_status = ? WHERE id = ?',
              ['processing', ligand.id]
            );

            // Call Python script to process ligand
            const pythonScript = path.join(__dirname, '..', 'python', 'ligand_processor.py');
            console.log('Python script path:', pythonScript);
            
            const result = await new Promise((resolve, reject) => {
              console.log('Spawning Python process with args:', {
                script: pythonScript,
                ligand: ligand.id,
                settings: preparation_settings
              });
              
              const process = spawn('python', [
                pythonScript,
                '--ligand', JSON.stringify(ligand),
                '--settings', JSON.stringify(preparation_settings)
              ]);

              let output = '';
              let error = '';

              process.stdout.on('data', (data) => {
                const chunk = data.toString();
                console.log('Python stdout:', chunk);
                output += chunk;
              });

              process.stderr.on('data', (data) => {
                const chunk = data.toString();
                console.log('Python stderr:', chunk);
                error += chunk;
              });

              process.on('close', (code) => {
                console.log('Python process exited with code:', code);
                if (code === 0) {
                  try {
                    const parsedOutput = JSON.parse(output);
                    console.log('Python output parsed:', parsedOutput);
                    resolve(parsedOutput);
                  } catch (e) {
                    console.error('Failed to parse Python output:', e);
                    reject(new Error('Invalid output from Python script'));
                  }
                } else {
                  reject(new Error(error || 'Processing failed'));
                }
              });
            });

            // Update ligand with results
            if (result.status === 'success') {
              // Helper to ensure no undefined values
              const safe = v => v === undefined ? null : v;
              await pool.execute(
                `UPDATE ligands SET 
                  preparation_status = 'completed',
                  molecular_weight = ?,
                  logp = ?,
                  hbd = ?,
                  hba = ?,
                  rotatable_bonds = ?,
                  tpsa = ?,
                  lipinski_compliant = ?,
                  prepared_smiles = ?,
                  pdbqt = ?,
                  preparation_settings = ?,
                  molecular_formula = ?
                WHERE id = ?`,
                [
                  safe(result.properties.molecular_weight),
                  safe(result.properties.logP),
                  safe(result.properties.hbd),
                  safe(result.properties.hba),
                  safe(result.properties.rotatable_bonds),
                  safe(result.properties.tpsa),
                  safe(result.properties.lipinski_compliant),
                  safe(result.prepared_smiles),
                  safe(result.pdbqt_content),
                  safe(JSON.stringify(preparation_settings)),
                  safe(result.properties.molecular_formula),
                  ligand.id
                ]
              );
              results.push({ ligand_id: ligand.id, status: 'success' });
            } else {
              throw new Error(result.error);
            }
          } catch (error) {
            console.error(`Error processing ligand ${ligand.id}:`, error);
            await pool.execute(
              'UPDATE ligands SET preparation_status = ? WHERE id = ?',
              ['failed', ligand.id]
            );
            errors.push({ ligand_id: ligand.id, error: error.message });
          }
        }

        await pool.end();
        res.json({ results, errors });
      } catch (error) {
        console.error('Error processing ligands:', error);
        await pool.end();
        res.status(500).json({ 
          error: 'Failed to process ligands',
          details: error.message
        });
      }
    } catch (error) {
      console.error('Process ligands error:', error);
      if (pool) {
        await pool.end();
      }
      res.status(500).json({ 
        error: 'Failed to process ligands',
        details: error.message
      });
    }
  });

  return router;
};
