
const express = require('express');
const mysql = require('mysql2/promise');
const { Worker } = require('worker_threads');
const path = require('path');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'newpass123',
  database: process.env.DB_NAME || 'moldock_pro',
  port: process.env.DB_PORT || 3306,
};

// Process proteins with Python
router.post('/process', authenticateToken, async (req, res) => {
  try {
    const { protein_ids, preparation_settings } = req.body;
    
    if (!protein_ids || !Array.isArray(protein_ids) || protein_ids.length === 0) {
      return res.status(400).json({ error: 'protein_ids array is required' });
    }

    const pool = mysql.createPool(dbConfig);
    
    // Get proteins from database
    const placeholders = protein_ids.map(() => '?').join(',');
    const [proteins] = await pool.execute(
      `SELECT * FROM proteins WHERE id IN (${placeholders}) AND created_by = ?`,
      [...protein_ids, req.user.id]
    );

    if (proteins.length === 0) {
      await pool.end();
      return res.status(404).json({ error: 'No proteins found' });
    }

    const results = [];
    const errors = [];

    // Process each protein
    for (const protein of proteins) {
      try {
        console.log(`Processing protein ${protein.id}: ${protein.name}`);
        
        // Create worker to run Python script
        const workerResult = await new Promise((resolve, reject) => {
          const worker = new Worker(path.join(__dirname, '../workers/pythonProteinWorker.js'), {
            workerData: {
              protein: {
                id: protein.id,
                name: protein.name,
                sequence: protein.sequence,
                pdb_id: protein.pdb_id
              },
              preparation_settings: preparation_settings || {}
            }
          });

          const timeout = setTimeout(() => {
            worker.terminate();
            reject(new Error('Processing timeout'));
          }, 300000); // 5 minutes timeout

          worker.on('message', (result) => {
            clearTimeout(timeout);
            resolve(result);
          });

          worker.on('error', (error) => {
            clearTimeout(timeout);
            reject(error);
          });

          worker.on('exit', (code) => {
            clearTimeout(timeout);
            if (code !== 0) {
              reject(new Error(`Worker stopped with exit code ${code}`));
            }
          });
        });

        if (workerResult.status === 'success') {
          // Update protein in database with prepared content
          await pool.execute(
            `UPDATE proteins SET 
             prepared_sequence = ?, 
             preparation_status = 'completed',
             preparation_settings = ?,
             updated_at = NOW()
             WHERE id = ?`,
            [
              workerResult.pdbqt_content || null,
              JSON.stringify(preparation_settings),
              protein.id
            ]
          );

          results.push({
            protein_id: protein.id,
            status: 'success',
            pdbqt_content: workerResult.pdbqt_content,
            analysis: workerResult.analysis || {},
            warnings: workerResult.warnings || ''
          });
        } else {
          // Update protein status to failed
          await pool.execute(
            `UPDATE proteins SET 
             preparation_status = 'failed',
             updated_at = NOW()
             WHERE id = ?`,
            [protein.id]
          );

          errors.push({
            protein_id: protein.id,
            error: workerResult.error || 'Unknown error'
          });
        }

      } catch (error) {
        console.error(`Error processing protein ${protein.id}:`, error);
        
        // Update protein status to failed
        await pool.execute(
          `UPDATE proteins SET 
           preparation_status = 'failed',
           updated_at = NOW()
           WHERE id = ?`,
          [protein.id]
        );

        errors.push({
          protein_id: protein.id,
          error: error.message
        });
      }
    }

    await pool.end();

    // Return results
    const response = {
      results: results,
      errors: errors,
      summary: {
        total: protein_ids.length,
        successful: results.length,
        failed: errors.length
      }
    };

    res.json(response);

  } catch (error) {
    console.error('Protein processing error:', error);
    res.status(500).json({ 
      error: 'Failed to process proteins',
      details: error.message 
    });
  }
});

module.exports = router;
