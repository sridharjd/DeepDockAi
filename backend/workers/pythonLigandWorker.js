const { parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const path = require('path');

const { ligand, preparation_settings, openBabelPath, pythonPath } = workerData;

// console.log('[obabelWorker] Received openBabelPath:', openBabelPath);

async function run() {
  try {
    const pythonExecutable = pythonPath || 'python3'; // Use passed pythonPath or fallback
    const pythonScript = path.join(__dirname, '../python/ligand_processor.py');
    
    // Prepare arguments
    const ligandJson = JSON.stringify(ligand);
    const settingsJson = JSON.stringify(preparation_settings);
    
    const args = [
      pythonScript,
      '--ligand', ligandJson,
      '--settings', settingsJson
    ];

    if (openBabelPath) {
      args.push('--openbabel-path', openBabelPath);
    }

    // Quote arguments that contain spaces or special characters for cmd.exe
    const quotedArgs = args.map(arg => {
      const strArg = String(arg);
      // Check if argument needs quoting (contains spaces, quotes, or backslashes)
      if (strArg.includes(' ') || strArg.includes('"') || strArg.includes('\\\\')) {
        // For Windows cmd.exe, escape internal double quotes by doubling them
        // Backslashes usually do not need extra escaping unless they precede a quote that needs escaping
        const escapedArg = strArg.replace(/"/g, '""'); // Double internal quotes
        return `"${escapedArg}"`; // Wrap the whole thing in quotes
      }
      return strArg;
    });
    
    const command = `"${pythonExecutable}" ${quotedArgs.join(' ')}`;

    console.log(`[pythonLigandWorker] Spawning Python process: ${command}`);
    const pythonProcess = spawn(command, { // Pass the full command string
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 300000, // 5 minutes timeout
      shell: true // Crucial for Windows to correctly interpret command with spaces/paths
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
          console.error(`[pythonLigandWorker] Python process stderr:\n${stderr}`);
          throw new Error(`Python process exited with code ${code}: ${stderr}`);
        }

        // Parse the JSON result from Python
        const result = JSON.parse(stdout.trim());
        
        parentPort.postMessage(result);
      } catch (error) {
        parentPort.postMessage({
          status: 'error',
          error: error.message,
          properties: {}
        });
      }
    });

    pythonProcess.on('error', (error) => {
      console.error(`[pythonLigandWorker] Error spawning Python process: ${error.message}`);
      parentPort.postMessage({
        status: 'error',
        error: `Failed to start Python process: ${error.message}`,
        properties: {}
      });
    });

  } catch (error) {
    console.error('[pythonLigandWorker] Unhandled error during worker execution:', error.message);
    parentPort.postMessage({
      status: 'error',
      error: error.message,
      properties: {}
    });
  }
}

run();
