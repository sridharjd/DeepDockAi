const { parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const { protein, preparation_settings } = workerData;


async function runPythonProcess(pythonExecutable, scriptPath, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(pythonExecutable, [scriptPath, ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 600000,
    });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (data) => { stdout += data.toString(); });
    proc.stderr.on('data', (data) => { stderr += data.toString(); });
    proc.on('close', (code) => {
      try {
        if (code !== 0) {
          console.error(`[pythonProteinWorker] Python process stderr:\n${stderr}`);
          console.error(`[pythonProteinWorker] Python process stdout:\n${stdout}`);
          throw new Error(`Python process exited with code ${code}: ${stderr}`);
        }
        resolve(stdout);
      } catch (err) {
        reject(err);
      }
    });
    proc.on('error', (err) => reject(err));
  });
}

async function run() {
  try {
    // Use system Python 3 for your own script
    const python3Executable = 'python';
    const proteinProcessorScript = path.join(__dirname, '..', 'python', 'protein_processor.py');
    const inputData = {
      protein_data: protein,
      preparation_settings: preparation_settings || {},
    };
    const args = [];
    const proc = spawn(python3Executable, [proteinProcessorScript, ...args], {
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 600000, // 10 minutes timeout
    });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (data) => { stdout += data.toString(); });
    proc.stderr.on('data', (data) => { stderr += data.toString(); });
    proc.stdin.write(JSON.stringify(inputData));
    proc.stdin.end();
    proc.on('close', (code) => {
      try {
      if (code !== 0) {
        console.error(`[Python Worker] stderr: ${stderr}`);
          console.error(`[Python Worker] stdout: ${stdout}`);
          throw new Error(`Python process failed with code ${code}: ${stderr}`);
        }
        let result;
        try {
          result = JSON.parse(stdout);
        } catch (e) {
          console.error(`[Python Worker] Failed to parse output: ${stdout}`);
          throw new Error('Failed to parse Python output: ' + stdout);
        }
        if (result.status !== 'success') {
          throw new Error(result.error || 'Protein preparation failed');
        }
        parentPort.postMessage({ 
          status: 'success',
          ...result
        });
      } catch (error) {
        console.error(`[Python Worker] Error: ${error.message}`);
        parentPort.postMessage({ 
          status: 'error', 
          error: error.message
        });
      }
    });
    proc.on('error', (err) => {
      console.error(`[Python Worker] Process error: ${err.message}`);
      parentPort.postMessage({ 
        status: 'error', 
        error: err.message
      });
    });

    // Handle timeout
    proc.on('timeout', () => {
      console.error(`[Python Worker] Process timed out after 10 minutes`);
      proc.kill('SIGKILL');
      parentPort.postMessage({ 
        status: 'error', 
        error: 'Protein preparation timed out after 10 minutes'
      });
    });
  } catch (error) {
    parentPort.postMessage({ 
      status: 'error', 
      error: error.message 
    });
  }
}

run(); 