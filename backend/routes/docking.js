const express = require('express');
const { Worker } = require('worker_threads');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');
const { pool } = require('../config/database');

module.exports = (io) => {
  const router = express.Router();
  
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
        return res.status(404).json({ error: 'No prepared proteins found' });
      }

      if (ligands.length === 0) {
        return res.status(404).json({ error: 'No prepared ligands found' });
      }

      const results = [];
      const errors = [];

      // Create docking jobs for each protein-ligand combination
      for (const protein of proteins) {
        for (const ligand of ligands) {
          try {
            console.log(`Running docking: ${protein.name} vs ${ligand.name}`);
            
            // Create job record
            const jobId = uuidv4();
            await pool.execute(
              `INSERT INTO jobs (
                id, name, description, job_type, status, progress,
                protein_id, ligand_id, docking_settings, created_by, created_at, updated_at
              ) VALUES (?, ?, ?, 'docking', 'running', 0, ?, ?, ?, ?, NOW(), NOW())`,
              [
                jobId,
                `Docking ${protein.name} vs ${ligand.name}`,
                `Docking job for protein ${protein.name} and ligand ${ligand.name}`,
                protein.id,
                ligand.id,
                JSON.stringify(docking_settings),
                req.user.id
              ]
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
                    prepared_pdbqt: protein.prepared_pdbqt,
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

              worker.on('message', async (message) => {
                console.log(`Worker message for job ${jobId}:`, message);
                
                if (message.type === 'progress') {
                  try {
                    // Update progress in database
                    await pool.execute(
                      `UPDATE jobs 
                       SET progress = ?,
                           status = 'running',
                           updated_at = NOW()
                       WHERE id = ?`,
                      [message.progress || 0, jobId]
                    );

                    // Emit progress event
                    io.emit('docking_progress', {
                      jobId,
                      progress: message.progress || 0,
                      step: message.step || 'unknown',
                      message: message.message || 'Processing...'
                    });
                  } catch (error) {
                    console.error(`Failed to update progress for job ${jobId}:`, error);
                  }
                } else if (message.status === 'success') {
                  try {
                    // Update job status
                    await pool.execute(
                      `UPDATE jobs 
                       SET status = 'completed',
                           progress = 100,
                           binding_affinity = ?,
                           result_file_path = ?,
                           completed_at = NOW(),
                           updated_at = NOW()
                       WHERE id = ?`,
                      [
                        message.binding_affinity || null,
                        message.result_file_path || null,
                        jobId
                      ]
                    );

                    // Insert job results
                    if (message.poses && message.poses.length > 0) {
                      for (const pose of message.poses) {
                        await pool.execute(
                          `INSERT INTO job_results (
                            job_id, pose_rank, binding_affinity, rmsd,
                            ligand_efficiency, interaction_data, pose_file_path
                          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                          [
                            jobId,
                            pose.rank || 0,
                            pose.binding_affinity || null,
                            pose.rmsd || null,
                            pose.ligand_efficiency || null,
                            pose.interactions ? JSON.stringify(pose.interactions) : null,
                            pose.pose_file_path || null
                          ]
                        );
                      }
                    }

                    resolve(message);
                  } catch (error) {
                    console.error(`Database update failed for job ${jobId}:`, error);
                    reject(error);
                  }
                } else {
                  // Update job status to failed
                  await pool.execute(
                    `UPDATE jobs 
                     SET status = 'failed',
                         error_message = ?,
                         completed_at = NOW(),
                         updated_at = NOW()
                     WHERE id = ?`,
                    [message.error || 'Unknown error', jobId]
                  );
                  reject(new Error(message.error || 'Unknown error'));
                }
              });

              worker.on('error', async (error) => {
                console.error(`Worker error for job ${jobId}:`, error);
                // Update job status to failed
                await pool.execute(
                  `UPDATE jobs 
                   SET status = 'failed',
                       error_message = ?,
                       completed_at = NOW(),
                       updated_at = NOW()
                   WHERE id = ?`,
                  [error.message || 'Unknown error', jobId]
                );
                reject(error);
              });
            });

            results.push({
              jobId,
              protein: protein.name,
              ligand: ligand.name,
              status: 'success'
            });

          } catch (error) {
            console.error(`Error running docking for ${protein.name} vs ${ligand.name}:`, error);
            errors.push({
              protein: protein.name,
              ligand: ligand.name,
              error: error.message
            });
          }
        }
      }

      res.json({ 
        status: 'success', 
        results,
        errors: errors.length > 0 ? errors : undefined
      });

    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get docking results
  router.get('/results', authenticateToken, async (req, res) => {
    try {
      // First check if the jobs table exists and has the required columns
      const [tables] = await pool.execute(
        `SELECT TABLE_NAME, COLUMN_NAME 
         FROM INFORMATION_SCHEMA.COLUMNS 
         WHERE TABLE_SCHEMA = 'moldock_pro' 
         AND TABLE_NAME = 'jobs'`
      );

      if (tables.length === 0) {
        return res.status(500).json({ 
          error: 'Database schema error: jobs table not found. Please run database migrations.' 
        });
      }

      const requiredColumns = ['protein_id', 'ligand_id', 'job_type', 'created_by'];
      const missingColumns = requiredColumns.filter(col => 
        !tables.some(t => t.COLUMN_NAME === col)
      );

      if (missingColumns.length > 0) {
        return res.status(500).json({ 
          error: `Database schema error: Missing columns in jobs table: ${missingColumns.join(', ')}` 
        });
      }

      const [results] = await pool.execute(
        `SELECT j.*, p.name as protein_name, l.name as ligand_name,
                (SELECT COUNT(*) FROM job_results WHERE job_id = j.id) as pose_count
         FROM jobs j
         LEFT JOIN proteins p ON j.protein_id = p.id
         LEFT JOIN ligands l ON j.ligand_id = l.id
         WHERE j.created_by = ? AND j.job_type = 'docking'
         ORDER BY j.created_at DESC`,
        [req.user.id]
      );
      res.json(results);
    } catch (error) {
      console.error('Get docking results error:', error);
      res.status(500).json({ 
        error: error.message,
        details: error.sqlMessage || 'Database error occurred'
      });
    }
  });

  // Get specific docking result with poses
  router.get('/results/:id', authenticateToken, async (req, res) => {
    try {
      const { id } = req.params;

      // Get the job
      const [jobs] = await pool.execute(
        `SELECT j.*, p.name as protein_name, l.name as ligand_name
         FROM jobs j
         LEFT JOIN proteins p ON j.protein_id = p.id
         LEFT JOIN ligands l ON j.ligand_id = l.id
         WHERE j.id = ? AND j.created_by = ? AND j.job_type = 'docking'`,
        [id, req.user.id]
      );

      if (jobs.length === 0) {
        return res.status(404).json({ error: 'Docking job not found' });
      }

      const job = jobs[0];

      // Get the poses
      const [poses] = await pool.execute(
        `SELECT * FROM job_results 
         WHERE job_id = ? 
         ORDER BY pose_rank ASC`,
        [id]
      );

      res.json({
        ...job,
        poses
      });

    } catch (error) {
      console.error('Get docking result error:', error);
      res.status(500).json({ 
        error: error.message,
        details: error.sqlMessage || 'Database error occurred'
      });
    }
  });

  // Cancel docking job
  router.post('/cancel/:id', authenticateToken, async (req, res) => {
    try {
      const { id } = req.params;

      // Get the job
      const [jobs] = await pool.execute(
        `SELECT * FROM jobs 
         WHERE id = ? AND created_by = ? AND job_type = 'docking'`,
        [id, req.user.id]
      );

      if (jobs.length === 0) {
        return res.status(404).json({ error: 'Docking job not found' });
      }

      const job = jobs[0];

      if (job.status !== 'running') {
        return res.status(400).json({ error: 'Can only cancel running jobs' });
      }

      // Update job status
      await pool.execute(
        `UPDATE jobs 
         SET status = 'cancelled',
             updated_at = NOW()
         WHERE id = ?`,
        [id]
      );

      // Emit cancellation event
      io.emit('docking_cancelled', { jobId: id });

      res.json({ message: 'Docking job cancelled successfully' });

    } catch (error) {
      console.error('Cancel docking job error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
