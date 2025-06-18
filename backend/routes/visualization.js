const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const router = express.Router();
const auth = require('../middleware/auth');

/**
 * @route POST /api/visualization/ligand/:id
 * @desc Create 3D visualization for ligand
 * @access Private
 */
router.post('/ligand/:id', auth, async (req, res) => {
    try {
        const { id } = req.params;
        const { output_format = 'html' } = req.body;
        
        console.log(`[visualization] [DEBUG] Requested ligand visualization for id: ${id}`);
        // Validate output format
        const validFormats = ['html', 'png', 'jpg', 'svg'];
        if (!validFormats.includes(output_format)) {
            return res.status(400).json({ 
                error: 'Invalid output format. Supported formats: html, png, jpg, svg' 
            });
        }
        // Run Python visualizer
        const pythonScript = path.join(__dirname, '../python/molecular_visualizer.py');
        const args = ['--type', 'ligand', '--id', id, '--output', output_format];
        console.log(`[visualization] [DEBUG] Python script: ${pythonScript}`);
        console.log(`[visualization] [DEBUG] Python args: ${args.join(' ')}`);
        const pythonProcess = spawn('python', [pythonScript, ...args], {
            cwd: path.join(__dirname, '../python'),
            stdio: ['pipe', 'pipe', 'pipe']
        });
        let stdout = '';
        let stderr = '';
        pythonProcess.stdout.on('data', (data) => {
            stdout += data.toString();
        });
        pythonProcess.stderr.on('data', (data) => {
            stderr += data.toString();
        });
        pythonProcess.on('close', async (code) => {
            console.log(`[visualization] [DEBUG] Python process exited with code: ${code}`);
            console.log(`[visualization] [DEBUG] Python stdout: ${stdout}`);
            console.log(`[visualization] [DEBUG] Python stderr: ${stderr}`);
            if (code !== 0) {
                console.error(`[visualization] Python process failed with code ${code}`);
                console.error(`[visualization] stderr: ${stderr}`);
                return res.status(500).json({ 
                    error: 'Failed to create visualization',
                    details: stderr
                });
            }
            try {
                // Parse the JSON output from Python
                const lines = stdout.split('\n');
                let jsonOutput = null;
                for (const line of lines) {
                    if (line.trim().startsWith('{') && line.trim().endsWith('}')) {
                        try {
                            jsonOutput = JSON.parse(line.trim());
                            break;
                        } catch (e) {
                            // Continue looking for valid JSON
                        }
                    }
                }
                console.log(`[visualization] [DEBUG] Parsed JSON output:`, jsonOutput);
                if (!jsonOutput || !jsonOutput.success) {
                    return res.status(500).json({ 
                        error: 'Failed to generate visualization',
                        details: stdout
                    });
                }
                res.json({
                    success: true,
                    visualization_data: {
                        html_content: jsonOutput.html_content,
                        output_format: output_format,
                        metadata: jsonOutput.metadata,
                        molecule_data: jsonOutput.ligand_data
                    }
                });
            } catch (error) {
                console.error('[visualization] Error processing result:', error);
                res.status(500).json({ 
                    error: 'Failed to process visualization result',
                    details: stdout
                });
            }
        });
        pythonProcess.on('error', (error) => {
            console.error('[visualization] Failed to start Python process:', error);
            res.status(500).json({ 
                error: 'Failed to start visualization process' 
            });
        });
    } catch (error) {
        console.error('[visualization] Error:', error);
        res.status(500).json({ 
            error: 'Internal server error' 
        });
    }
});

/**
 * @route POST /api/visualization/protein/:id
 * @desc Create 3D visualization for protein
 * @access Private
 */
router.post('/protein/:id', auth, async (req, res) => {
    try {
        const { id } = req.params;
        const { output_format = 'html' } = req.body;
        
        console.log(`[visualization] Creating 3D visualization for protein ${id}`);
        
        // Validate output format
        const validFormats = ['html', 'png', 'jpg', 'svg'];
        if (!validFormats.includes(output_format)) {
            return res.status(400).json({ 
                error: 'Invalid output format. Supported formats: html, png, jpg, svg' 
            });
        }
        
        // Run Python visualizer
        const pythonScript = path.join(__dirname, '../python/molecular_visualizer.py');
        const args = ['--type', 'protein', '--id', id, '--output', output_format];
        
        // Pass pocket as env variable if present
        const env = { ...process.env };
        if (req.body.pocket) {
            env.POCKET_JSON = JSON.stringify(req.body.pocket);
        }
        
        const pythonProcess = spawn('python', [pythonScript, ...args], {
            cwd: path.join(__dirname, '../python'),
            stdio: ['pipe', 'pipe', 'pipe'],
            env
        });
        
        let stdout = '';
        let stderr = '';
        
        pythonProcess.stdout.on('data', (data) => {
            stdout += data.toString();
        });
        
        pythonProcess.stderr.on('data', (data) => {
            stderr += data.toString();
        });
        
        pythonProcess.on('close', async (code) => {
            if (code !== 0) {
                console.error(`[visualization] Python process failed with code ${code}`);
                console.error(`[visualization] stderr: ${stderr}`);
                return res.status(500).json({ 
                    error: 'Failed to create visualization',
                    details: stderr
                });
            }
            
            try {
                // Parse the JSON output from Python
                const lines = stdout.split('\n');
                let jsonOutput = null;
                
                for (const line of lines) {
                    if (line.trim().startsWith('{') && line.trim().endsWith('}')) {
                        try {
                            jsonOutput = JSON.parse(line.trim());
                            break;
                        } catch (e) {
                            // Continue looking for valid JSON
                        }
                    }
                }
                
                if (!jsonOutput || !jsonOutput.success) {
                    return res.status(500).json({ 
                        error: 'Failed to generate visualization',
                        details: stdout
                    });
                }
                
                res.json({
                    success: true,
                    visualization_data: {
                        html_content: jsonOutput.html_content,
                        output_format: output_format,
                        metadata: jsonOutput.metadata,
                        molecule_data: jsonOutput.protein_data
                    }
                });
                
            } catch (error) {
                console.error('[visualization] Error processing result:', error);
                res.status(500).json({ 
                    error: 'Failed to process visualization result',
                    details: stdout
                });
            }
        });
        
        pythonProcess.on('error', (error) => {
            console.error('[visualization] Failed to start Python process:', error);
            res.status(500).json({ 
                error: 'Failed to start visualization process' 
            });
        });
        
    } catch (error) {
        console.error('[visualization] Error:', error);
        res.status(500).json({ 
            error: 'Internal server error' 
        });
    }
});

module.exports = router; 