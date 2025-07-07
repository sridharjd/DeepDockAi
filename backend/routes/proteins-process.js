const express = require('express');

const { Worker } = require('worker_threads');
const path = require('path');
const authenticateToken = require('../middleware/auth');
const { pool } = require('../config/database');

const router = express.Router();

router.post('/process', authenticateToken, async (req, res) => {
  const { protein_ids, preparation_settings } = req.body;
  if (!protein_ids || !Array.isArray(protein_ids) || protein_ids.length === 0) {
    return res.status(400).json({ error: 'Invalid protein_ids' });
  }
  try {
    const [proteins] = await pool.execute(
      `SELECT * FROM proteins WHERE id IN (${protein_ids.map(() => '?').join(',')})`,
      protein_ids
    );
    if (proteins.length === 0) {
      return res.status(404).json({ error: 'No proteins found' });
    }
    const summary = { total: proteins.length, successful: 0, failed: 0 };
    await Promise.all(proteins.map(protein => new Promise((resolve) => {
      const worker = new Worker(path.join(__dirname, '../workers/pythonProteinWorker.js'), {
        workerData: { protein, preparation_settings }
      });
      worker.on('message', async (message) => {
        if (message.status === 'success') {
          try {
            // Extract file paths from the new response format
            const preparedPdbPath = message.prepared_files?.pdb || null;
            const preparedPdbqtPath = message.prepared_files?.pdbqt || null;
            const p2rankOutputPath = message.p2rank_output_path || null;
            const pocketsData = message.pockets || [];
            const p2rankStatus = message.p2rank_status || 'completed';
            const p2rankErrorMessage = message.p2rank_error_message || null;
            const p2rankCompletedAt = message.p2rank_completed_at ? new Date(message.p2rank_completed_at) : null;
            const p2rankSettings = message.p2rank_settings || {};
            const p2rankPocketCount = message.p2rank_pocket_count || 0;
            const p2rankMeanScore = message.p2rank_mean_score || null;

            // Update protein in database with all the new fields
            await pool.execute(
              `UPDATE proteins 
               SET preparation_status = ?,
                   prepared_pdb_path = ?,
                   prepared_pdbqt_path = ?,
                   p2rank_output_path = ?,
                   p2rank_status = ?,
                   p2rank_error_message = ?,
                   p2rank_completed_at = ?,
                   p2rank_settings = ?,
                   pockets = ?,
                   p2rank_pocket_count = ?,
                   p2rank_mean_score = ?,
                   updated_at = NOW()
               WHERE id = ?`,
              [
                'completed',
                preparedPdbPath,
                preparedPdbqtPath,
                p2rankOutputPath,
                p2rankStatus,
                p2rankErrorMessage,
                p2rankCompletedAt,
                JSON.stringify(p2rankSettings),
                JSON.stringify(pocketsData),
                p2rankPocketCount,
                p2rankMeanScore,
                protein.id
              ]
            );
            
            console.log(`Successfully processed protein ${protein.id}`);
            summary.successful++;
            
          } catch (error) {
            console.error(`Database update failed for protein ${protein.id}:`, error);
            summary.failed++;
            // Update protein status to failed
            await pool.execute(
              `UPDATE proteins 
               SET preparation_status = 'failed',
                   updated_at = NOW()
               WHERE id = ?`,
              [protein.id]
            );
          }
        } else {
          // Status is 'error' from Python script
          console.error(`Failed to process protein ${protein.id}:`, message.error);
          summary.failed++;
          
          // Update protein status to failed
          await pool.execute(
            `UPDATE proteins 
             SET preparation_status = 'failed',
                 updated_at = NOW()
             WHERE id = ?`,
            [protein.id]
          );
        }
        resolve();
      });
      worker.on('error', async (error) => {
        console.error(`Worker error for protein ${protein.id}:`, error);
        summary.failed++;
        
        // Update protein status to failed
        await pool.execute(
          `UPDATE proteins 
           SET preparation_status = 'failed',
               updated_at = NOW()
           WHERE id = ?`,
          [protein.id]
        );
        resolve();
      });
    })));
    res.json({ status: 'success', summary });
  } catch (error) {
    console.error('Protein processing error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router; 