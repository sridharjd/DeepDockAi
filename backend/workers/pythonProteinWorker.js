const { parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const path = require('path');

const { protein, preparation_settings } = workerData;

async function run() {
  try {
    // Correct path for MGLTools Python
    const pythonExecutable = "C:\\Program Files (x86)\\MGLTools-1.5.7\\python.exe";
    const scriptPath = path.join(__dirname, '..', 'python', 'protein_processor.py');
    
    console.log(`[Python Worker] Starting protein processing for ${protein.id}`);
    console.log(`[Python Worker] Using Python: ${pythonExecutable}`);
    console.log(`[Python Worker] Script: ${scriptPath}`);
    
    const pythonProcess = spawn(pythonExecutable, [scriptPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PYTHONPATH: process.env.PYTHONPATH || ''
      }
    });
    
    let stdout = '';
    let stderr = '';
    
    pythonProcess.stdout.on('data', (data) => { 
      const output = data.toString();
      console.log(`[Python Worker] stdout: ${output}`);
      stdout += output;
    });
    
    pythonProcess.stderr.on('data', (data) => { 
      const error = data.toString();
      console.error(`[Python Worker] stderr: ${error}`);
      stderr += error;
    });
    
    // Write input data to Python process stdin
    const inputData = JSON.stringify({ protein_data: protein, preparation_settings });
    console.log(`[Python Worker] Sending input data:`, inputData);
    pythonProcess.stdin.write(inputData);
    pythonProcess.stdin.end();
    
    pythonProcess.on('close', (code) => {
      console.log(`[Python Worker] Python process exited with code ${code}`);
      
      if (code !== 0) {
        console.error(`[Python Worker] Python process failed with code ${code}`);
        console.error(`[Python Worker] stderr: ${stderr}`);
        parentPort.postMessage({ 
          status: 'error', 
          error: `Python process failed with code ${code}: ${stderr}` 
        });
        return;
      }
      
      if (stderr) {
        console.warn(`[Python Worker] Python process completed with warnings: ${stderr}`);
      }
      
      try {
        const result = JSON.parse(stdout.trim());
        console.log(`[Python Worker] Successfully parsed result:`, result);
        parentPort.postMessage(result);
      } catch (e) {
        console.error(`[Python Worker] Failed to parse JSON output:`, e);
        console.error(`[Python Worker] Raw stdout:`, stdout);
        parentPort.postMessage({ 
          status: 'error', 
          error: `Invalid JSON from Python: ${e.message}. Output: ${stdout}` 
        });
      }
    });
    
    pythonProcess.on('error', (error) => {
      console.error(`[Python Worker] Failed to start Python process:`, error);
      parentPort.postMessage({ 
        status: 'error', 
        error: `Failed to start Python process: ${error.message}` 
      });
    });
    
  } catch (error) {
    console.error(`[Python Worker] Worker error:`, error);
    parentPort.postMessage({ 
      status: 'error', 
      error: error.message 
    });
  }
}

run(); 