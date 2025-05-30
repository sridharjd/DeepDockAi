
const { parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const path = require('path');

const { protein, preparation_settings } = workerData;

async function run() {
  try {
    const pythonScript = path.join(__dirname, '../python/protein_processor.py');
    
    // Prepare arguments
    const proteinJson = JSON.stringify(protein);
    const settingsJson = JSON.stringify(preparation_settings);
    
    // Spawn Python process
    const pythonProcess = spawn('python3', [
      pythonScript,
      '--protein', proteinJson,
      '--settings', settingsJson
    ], {
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 600000 // 10 minutes timeout
    });

    let stdout = '';
    let stderr = '';

    pythonProcess.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    pythonProcess.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    pythonProcess.on('close', (code) => {
      try {
        if (code !== 0) {
          throw new Error(`Python process exited with code ${code}: ${stderr}`);
        }

        // Parse the JSON result from Python
        const result = JSON.parse(stdout.trim());
        
        parentPort.postMessage(result);
      } catch (error) {
        parentPort.postMessage({
          status: 'error',
          error: error.message,
          analysis: {},
          validation: { is_valid: false, errors: [error.message], warnings: [] }
        });
      }
    });

    pythonProcess.on('error', (error) => {
      parentPort.postMessage({
        status: 'error',
        error: `Failed to start Python process: ${error.message}`,
        analysis: {},
        validation: { is_valid: false, errors: [error.message], warnings: [] }
      });
    });

  } catch (error) {
    console.error('Python protein worker error:', error.message);
    parentPort.postMessage({
      status: 'error',
      error: error.message,
      analysis: {},
      validation: { is_valid: false, errors: [error.message], warnings: [] }
    });
  }
}

run();
