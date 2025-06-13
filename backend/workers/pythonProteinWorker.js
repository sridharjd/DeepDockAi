const { parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const path = require('path');

const { protein, preparation_settings } = workerData;

async function run() {
  console.log('[Python Worker] Starting protein processing');
  console.log('[Python Worker] Protein data:', JSON.stringify(protein, null, 2));
  console.log('[Python Worker] Preparation settings:', JSON.stringify(preparation_settings, null, 2));

  try {
    const pythonScript = path.join(__dirname, '../python/protein_processor.py');
    console.log('[Python Worker] Python script path:', pythonScript);
    
    // Ensure pocket detection is enabled
    const settings = {
      ...preparation_settings,
      detect_pockets: true
    };
    
    // Prepare input data
    const inputData = {
      protein_data: protein,
      preparation_settings: settings
    };
    
    console.log('[Python Worker] Spawning Python process');
    // Spawn Python process
    const pythonProcess = spawn('C:\\Users\\mukes\\miniconda3\\envs\\openbabel_env\\python.exe', [
      pythonScript
    ], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        CONDA_PREFIX: 'C:\\Users\\mukes\\miniconda3\\envs\\openbabel_env'
      }
    });

    let stdout = '';
    let stderr = '';

    pythonProcess.stdout.on('data', (data) => {
      const output = data.toString();
      console.log('[Python Worker] Python stdout:', output);
      stdout += output;
    });

    pythonProcess.stderr.on('data', (data) => {
      const error = data.toString();
      console.error('[Python Worker] Python stderr:', error);
      stderr += error;
    });

    // Write input data to Python process stdin
    pythonProcess.stdin.write(JSON.stringify(inputData));
    pythonProcess.stdin.end();

    pythonProcess.on('close', (code) => {
      console.log(`[Python Worker] Python process exited with code ${code}`);
      try {
        if (code !== 0) {
          console.error('[Python Worker] Python process failed:', stderr);
          throw new Error(`Python process exited with code ${code}: ${stderr}`);
        }

        // Parse the JSON result from Python
        console.log('[Python Worker] Parsing Python output');
        const result = JSON.parse(stdout.trim());
        console.log('[Python Worker] Processing result:', result);
        
        // Validate pocket detection results
        if (result.status === 'success' && (!result.pockets || result.pockets.length === 0)) {
          throw new Error('Pocket detection failed: No pockets detected');
        }
        
        parentPort.postMessage(result);
      } catch (error) {
        console.error('[Python Worker] Error processing Python output:', error);
        parentPort.postMessage({
          status: 'error',
          error: error.message,
          analysis: {},
          validation: { is_valid: false, errors: [error.message], warnings: [] }
        });
      }
    });

    pythonProcess.on('error', (error) => {
      console.error('[Python Worker] Failed to start Python process:', error);
      parentPort.postMessage({
        status: 'error',
        error: `Failed to start Python process: ${error.message}`,
        analysis: {},
        validation: { is_valid: false, errors: [error.message], warnings: [] }
      });
    });

  } catch (error) {
    console.error('[Python Worker] Worker error:', error);
    parentPort.postMessage({
      status: 'error',
      error: error.message,
      analysis: {},
      validation: { is_valid: false, errors: [error.message], warnings: [] }
    });
  }
}

run();
