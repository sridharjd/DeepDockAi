const express = require('express');
const { Worker } = require('worker_threads');
const path = require('path');
const authenticateToken = require('../middleware/auth');
const { pool } = require('../config/database');

const router = express.Router();

// Process proteins
router.post('/process', async (req, res) => {
    console.log('[Protein Processing] Starting protein processing request');
    console.log('[Protein Processing] Request body:', JSON.stringify(req.body, null, 2));
    
    const { protein_ids, preparation_settings } = req.body;
    
    if (!protein_ids || !Array.isArray(protein_ids) || protein_ids.length === 0) {
        console.error('[Protein Processing] Invalid protein_ids:', protein_ids);
        return res.status(400).json({ error: 'Invalid protein_ids' });
    }
    
    try {
        console.log('[Protein Processing] Fetching proteins from database:', protein_ids);
        const [proteins] = await pool.execute(
            `SELECT * FROM proteins WHERE id IN (${protein_ids.map(() => '?').join(',')})`,
            protein_ids
        );
        console.log('[Protein Processing] Found proteins:', proteins.length);
        
        if (proteins.length === 0) {
            console.error('[Protein Processing] No proteins found for IDs:', protein_ids);
            return res.status(404).json({ error: 'No proteins found' });
        }
        
        const summary = { total: proteins.length, successful: 0, failed: 0 };
        
        for (const protein of proteins) {
            console.log(`[Protein Processing] Processing protein ${protein.id}: ${protein.name}`);
            console.log('[Protein Processing] Protein data:', JSON.stringify(protein, null, 2));
            console.log('[Protein Processing] Preparation settings:', JSON.stringify(preparation_settings, null, 2));
            
            try {
                // Create worker
                console.log(`[Protein Processing] Creating worker for protein: ${protein.id}`);
                const worker = new Worker(path.join(__dirname, '../workers/pythonProteinWorker.js'), {
                    workerData: {
                        protein,
                        preparation_settings
                    }
                });
                
                // Handle worker messages
                worker.on('message', async (message) => {
                    console.log(`[Protein Processing] Worker message for protein ${protein.id}:`, message);
                    
                    const preparedPdbPath = message.prepared_files?.pdb || null;
                    const preparedPdbqtPath = message.prepared_files?.pdbqt || null;
                    const pythonWarnings = message.warnings || [];
                    const pythonErrors = message.errors || [];
                    let statusDetails = null;

                    if (message.status === 'success') {
                        statusDetails = { warnings: pythonWarnings };
                        try {
                            // Add this logging right before the update
                            console.log(`[Protein Processing] Attempting to update protein ${protein.id} with paths:`);
                            console.log(`[Protein Processing] PDB Path: ${preparedPdbPath}`);
                            console.log(`[Protein Processing] PDBQT Path: ${preparedPdbqtPath}`);

                            // Update protein in database
                            await pool.execute(
                                `UPDATE proteins 
                                 SET preparation_status = ?, 
                                     preparation_settings = ?,
                                     prepared_pdb_path = ?,
                                     prepared_pdbqt_path = ?,
                                     preparation_status_details = ?,
                                     updated_at = NOW()
                                 WHERE id = ?`,
                                [
                                    'completed',
                                    JSON.stringify(preparation_settings),
                                    preparedPdbPath,
                                    preparedPdbqtPath,
                                    JSON.stringify(statusDetails),
                                    protein.id
                                ]
                            );
                            
                            console.log(`[Protein Processing] Successfully processed protein ${protein.id}`);
                            summary.successful++;
                            
                        } catch (error) {
                            console.error(`[Protein Processing] Database update failed for protein ${protein.id}:`, error);
                            summary.failed++;
                            // If DB update fails, update protein status to failed in the DB as a final fallback
                            await pool.execute(
                                `UPDATE proteins 
                                 SET preparation_status = 'failed',
                                     preparation_status_details = ?,
                                     updated_at = NOW()
                                 WHERE id = ?`,
                                [JSON.stringify({ error: `DB update failed: ${error.message}` }), protein.id]
                            );
                        }
                    } else {
                        // Status is 'error' from Python script
                        statusDetails = { errors: pythonErrors.length > 0 ? pythonErrors : [message.error] };
                        console.error(`[Protein Processing] Failed to process protein ${protein.id}:`, message.error);
                        summary.failed++;
                        
                        // Update protein status to failed
                        await pool.execute(
                            `UPDATE proteins 
                            SET preparation_status = 'failed',
                                preparation_status_details = ?,
                                updated_at = NOW()
                            WHERE id = ?`,
                            [JSON.stringify(statusDetails), protein.id]
                        );
                    }
                });
                
                // Handle worker errors
                worker.on('error', async (error) => {
                    console.error(`[Protein Processing] Worker error for protein ${protein.id}:`, error);
                    summary.failed++;
                    
                    // Update protein status to failed
                    await pool.execute(
                        `UPDATE proteins 
                        SET preparation_status = 'failed',
                            preparation_status_details = ?,
                            updated_at = CURRENT_TIMESTAMP
                        WHERE id = ?`,
                        [JSON.stringify({ error: error.message }), protein.id]
                    );
                });
                
                // Handle worker exit
                worker.on('exit', (code) => {
                    console.log(`[Protein Processing] Worker exit for protein ${protein.id} with code:`, code);
                });
                
            } catch (error) {
                console.error(`[Protein Processing] Error processing protein ${protein.id}:`, error);
                summary.failed++;
                
                // Update protein status to failed
                await pool.execute(
                    `UPDATE proteins 
                    SET preparation_status = 'failed',
                        preparation_status_details = ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?`,
                    [JSON.stringify({ error: error.message }), protein.id]
                );
            }
        }
        
        console.log('[Protein Processing] Processing complete. Summary:', summary);
        res.json({ status: 'success', summary });
        
    } catch (error) {
        console.error('[Protein Processing] Error:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
