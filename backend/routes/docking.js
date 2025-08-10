const express = require('express');
const { Worker } = require('worker_threads');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');
const { pool } = require('../config/database');
const { execSync } = require('child_process');
const fs = require('fs');

function runVinaAndHandle(
  vinaCommand,
  cwd,
  logFilePath,
  outputFilePath,
  protein,
  ligand,
  combinationId,
  pocketId
) {
  return new Promise((resolve) => {
    const { parentPort } = require('worker_threads');
    const { spawn } = require('child_process');

    let vinaStdout = '';
    let vinaStderr = '';
    const vinaProcess = spawn(vinaCommand[0], vinaCommand.slice(1), { cwd });
    vinaProcess.stdout.on('data', (data) => { vinaStdout += data.toString(); });
    vinaProcess.stderr.on('data', (data) => { vinaStderr += data.toString(); });

    vinaProcess.on('close', (code) => {
      console.log('[dockingWorker][DEBUG] Vina process exited with code:', code);
      console.log('[dockingWorker][DEBUG] Vina stdout:', vinaStdout);
      console.log('[dockingWorker][DEBUG] Vina stderr:', vinaStderr);

      let logContent = '';
      try {
        logContent = fs.readFileSync(logFilePath, 'utf8');
      } catch (e) {
        console.log('[dockingWorker][DEBUG] Failed to read log file:', e.message);
      }
      const bindingAffinityMatch = logContent.match(/\n-?\d+\.\d+\s+-?\d+\.\d+\s+-?\d+\.\d+/);
      const bindingAffinity = bindingAffinityMatch ? parseFloat(bindingAffinityMatch[0].trim().split(/\s+/)[0]) : null;

      // Simple parsing for poses
      const poses = [];
      const poseMatches = logContent.matchAll(/\n(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/g);
      let poseRank = 1;
      for (const match of poseMatches) {
        if (poseRank > 1) {
          poses.push({
            rank: poseRank - 1,
            binding_affinity: parseFloat(match[1]),
            rmsd: parseFloat(match[2]),
            ligand_efficiency: parseFloat(match[3]),
            pose_file_path: outputFilePath,
            protein_id: protein.id,
            ligand_id: ligand.id,
            pocket_id: pocketId
          });
        }
        poseRank++;
      }

      parentPort.postMessage({
        type: 'progress',
        combinationId,
        progress: 100,
        step: 'completed',
        message: `Docking completed for ${protein.name}${pocketId ? ` (pocket ${pocketId})` : ''} and ${ligand.name}`,
        binding_affinity: bindingAffinity,
        poses: poses,
        pocket_id: pocketId
      });

      // Clean up output/log files for this run
      try { fs.unlinkSync(logFilePath); } catch (e) { console.log('[dockingWorker][DEBUG] Failed to delete logFilePath:', e.message); }
      try { fs.unlinkSync(outputFilePath); } catch (e) { console.log('[dockingWorker][DEBUG] Failed to delete outputFilePath:', e.message); }
      resolve();
    });
  });
}

module.exports = (io) => {
  const router = express.Router();
  
  // Run docking job
  router.post('/run', authenticateToken, async (req, res) => {
    try {
      const { protein_ids, ligand_ids, docking_settings, job_name } = req.body;
      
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
        `SELECT *, prepared_pdb_path, prepared_pdbqt_path FROM proteins WHERE id IN (${proteinPlaceholders}) AND created_by = ? AND preparation_status = 'completed'`,
        [...protein_ids, req.user.id]
      );

      const [ligands] = await pool.execute(
        `SELECT *, prepared_smiles, prepared_pdbqt_path FROM ligands WHERE id IN (${ligandPlaceholders}) AND created_by = ? AND preparation_status = 'completed'`,
        [...ligand_ids, req.user.id]
      );

      if (proteins.length === 0) {
        return res.status(404).json({ error: 'No prepared proteins found' });
      }

      if (ligands.length === 0) {
        return res.status(404).json({ error: 'No prepared ligands found' });
      }

      // Check for duplicate job name for the same user
      if (job_name) {
        const [existingJobs] = await pool.execute(
          'SELECT id FROM jobs WHERE name = ? AND created_by = ?',
          [job_name, req.user.id]
        );
        if (existingJobs.length > 0) {
          return res.status(409).json({ error: 'A job with this name already exists.' });
        }
      }

      // Create a single job for all combinations
      const jobId = uuidv4();
      const finalJobName = job_name || `Docking ${proteins.length} proteins vs ${ligands.length} ligands`;
      const jobDescription = `Docking job for ${proteins.length} proteins and ${ligands.length} ligands`;

      // Create the main job record
      await pool.execute(
        `INSERT INTO jobs (
          id, name, description, job_type, status, progress,
          docking_settings, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, 'docking', 'running', 0, ?, ?, NOW(), NOW())`,
        [
          jobId,
          finalJobName,
          jobDescription,
          JSON.stringify(docking_settings),
          req.user.id
        ]
      );

      // Create job combinations
      const combinationsData = [];
      const combinationPlaceholders = [];
      const combinationValues = [];

      for (const protein of proteins) {
        const pocketIds = protein.pocket_ids || [];
        for (const ligand of ligands) {
          if (pocketIds.length > 0) {
            for (const pocketId of pocketIds) {
              combinationPlaceholders.push('(?, ?, ?, ?, ?)');
              combinationValues.push(uuidv4(), jobId, protein.id, ligand.id, pocketId);
            }
          } else {
            // Global docking: insert NULL for pocket_id
            combinationPlaceholders.push('(?, ?, ?, ?, ?)');
            combinationValues.push(uuidv4(), jobId, protein.id, ligand.id, null);
          }
        }
      }

      if (combinationPlaceholders.length > 0) {
        const insertCombinationsSql = `
          INSERT INTO job_combinations (id, job_id, protein_id, ligand_id, pocket_id)
          VALUES ${combinationPlaceholders.join(', ')}
        `;
        await pool.execute(insertCombinationsSql, combinationValues);
      }
      
      const [combinations] = await pool.execute(
        `SELECT
          jc.id,
          p.id as protein_id, p.name as protein_name, p.prepared_pdbqt_path as protein_pdbqt_path, p.pockets as protein_pockets,
          l.id as ligand_id, l.name as ligand_name, l.prepared_pdbqt_path as ligand_pdbqt_path,
          jc.pocket_id
         FROM job_combinations jc
         JOIN proteins p ON jc.protein_id = p.id
         JOIN ligands l ON jc.ligand_id = l.id
         WHERE jc.job_id = ?`,
        [jobId]
      );
      
      // Emit job start event
      io.emit('docking_started', { 
        jobId,
        jobName: finalJobName,
        totalCombinations: combinations.length
      });

      // Create worker to run docking
      const worker = new Worker(path.join(__dirname, '../workers/dockingWorker.js'), {
        workerData: {
          jobId,
          combinations: combinations,
          docking_settings: docking_settings || {}
        }
      });

      // Fix for the progress message handler in docking.js
// Replace the problematic section around line 240

worker.on('message', async (message) => {
  console.log(`Worker message for job ${jobId}:`, message);
  
  if (message.type === 'progress') {
    try {
      // Update combination progress
      if (message.combinationId) {
        const newStatus = (message.step === 'completed' && message.progress === 100) ? 'completed' : 'running';
        console.log(`[Docking Route] Updating combination ${message.combinationId} progress: ${message.progress || 0}, status: ${newStatus}`);
        await pool.execute(
          `UPDATE job_combinations 
           SET progress = ?,
               status = ?,
               updated_at = NOW()
           WHERE id = ?`,
          [message.progress || 0, newStatus, message.combinationId]
        );

        // If docking completed, update docking_results table with best affinity and output file path
        if (newStatus === 'completed' && message.binding_affinity !== undefined && message.poses && message.poses.length > 0) {
          const bestPose = message.poses[0];
          
          // Get the actual protein_id and ligand_id from the combination record if poses are missing them
          const [combInfo] = await pool.execute(
            `SELECT protein_id, ligand_id FROM job_combinations WHERE id = ?`,
            [message.combinationId]
          );
          
          if (combInfo.length > 0) {
            const actualProteinId = bestPose.protein_id || combInfo[0].protein_id;
            const actualLigandId = bestPose.ligand_id || combInfo[0].ligand_id;
            
            let outputPdbPath = message.output_pdbqt || bestPose.pose_file_path;
            if (outputPdbPath && outputPdbPath.endsWith('.pdbqt')) {
              outputPdbPath = outputPdbPath.replace(/\.pdbqt$/, '.pdb');
            }
            
            function sanitize(val) {
              return val === undefined ? null : val;
            }
            
            await pool.execute(
              `INSERT INTO docking_results (
                 id, job_id, protein_id, ligand_id, pocket_id, status, progress,
                 binding_affinity, output_pdbqt, pose_data, docking_settings,
                 created_by, completed_at, created_at, updated_at
               )
               VALUES (?, ?, ?, ?, ?, 'completed', 100, ?, ?, ?, ?, ?, NOW(), NOW(), NOW())
               ON DUPLICATE KEY UPDATE 
                 status = 'completed',
                 progress = 100,
                 binding_affinity = VALUES(binding_affinity),
                 output_pdbqt = VALUES(output_pdbqt),
                 pose_data = VALUES(pose_data),
                 docking_settings = VALUES(docking_settings),
                 completed_at = NOW(),
                 updated_at = NOW()`,
            
              [
                sanitize(message.combinationId),
                sanitize(jobId),
                sanitize(actualProteinId), // Use the actual protein_id
                sanitize(actualLigandId),  // Use the actual ligand_id
                sanitize(message.pocket_id),
                sanitize(message.binding_affinity),
                sanitize(outputPdbPath),
                sanitize(JSON.stringify(message.poses)),
                sanitize(JSON.stringify({})), // or actual docking_settings
                sanitize(req.user.id)
              ]
            );
          } else {
            console.error(`[Docking Route] Could not find combination info for ${message.combinationId}`);
          }
        }
      }

      // Check if all combinations are completed
      const [combinations] = await pool.execute(
        `SELECT COUNT(*) as total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
         FROM job_combinations 
         WHERE job_id = ?`,
        [jobId]
      );
      const totalCombinations = Number(combinations[0].total);
      const completedCombinations = Number(combinations[0].completed);

      if (totalCombinations === completedCombinations) {
        // Update main job status
        await pool.execute(
          `UPDATE jobs 
           SET status = 'completed',
               progress = 100,
               completed_at = NOW(),
               updated_at = NOW()
           WHERE id = ?`,
          [jobId]
        );
        console.log(`[Docking Route] All combinations completed for job ${jobId}. Setting main job status to 'completed'.`);
        // Emit completion event
        io.emit('docking_completed', { jobId });
      }

      // Calculate overall job progress
      const [progressCombinations] = await pool.execute(
        `SELECT AVG(progress) as avg_progress 
         FROM job_combinations 
         WHERE job_id = ?`,
        [jobId]
      );

      const overallProgress = Math.round(progressCombinations[0].avg_progress || 0);

      // Update main job progress
      await pool.execute(
        `UPDATE jobs 
         SET progress = ?,
             status = CASE WHEN status = 'completed' THEN 'completed' ELSE 'running' END,
             updated_at = NOW()
         WHERE id = ?`,
        [overallProgress, jobId]
      );

      // Emit progress event
      io.emit('docking_progress', {
        jobId,
        progress: overallProgress,
        step: message.step || 'unknown',
        message: message.message || 'Processing...',
        combinationId: message.combinationId,
        combinationProgress: message.progress
      });
    } catch (error) {
      console.error(`Failed to update progress for job ${jobId}:`, error);
    }
  }
   else if (message.status === 'success') {
          try {
            // Update combination status
            if (message.combinationId) {
              await pool.execute(
                `UPDATE job_combinations 
                 SET status = 'completed',
                     progress = 100,
                     binding_affinity = ?,
                     updated_at = NOW()
                 WHERE id = ?`,
                [message.binding_affinity || null, message.combinationId]
              );

              // Insert combination results
              if (message.poses && message.poses.length > 0) {
                for (const pose of message.poses) {
                  await pool.execute(
                    `INSERT INTO job_results (
                      job_id, protein_id, ligand_id, pose_rank, binding_affinity, rmsd,
                      ligand_efficiency, interaction_data, pose_file_path
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                      jobId,
                      pose.protein_id || null,
                      pose.ligand_id || null,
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
            }

            // Check if all combinations are completed
            const [combinations] = await pool.execute(
              `SELECT COUNT(*) as total,
                      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
               FROM job_combinations 
               WHERE job_id = ?`,
              [jobId]
            );
            const totalCombinations = Number(combinations[0].total);
            const completedCombinations = Number(combinations[0].completed);

            console.log(`[Docking Route] Job ${jobId}: Total combinations: ${totalCombinations}, Completed combinations: ${completedCombinations}`);

            if (totalCombinations === completedCombinations) {
              console.log(`[Docking Route] All combinations completed for job ${jobId}. Setting main job status to 'completed'.`);
              try {
                // Update main job status
                await pool.execute(
                  `UPDATE jobs 
                   SET status = 'completed',
                       progress = 100,
                       completed_at = NOW(),
                       updated_at = NOW()
                   WHERE id = ?`,
                  [jobId]
                );
                const [updatedJob] = await pool.execute(
                  `SELECT status FROM jobs WHERE id = ?`,
                  [jobId]
                );
                console.log(`[Docking Route] Job ${jobId} status after update:`, updatedJob[0]?.status);

                // Emit completion event
                io.emit('docking_completed', { jobId });
              } catch (updateError) {
                console.error(`[Docking Route] Failed to update main job status for ${jobId}:`, updateError);
              }
            }
          } catch (error) {
            console.error(`Database update failed for job ${jobId}:`, error);
          }
        } else if (message.status === 'error') {
          try {
            // Update combination status
            if (message.combinationId) {
              await pool.execute(
                `UPDATE job_combinations 
                 SET status = 'failed',
                     error_message = ?,
                     updated_at = NOW()
                 WHERE id = ?`,
                [message.error || 'Unknown error', message.combinationId]
              );
            }

            // Check if all combinations are failed
            const [combinations] = await pool.execute(
              `SELECT COUNT(*) as total,
                      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
               FROM job_combinations 
               WHERE job_id = ?`,
              [jobId]
            );

            if (combinations[0].total === combinations[0].failed) {
              // Update main job status
              await pool.execute(
                `UPDATE jobs 
                 SET status = 'failed',
                     error_message = 'All docking combinations failed',
                     completed_at = NOW(),
                     updated_at = NOW()
                 WHERE id = ?`,
                [jobId]
              );

              // Emit failure event
              io.emit('docking_failed', { 
                jobId,
                error: 'All docking combinations failed'
              });
            }
          } catch (error) {
            console.error(`Failed to update error status for job ${jobId}:`, error);
          }
        }
      });

      worker.on('error', async (error) => {
        console.error(`Worker error for job ${jobId}:`, error);
        
        // Update all pending combinations to failed
        await pool.execute(
          `UPDATE job_combinations 
           SET status = 'failed',
               error_message = ?,
               updated_at = NOW()
           WHERE job_id = ? AND status = 'pending'`,
          [error.message || 'Unknown error', jobId]
        );

        // Update main job status
        await pool.execute(
          `UPDATE jobs 
           SET status = 'failed',
               error_message = ?,
               completed_at = NOW(),
               updated_at = NOW()
           WHERE id = ?`,
          [error.message || 'Unknown error', jobId]
        );

        // Emit failure event
        io.emit('docking_failed', { 
          jobId,
          error: error.message || 'Unknown error'
        });
      });

      res.json({ 
        status: 'success',
        jobId,
        message: 'Docking job started successfully',
        summary: {
          total_combinations: combinations.length
        }
      });

    } catch (error) {
      console.error('Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get docking results
  router.get('/results', authenticateToken, async (req, res) => {
    try {
      const [results] = await pool.execute(
        `SELECT j.*, 
                (SELECT COUNT(*) FROM job_combinations WHERE job_id = j.id) as total_combinations,
                (SELECT COUNT(*) FROM job_combinations WHERE job_id = j.id AND status = 'completed') as completed_combinations,
                (SELECT COUNT(*) FROM job_combinations WHERE job_id = j.id AND status = 'failed') as failed_combinations
         FROM jobs j
         WHERE j.created_by = ? AND j.job_type = 'docking'
         ORDER BY j.created_at DESC`,
        [req.user.id]
      );
      res.json(results);
    } catch (error) {
      console.error('Get docking results error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Get specific docking result with combinations
  router.get('/results/:id', authenticateToken, async (req, res) => {
    try {
      const { id } = req.params;

      // Get the job
      const [jobs] = await pool.execute(
        `SELECT j.*, 
                (SELECT COUNT(*) FROM job_combinations WHERE job_id = j.id) as total_combinations,
                (SELECT COUNT(*) FROM job_combinations WHERE job_id = j.id AND status = 'completed') as completed_combinations,
                (SELECT COUNT(*) FROM job_combinations WHERE job_id = j.id AND status = 'failed') as failed_combinations
         FROM jobs j
         WHERE j.id = ? AND j.created_by = ? AND j.job_type = 'docking'`,
        [id, req.user.id]
      );

      if (jobs.length === 0) {
        return res.status(404).json({ error: 'Docking job not found' });
      }

      const job = jobs[0];

      // Get the combinations
      const [combinations] = await pool.execute(
        `SELECT jc.*, p.name as protein_name, l.name as ligand_name, dr.binding_affinity
         FROM job_combinations jc
         JOIN proteins p ON jc.protein_id = p.id
         JOIN ligands l ON jc.ligand_id = l.id
         LEFT JOIN docking_results dr ON dr.id = jc.id
         WHERE jc.job_id = ?
         ORDER BY jc.created_at ASC`,
        [id]
      );

      // Get the poses for each combination
      const combinationsWithPoses = await Promise.all(combinations.map(async (combination) => {
        const [poses] = await pool.execute(
          `SELECT * FROM job_results 
           WHERE job_id = ? AND protein_id = ? AND ligand_id = ?
           ORDER BY pose_rank ASC`,
          [id, combination.protein_id, combination.ligand_id]
        );
        return {
          ...combination,
          poses
        };
      }));

      res.json({
        ...job,
        combinations: combinationsWithPoses
      });

    } catch (error) {
      console.error('Get docking result error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Cancel docking job
  router.post('/:id/cancel', authenticateToken, async (req, res) => {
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

      // Update all running combinations to failed
      await pool.execute(
        `UPDATE job_combinations 
         SET status = 'failed',
             error_message = 'Job cancelled by user',
             updated_at = NOW()
         WHERE job_id = ? AND status IN ('pending', 'running')`,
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

  // Add endpoint to generate combined PDB for visualization
  router.get('/combined-pdb/:combinationId', authenticateToken, async (req, res) => {
    try {
      const { combinationId } = req.params;
      // Get combination info from DB
      const [[comb]] = await pool.execute(
        `SELECT jc.*, p.prepared_pdb_path, dr.output_pdbqt
         FROM job_combinations jc
         JOIN proteins p ON jc.protein_id = p.id
         LEFT JOIN docking_results dr ON dr.id = jc.id
         WHERE jc.id = ?`,
        [combinationId]
      );
      if (!comb) return res.status(404).json({ error: 'Combination not found' });
      if (!comb.prepared_pdb_path || !comb.output_pdbqt) {
        return res.status(400).json({ error: 'Prepared PDB or docking result not found' });
      }
      const backendRoot = path.join(__dirname, '..');
      const proteinPdbPath = path.join(backendRoot, comb.prepared_pdb_path);
      const dockingPdbqtPath = path.join(backendRoot, comb.output_pdbqt);
      // Extract top ligand pose (first MODEL or all HETATM/ATOM if no MODEL)
      const pdbqtContent = fs.readFileSync(dockingPdbqtPath, 'utf8');
      let ligandPdbqt = '';
      const modelMatch = pdbqtContent.match(/MODEL[\s\S]*?ENDMDL/);
      if (modelMatch) {
        ligandPdbqt = modelMatch[0];
      } else {
        // fallback: all HETATM/ATOM lines after protein
        const lines = pdbqtContent.split(/\r?\n/);
        ligandPdbqt = lines.filter(l => l.startsWith('HETATM') || l.startsWith('ATOM')).join('\n');
      }
      // Write ligand pose to temp file
      const tmpDir = path.join(backendRoot, 'temp');
      if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
      const ligandPdbqtPath = path.join(tmpDir, `ligand_${combinationId}.pdbqt`);
      const ligandPdbPath = path.join(tmpDir, `ligand_${combinationId}.pdb`);
      fs.writeFileSync(ligandPdbqtPath, ligandPdbqt, 'utf8');
      // Convert ligand PDBQT to PDB using Open Babel
      try {
        execSync(`obabel "${ligandPdbqtPath}" -O "${ligandPdbPath}"`);
      } catch (e) {
        return res.status(500).json({ error: 'Open Babel conversion failed', details: e.message });
      }
      // Merge protein PDB and ligand PDB
      const proteinLines = fs.readFileSync(proteinPdbPath, 'utf8').split(/\r?\n/).filter(l => !/^END\s*$/.test(l));
      const ligandLines = fs.readFileSync(ligandPdbPath, 'utf8').split(/\r?\n/).filter(l => l.startsWith('HETATM'));
      const combinedLines = proteinLines.concat(ligandLines).concat(['END']);
      const combinedPdbPath = path.join(tmpDir, `combined_${combinationId}.pdb`);
      fs.writeFileSync(combinedPdbPath, combinedLines.join('\n'), 'utf8');
      // Stream the combined PDB file
      res.setHeader('Content-Type', 'chemical/x-pdb');
      res.setHeader('Content-Disposition', `attachment; filename=combined_${combinationId}.pdb`);
      const filestream = fs.createReadStream(combinedPdbPath);
      filestream.pipe(res);
    } catch (error) {
      console.error('Combined PDB error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Delete a job combination
  router.delete('/combination/:id', authenticateToken, async (req, res) => {
    try {
      const { id } = req.params;

      // Check if the combination exists and belongs to a job owned by the user
      const [rows] = await pool.execute(
        `SELECT jc.*, j.created_by
         FROM job_combinations jc
         JOIN jobs j ON jc.job_id = j.id
         WHERE jc.id = ? AND j.created_by = ?`,
        [id, req.user.id]
      );

      if (rows.length === 0) {
        return res.status(404).json({ error: 'Combination not found or not authorized' });
      }

      // Optionally: delete related docking_results and job_results
      await pool.execute(`DELETE FROM docking_results WHERE id = ?`, [id]);
      await pool.execute(`DELETE FROM job_results WHERE job_id = ? AND protein_id = ? AND ligand_id = ?`, [
        rows[0].job_id, rows[0].protein_id, rows[0].ligand_id
      ]);

      // Delete the combination
      await pool.execute(`DELETE FROM job_combinations WHERE id = ?`, [id]);

      res.json({ success: true });
    } catch (error) {
      console.error('Delete combination error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Delete a docking job and all related data
  router.delete('/:id', authenticateToken, async (req, res) => {
    try {
      const { id } = req.params;

      // Check if the job exists and belongs to the user
      const [jobs] = await pool.execute(
        'SELECT * FROM jobs WHERE id = ? AND created_by = ? AND job_type = "docking"',
        [id, req.user.id]
      );
      if (jobs.length === 0) {
        return res.status(404).json({ error: 'Docking job not found' });
      }

      // Delete all related data
      await pool.execute('DELETE FROM docking_results WHERE job_id = ?', [id]);
      await pool.execute('DELETE FROM job_results WHERE job_id = ?', [id]);
      await pool.execute('DELETE FROM job_combinations WHERE job_id = ?', [id]);
      await pool.execute('DELETE FROM jobs WHERE id = ?', [id]);

      res.json({ success: true });
    } catch (error) {
      console.error('Delete docking job error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
