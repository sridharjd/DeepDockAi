const { parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const path = require('path');

console.log('[DEBUG] PythonProteinWorker started with data:', {
  proteinId: workerData.protein.id,
  proteinName: workerData.protein.name,
  preparationSettings: workerData.preparation_settings
});

// --- MODIFICATION START ---
// Get the Python executable path from the .env file
const pythonExecutable = process.env.PYTHON_EXE_310;

// Validate that the environment variable is set
if (!pythonExecutable) {
    // Post an error message back to the main thread and exit.
    parentPort.postMessage({
        status: 'error',
        error: 'Server configuration error: PYTHON_EXECUTABLE_PATH is not defined in the .env file.'
    });
    // Exit the worker thread immediately if the path is not configured.
    return; 
}
console.log('[DEBUG] Using Python executable:', pythonExecutable);
// --- MODIFICATION END ---


// Run the protein processor
const pythonScript = path.join(__dirname, '../python/protein_processor.py');
const inputData = {
  protein_data: workerData.protein,
  preparation_settings: workerData.preparation_settings
};

console.log('[DEBUG] Running Python script:', pythonScript);
console.log('[DEBUG] Input data for Python:', JSON.stringify(inputData, null, 2));

const pythonProcess = spawn(pythonExecutable, [pythonScript], {
  stdio: ['pipe', 'pipe', 'pipe']
});

let stdout = '';
let stderr = '';

pythonProcess.stdout.on('data', (data) => {
  stdout += data.toString();
  console.log('[DEBUG] Python stdout:', data.toString());
});

pythonProcess.stderr.on('data', (data) => {
  stderr += data.toString();
  console.log('[DEBUG] Python stderr:', data.toString());
});

pythonProcess.on('close', (code) => {
  console.log('[DEBUG] Python process exited with code:', code);
  console.log('[DEBUG] Final Python stdout:', stdout);
  console.log('[DEBUG] Final Python stderr:', stderr);
  
  try {
    const result = JSON.parse(stdout);
    console.log('[DEBUG] Parsed Python result:', result);
    parentPort.postMessage(result);
  } catch (error) {
    console.error('[DEBUG] Failed to parse Python output:', error);
    parentPort.postMessage({
      status: 'error',
      error: `Failed to parse Python output: ${error.message}. Stdout: ${stdout}. Stderr: ${stderr}`
    });
  }
});

pythonProcess.on('error', (error) => {
  console.error('[DEBUG] Python process error:', error);
  parentPort.postMessage({
    status: 'error',
    error: `Python process error: ${error.message}`
  });
});

pythonProcess.stdin.write(JSON.stringify(inputData));
pythonProcess.stdin.end();
