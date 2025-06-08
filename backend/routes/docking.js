const express = require('express');
const mysql = require('mysql2/promise');
const { Worker } = require('worker_threads');
const path = require('path');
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

  // Run docking job
  router.post('/run', authenticateToken, async (req, res) => {
    try {
      const { protein_ids, ligand_ids, docking_settings } = req.body;
      
      if (!protein_ids || !Array.isArray(protein_ids) || protein_ids.length === 0) {
        return res.status(400).json({ error: 'protein_ids array is required' });
      }
      
      if (!ligand_ids || !Array.isArray(ligand_ids) || ligand_ids.length === 0) {
        return res.status(400).json({ error: 'ligand_ids array is required' });
      }

      const pool = mysql.createPool(dbConfig);
      
      // Get proteins and ligands from database
      const proteinPlaceholders = protein_ids.map(() => '?').join(',');
      const ligandPlaceholders = ligand_ids.map(() => '?').join(',');
      
      const [proteins] = await pool.execute(
        `SELECT * FROM proteins WHERE id IN (${proteinPlaceholders}) AND created_by = ? AND preparation_status = 'completed'`,
        [...protein_ids, req.user.id]
      );

      const [ligands] = await pool.execute(
        `SELECT *, prepared_smiles, pdbqt FROM ligands WHERE id IN (${ligandPlaceholders}) AND created_by = ? AND preparation_status = 'completed'`,
        [...ligand_ids, req.user.id]
      );

      if (proteins.length === 0) {
        await pool.end();
        return res.status(404).json({ error: 'No prepared proteins found' });
      }

      if (ligands.length === 0) {
        await pool.end();
        return res.status(404).json({ error: 'No prepared ligands found' });
      }

      const results = [];
      const errors = [];

      // Create docking jobs for each protein-ligand combination
      for (const protein of proteins) {
        for (const ligand of ligands) {
          try {
            console.log(`Running docking: ${protein.name} vs ${ligand.name}`);
            
            // Create docking job record
            const jobId = uuidv4();
            await pool.execute(
              `INSERT INTO docking_results (
                id, protein_id, ligand_id, status, progress, 
                docking_settings, created_by, created_at, updated_at
              ) VALUES (?, ?, ?, 'running', 0, ?, ?, NOW(), NOW())`,
              [jobId, protein.id, ligand.id, JSON.stringify(docking_settings), req.user.id]
            );

            // Emit job start event
            io.emit('docking_started', { 
              jobId, 
              proteinName: protein.name, 
              ligandName: ligand.name 
            });

            // Create worker to run docking
            const workerResult = await new Promise((resolve, reject) => {
              const worker = new Worker(path.join(__dirname, '../workers/dockingWorker.js'), {
                workerData: {
                  jobId,
                  protein: {
                    id: protein.id,
                    name: protein.name,
                    prepared_sequence: protein.prepared_sequence,
                    grid_settings: protein.grid_settings
                  },
                  ligand: {
                    id: ligand.id,
                    name: ligand.name,
                    prepared_smiles: ligand.prepared_smiles,
                    pdbqt_content: ligand.pdbqt
                  },
                  docking_settings: docking_settings || {}
                }
              });

              const timeout = setTimeout(() => {
                worker.terminate();
                reject(new Error('Docking timeout'));
              }, 1800000); // 30 minutes timeout

              worker.on('message', (message) => {
                if (message.type === 'progress') {
                  // Update progress in database
                  pool.execute(
                    `UPDATE docking_results SET 
                     progress = ?,
                     current_step = ?,
                     step_message = ?,
                     updated_at = NOW()
                     WHERE id = ?`,
                    [message.progress, message.step, message.message, jobId]
                  );

                  // Emit progress event
                  io.emit('docking_progress', {
                    jobId,
                    progress: message.progress,
                    step: message.step,
                    message: message.message
                  });
                } else if (message.type === 'result') {
                  clearTimeout(timeout);
                  resolve(message);
                } else if (message.type === 'error') {
                  clearTimeout(timeout);
                  reject(new Error(message.error));
                }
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
              // Update docking result in database
              await pool.execute(
                `UPDATE docking_results SET 
                 status = 'completed',
                 progress = 100,
                 binding_affinity = ?,
                 output_pdbqt = ?,
                 pose_data = ?,
                 completed_at = NOW(),
                 updated_at = NOW()
                 WHERE id = ?`,
                [
                  workerResult.binding_affinity,
                  workerResult.output_pdbqt,
                  JSON.stringify(workerResult.poses || []),
                  jobId
                ]
              );

              // Emit completion event
              io.emit('docking_completed', { 
                jobId, 
                bindingAffinity: workerResult.binding_affinity 
              });

              results.push({
                job_id: jobId,
                protein_id: protein.id,
                ligand_id: ligand.id,
                protein_name: protein.name,
                ligand_name: ligand.name,
                status: 'success',
                binding_affinity: workerResult.binding_affinity,
                poses: workerResult.poses || []
              });
            } else {
              // Update job status to failed
              await pool.execute(
                `UPDATE docking_results SET 
                 status = 'failed',
                 progress = 0,
                 error_message = ?,
                 updated_at = NOW()
                 WHERE id = ?`,
                [workerResult.error || 'Unknown error', jobId]
              );

              // Emit failure event
              io.emit('docking_failed', { 
                jobId, 
                error: workerResult.error 
              });

              errors.push({
                job_id: jobId,
                protein_id: protein.id,
                ligand_id: ligand.id,
                error: workerResult.error || 'Unknown error'
              });
            }

          } catch (error) {
            console.error(`Error in docking ${protein.name} vs ${ligand.name}:`, error);
            
            errors.push({
              protein_id: protein.id,
              ligand_id: ligand.id,
              error: error.message
            });
          }
        }
      }

      await pool.end();

      // Return results
      const response = {
        results: results,
        errors: errors,
        summary: {
          total_combinations: proteins.length * ligands.length,
          successful: results.length,
          failed: errors.length
        }
      };

      res.json(response);

    } catch (error) {
      console.error('Docking error:', error);
      res.status(500).json({ 
        error: 'Failed to run docking',
        details: error.message 
      });
    }
  });

  // Cancel docking job
  router.post('/:id/cancel', authenticateToken, async (req, res) => {
    try {
      const { id } = req.params;
      const pool = mysql.createPool(dbConfig);

      // Get the job
      const [jobs] = await pool.execute(
        'SELECT * FROM docking_results WHERE id = ? AND created_by = ?',
        [id, req.user.id]
      );

      if (jobs.length === 0) {
        await pool.end();
        return res.status(404).json({ error: 'Docking job not found' });
      }

      const job = jobs[0];

      if (job.status !== 'running') {
        await pool.end();
        return res.status(400).json({ error: 'Can only cancel running jobs' });
      }

      // Update job status to failed
      await pool.execute(
        `UPDATE docking_results SET 
         status = 'failed',
         progress = 0,
         error_message = 'Job cancelled by user',
         updated_at = NOW()
         WHERE id = ?`,
        [id]
      );

      // Emit cancellation event
      io.emit('docking_cancelled', { jobId: id });

      await pool.end();
      res.json({ message: 'Docking job cancelled successfully' });

    } catch (error) {
      console.error('Cancel docking error:', error);
      res.status(500).json({ 
        error: 'Failed to cancel docking job',
        details: error.message 
      });
    }
  });

  // Get docking results
  router.get('/results', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const [results] = await pool.execute(
        `SELECT dr.*, p.name as protein_name, l.name as ligand_name 
         FROM docking_results dr
         JOIN proteins p ON dr.protein_id = p.id
         JOIN ligands l ON dr.ligand_id = l.id
         WHERE dr.created_by = ? 
         ORDER BY dr.created_at DESC`,
        [req.user.id]
      );
      await pool.end();
      res.json(results);
    } catch (error) {
      console.error('Get docking results error:', error);
      res.status(500).json({ error: 'Failed to fetch docking results' });
    }
  });

  return router;
};
