// const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
// const { execSync } = require('child_process');
// const path = require('path');
// const fs = require('fs');
// const os = require('os');
// const { v4: uuidv4 } = require('uuid');
// const { spawn } = require('child_process');

// // Combined PDB for visualization is now generated on-demand in the /docking/combined-pdb/:combinationId route.
// // No changes needed in this worker for combined PDB visualization.

// if (isMainThread) {
//   throw new Error('This file should only be run as a Worker thread');
// }

// // New base temp directory for docking jobs
// const dockingTempBase = path.join(__dirname, '../docking_temp');
// if (!fs.existsSync(dockingTempBase)) {
//   fs.mkdirSync(dockingTempBase, { recursive: true });
// }

// function logProgress(step, progress, message) {
//   console.log(`[${step}] ${progress}% - ${message}`);
//   parentPort.postMessage({
//     type: 'progress',
//     step,
//     progress,
//     message
//   });
// }

// // Add debug logging to each step
// function debugLog(message, ...args) {
//   console.log(`[dockingWorker][DEBUG] ${message}`, ...args);
// }

// function runVinaAndHandle(
//   vinaCommand,
//   cwd,
//   logFilePath,
//   outputFilePath,
//   protein,
//   ligand,
//   combinationId,
//   pocketId
// ) {
//   return new Promise((resolve) => {
//     const { parentPort } = require('worker_threads');
//     const { spawn } = require('child_process');
//     const fs = require('fs');

//     let vinaStdout = '';
//     let vinaStderr = '';
//     const vinaProcess = spawn(vinaCommand[0], vinaCommand.slice(1), { cwd });
//     vinaProcess.stdout.on('data', (data) => { vinaStdout += data.toString(); });
//     vinaProcess.stderr.on('data', (data) => { vinaStderr += data.toString(); });

//     vinaProcess.on('close', (code) => {
//       console.log('[dockingWorker][DEBUG] Vina process exited with code:', code);
//       console.log('[dockingWorker][DEBUG] Vina stdout:', vinaStdout);
//       console.log('[dockingWorker][DEBUG] Vina stderr:', vinaStderr);

//       let logContent = '';
//       try {
//         logContent = fs.readFileSync(logFilePath, 'utf8');
//         debugLog('Vina log contents:', logContent);
//       } catch (e) {
//         console.log('[dockingWorker][DEBUG] Failed to read log file:', e.message);
//       }
//       // Improved regex: match lines with optional leading whitespace, 3+ columns of numbers
//       const poseLines = [];
//       const logLines = logContent.split('\n');
//       for (const line of logLines) {
//         // Match lines like: '   1         -3.8      0.000      0.000'
//         const match = line.match(/^\s*\d+\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/);
//         if (match) {
//           poseLines.push(match);
//         }
//       }
//       const poses = poseLines.map((match, idx) => ({
//         rank: idx + 1,
//         binding_affinity: parseFloat(match[1]),
//         rmsd_lb: parseFloat(match[2]),
//         rmsd_ub: parseFloat(match[3]),
//         pose_file_path: outputFilePath,
//         protein_id: protein.id,
//         ligand_id: ligand.id,
//         pocket_id: pocketId
//       }));
//       const bindingAffinity = poses.length > 0 ? poses[0].binding_affinity : null;
//       debugLog('Parsed poses:', poses);
//       debugLog('Parsed binding affinity:', bindingAffinity);
//       parentPort.postMessage({
//         type: 'progress',
//         combinationId,
//         progress: 100,
//         step: 'completed',
//         message: `Docking completed for ${protein.name}${pocketId ? ` (pocket ${pocketId})` : ''} and ${ligand.name}`,
//         binding_affinity: bindingAffinity,
//         poses: poses,
//         pocket_id: pocketId
//       });

//       // Clean up output/log files for this run
//       try { fs.unlinkSync(logFilePath); } catch (e) { console.log('[dockingWorker][DEBUG] Failed to delete logFilePath:', e.message); }
//       // Do NOT delete outputFilePath so it remains for visualization
//       // try { fs.unlinkSync(outputFilePath); } catch (e) { console.log('[dockingWorker][DEBUG] Failed to delete outputFilePath:', e.message); }

//       // Create combined PDBQT: prepared protein + top pose ligand
//       let combinedFilePath = null;
//       let combinedPdbPath = null;
//       try {
//         const proteinContent = fs.readFileSync(protein.prepared_pdbqt_path, 'utf8');
//         const ligandContent = fs.readFileSync(outputFilePath, 'utf8');
//         const modelMatch = ligandContent.match(/(MODEL[\s\S]*?ENDMDL)/);
//         const topPose = modelMatch ? modelMatch[1] : ligandContent;
//         // Only keep HETATM/ATOM/TER/END lines for ligand
//         const ligandLines = topPose.split(/\r?\n/).filter(line => /^(HETATM|ATOM|TER|END)/.test(line));
//         // Remove END from protein if present (to avoid duplicate END)
//         const proteinLines = proteinContent.split(/\r?\n/).filter(line => !/^END\s*$/.test(line));
//         // Combine protein and ligand
//         const combinedContent = proteinLines.concat(ligandLines).join('\n') + '\nEND\n';
//         const combinedFileName = `combined_complex_${combinationId}${pocketId ? `_${pocketId}` : ''}.pdbqt`;
//         combinedFilePath = path.join(path.dirname(outputFilePath), combinedFileName);
//         fs.writeFileSync(combinedFilePath, combinedContent, { mode: 0o666 });
//         debugLog('Combined protein + ligand (single model) written to:', combinedFilePath);

//         // --- Create combined PDB for visualization ---
//         // Derive prepared protein PDB path from PDBQT path
//         let preparedPdbPath = protein.prepared_pdbqt_path
//           .replace(/\\/g, '/')
//           .replace('/pdbqt/', '/pdb/')
//           .replace('_prepared.pdbqt', '_prepared.pdb');
//         if (!fs.existsSync(preparedPdbPath)) {
//           // Try absolute path if not found
//           preparedPdbPath = path.join(path.dirname(path.dirname(protein.prepared_pdbqt_path)), 'pdb', path.basename(protein.prepared_pdbqt_path).replace('_prepared.pdbqt', '_prepared.pdb'));
//         }
//         if (fs.existsSync(preparedPdbPath)) {
//           // Write ligand pose to temp file
//           const tmpDir = path.join(path.dirname(outputFilePath), 'tmp');
//           if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
//           const ligandPdbqtPath = path.join(tmpDir, `ligand_${combinationId}.pdbqt`);
//           const ligandPdbPath = path.join(tmpDir, `ligand_${combinationId}.pdb`);
//           fs.writeFileSync(ligandPdbqtPath, ligandLines.join('\n'), 'utf8');
//           // Convert ligand PDBQT to PDB using Open Babel
//           try {
//             execSync(`obabel "${ligandPdbqtPath}" -O "${ligandPdbPath}"`);
//             // Merge protein PDB and ligand PDB
//             const proteinPdbLines = fs.readFileSync(preparedPdbPath, 'utf8').split(/\r?\n/).filter(l => !/^END\s*$/.test(l));
//             const ligandPdbLines = fs.readFileSync(ligandPdbPath, 'utf8').split(/\r?\n/).filter(l => l.startsWith('HETATM'));
//             const combinedPdbLines = proteinPdbLines.concat(ligandPdbLines).concat(['END']);
//             combinedPdbPath = path.join(path.dirname(outputFilePath), `combined_complex_${combinationId}${pocketId ? `_${pocketId}` : ''}.pdb`);
//             fs.writeFileSync(combinedPdbPath, combinedPdbLines.join('\n'), 'utf8');
//             debugLog('Combined protein + ligand (PDB) written to:', combinedPdbPath);
//           } catch (e) {
//             debugLog('Open Babel conversion or PDB merge failed:', e.message);
//           }
//         } else {
//           debugLog('Prepared protein PDB not found for combined PDB creation:', preparedPdbPath);
//         }
//       } catch (e) {
//         console.error('[dockingWorker][DEBUG] Failed to create combined complex file:', e.message);
//       }
//       // Send output_pdbqt as the combined file (relative to backend root)
//       let relCombinedPath = null;
//       if (combinedFilePath) {
//         relCombinedPath = path.relative(process.cwd(), combinedFilePath).replace(/\\/g, '/');
//       }
//       parentPort.postMessage({
//         type: 'progress',
//         combinationId,
//         progress: 100,
//         step: 'completed',
//         message: `Docking completed for ${protein.name}${pocketId ? ` (pocket ${pocketId})` : ''} and ${ligand.name}`,
//         binding_affinity: bindingAffinity,
//         poses: poses,
//         pocket_id: pocketId,
//         output_pdbqt: relCombinedPath
//       });
//       resolve();
//     });
//   });
// }

// async function runDocking(jobId, combinations, docking_settings) {
//   try {
//     const resultsDir = path.join(process.cwd(), 'docking_results', jobId);
//     fs.mkdirSync(resultsDir, { recursive: true });

//     const jobTempDir = path.join(process.cwd(), 'docking_temp', jobId);
//     if (!fs.existsSync(jobTempDir)) {
//       fs.mkdirSync(jobTempDir, { recursive: true });
//     }

//     const dockingPromises = combinations.map(async (combination) => {
//       const {
//         id: combinationId,
//         protein_id, protein_name, protein_pdbqt_path, protein_pockets,
//         ligand_id, ligand_name, ligand_pdbqt_path,
//         pocket_id
//       } = combination;

//       try {
//         parentPort.postMessage({
//           type: 'progress',
//           combinationId,
//           progress: 0,
//           step: 'starting',
//           message: `Starting docking for ${protein_name} and ${ligand_name}`
//         });

//         if (!protein_pdbqt_path || !fs.existsSync(protein_pdbqt_path)) {
//           throw new Error(`Protein PDBQT file not found: ${protein_pdbqt_path}`);
//         }
//         if (!ligand_pdbqt_path || !fs.existsSync(ligand_pdbqt_path)) {
//           throw new Error(`Ligand PDBQT file not found: ${ligand_pdbqt_path}`);
//         }
        
//         const runTempDir = path.join(jobTempDir, `run_${combinationId}`);
//         fs.mkdirSync(runTempDir, { recursive: true });
        
//         let pocket = null;
//         if (pocket_id) {
//             const pockets = typeof protein_pockets === 'string' ? JSON.parse(protein_pockets) : protein_pockets;
//             pocket = pockets.find(p => p.id && p.id.trim() === pocket_id.trim());
//             if (!pocket) {
//                 throw new Error(
//                 `Pocket with ID "${pocket_id}" not found for protein ${protein_name}. Available: ${pockets.map(p => p.id).join(', ')}`
//                 );
//             }
//             if (!pocket.center || !pocket.size) {
//                 throw new Error(
//                 `Pocket "${pocket_id}" for protein ${protein_name} is missing center or size. Pocket: ${JSON.stringify(pocket)}`
//                 );
//             }
//         }

//         const proteinInputPath = path.join(runTempDir, 'protein.pdbqt');
//         const ligandInputPath = path.join(runTempDir, 'ligand.pdbqt');
//         const logFilePath = path.join(runTempDir, 'docking_log.txt');
//         const outputFilePath = path.join(resultsDir, `docked_${combinationId}${pocket_id ? `_pocket${pocket_id}`: '_global'}.pdbqt`);
        
//         fs.copyFileSync(protein_pdbqt_path, proteinInputPath);
//         fs.copyFileSync(ligand_pdbqt_path, ligandInputPath);

//         const gridSettings = pocket ? pocket : {
//             center: docking_settings.center || { x: 0, y: 0, z: 0 },
//             size: docking_settings.size || { x: 20, y: 20, z: 20 },
//         };

//         const vinaCommand = [
//           'vina',
//           '--receptor', proteinInputPath,
//           '--ligand', ligandInputPath,
//           '--out', outputFilePath,
//           '--log', logFilePath,
//           '--center_x', gridSettings.center.x,
//           '--center_y', gridSettings.center.y,
//           '--center_z', gridSettings.center.z,
//           '--size_x', gridSettings.size.x,
//           '--size_y', gridSettings.size.y,
//           '--size_z', gridSettings.size.z,
//           '--exhaustiveness', docking_settings.exhaustiveness || 8,
//           '--num_modes', docking_settings.num_modes || 9
//         ];
        
//         debugLog('Vina command:', vinaCommand.join(' '));
        
//         await runVinaAndHandle(
//           vinaCommand,
//           runTempDir,
//           logFilePath,
//           outputFilePath,
//           { id: protein_id, name: protein_name, prepared_pdbqt_path: protein_pdbqt_path },
//           { id: ligand_id, name: ligand_name },
//           combinationId,
//           pocket_id
//         );

//         fs.rmSync(runTempDir, { recursive: true, force: true });
//       } catch (error) {
//         console.error(`[dockingWorker] Combination ${combinationId} failed:`, error);
//         parentPort.postMessage({
//             type: 'progress', // Use progress type to update combination status
//             combinationId,
//             progress: 100,
//             status: 'failed',
//             step: 'failed',
//             message: `Docking failed for ${protein_name} and ${ligand_name}: ${error.message}`,
//             error_message: error.message
//         });
//       }
//     });

//     await Promise.all(dockingPromises);

//     parentPort.postMessage({ status: 'success', message: 'All docking combinations processed.' });
//   } catch (error) {
//     console.error('[dockingWorker] Docking failed:', error);
//     parentPort.postMessage({ status: 'error', message: error.message });
//   }
// }

// const { jobId, combinations, docking_settings } = workerData;
// runDocking(jobId, combinations, docking_settings);


const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

if (isMainThread) {
  throw new Error('This file should only be run as a Worker thread');
}

// Get executable paths from environment variables
const vinaPath = process.env.VINA_PATH;
const obabelPath = process.env.OBABEL_PATH;

// Validate that the environment variables are set
if (!vinaPath || !fs.existsSync(vinaPath)) {
  throw new Error('Server configuration error: VINA_PATH is not defined or invalid in the .env file.');
}
if (!obabelPath || !fs.existsSync(obabelPath)) {
  throw new Error('Server configuration error: OBABEL_PATH is not defined or invalid in the .env file.');
}

const dockingTempBase = path.join(__dirname, '../docking_temp');
if (!fs.existsSync(dockingTempBase)) {
  fs.mkdirSync(dockingTempBase, { recursive: true });
}

function logProgress(step, progress, message) {
  console.log(`[${step}] ${progress}% - ${message}`);
  parentPort.postMessage({ type: 'progress', step, progress, message });
}

function debugLog(message, ...args) {
  console.log(`[dockingWorker][DEBUG] ${message}`, ...args);
}

function sanitize(value) {
  return value === undefined ? null : value;
}

function runVinaAndHandle(vinaCommand, cwd, logFilePath, outputFilePath, protein, ligand, combinationId, pocketId) {
  return new Promise((resolve) => {
    let vinaStdout = '';
    let vinaStderr = '';

    const vinaShellCommand = vinaCommand.map(arg => /[\s"]/.test(arg) ? `"${arg}"` : arg).join(' ');

    const vinaProcess = spawn(vinaShellCommand, { cwd, stdio: 'pipe', shell: true });

    vinaProcess.on('error', (err) => {
      parentPort.postMessage({
        type: 'progress',
        combinationId,
        progress: 100,
        step: 'failed',
        message: `Failed to start docking: ${err.message}`,
        error_message: err.message
      });
      resolve();
    });

    vinaProcess.stdout.on('data', (data) => { vinaStdout += data.toString(); });
    vinaProcess.stderr.on('data', (data) => { vinaStderr += data.toString(); });

    const timeout = setTimeout(() => {
      if (vinaProcess.exitCode === null) {
        vinaProcess.kill('SIGTERM');
        parentPort.postMessage({
          type: 'progress',
          combinationId,
          progress: 100,
          step: 'failed',
          message: `Docking timed out for ${protein.name} and ${ligand.name}`,
          error_message: 'Vina timeout'
        });
      }
    }, 120000);

    vinaProcess.on('close', (code) => {
      clearTimeout(timeout);
      console.log('[dockingWorker][DEBUG] Vina exited with code:', code);
      console.log('[dockingWorker][DEBUG] Vina stdout:', vinaStdout);
      console.log('[dockingWorker][DEBUG] Vina stderr:', vinaStderr);

      let logContent = '';
      try { logContent = fs.readFileSync(logFilePath, 'utf8'); } catch (e) { debugLog('Failed to read log:', e.message); }

      // Parse poses from log content with proper protein_id and ligand_id
      const poseLines = logContent.split(/\r?\n/).map(line => line.match(/^\s*\d+\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/)).filter(Boolean);
      const poses = poseLines.map((match, index) => ({
        rank: index + 1,
        binding_affinity: parseFloat(match[1]),
        rmsd_lb: parseFloat(match[2]),
        rmsd_ub: parseFloat(match[3]),
        pose_file_path: outputFilePath,
        protein_id: protein.id, // Make sure this is set
        ligand_id: ligand.id,   // Make sure this is set
        pocket_id: pocketId
      }));
      
      const bindingAffinity = poses.length > 0 ? poses[0].binding_affinity : null;
      
      debugLog('Parsed poses:', poses);
      debugLog('Parsed binding affinity:', bindingAffinity);
      
      try { fs.unlinkSync(logFilePath); } catch (_) {}

      let combinedFilePath = null;
      try {
        const proteinContent = fs.readFileSync(protein.prepared_pdbqt_path, 'utf8');
        const ligandContent = fs.readFileSync(outputFilePath, 'utf8');
        const topPose = (ligandContent.match(/(MODEL[\s\S]*?ENDMDL)/) || [ligandContent])[0];
        const ligandLines = topPose.split(/\r?\n/).filter(l => /^(HETATM|ATOM|TER|END)/.test(l));
        const proteinLines = proteinContent.split(/\r?\n/).filter(l => /^(ATOM|HETATM|TER|END)/.test(l));
        combinedFilePath = path.join(path.dirname(outputFilePath), `combined_${path.basename(outputFilePath, '.pdbqt')}.pdbqt`);
        fs.writeFileSync(combinedFilePath, [...proteinLines, ...ligandLines].join('\n'), 'utf8');
      } catch (e) { debugLog('PDBQT merge failed:', e.message); }

      const relCombinedPath = combinedFilePath ? path.relative(process.cwd(), combinedFilePath).replace(/\\/g, '/') : null;

      parentPort.postMessage({
        type: 'progress',
        combinationId,
        progress: 100,
        step: 'completed',
        message: `Docking completed for ${protein.name}${pocketId ? ` (pocket ${pocketId})` : ''} and ${ligand.name}`,
        binding_affinity: sanitize(bindingAffinity),
        poses: sanitize(poses),
        pocket_id: sanitize(pocketId),
        output_pdbqt: sanitize(relCombinedPath)
      });

      resolve();
    });
  });
}

async function runDocking(jobId, combinations, docking_settings) {
  try {
    const resultsDir = path.join(process.cwd(), 'docking_results', jobId);
    if (!fs.existsSync(resultsDir)) fs.mkdirSync(resultsDir, { recursive: true });

    const dockingPromises = combinations.map(async (combination) => {
      const {
        id: combinationId, protein_id, protein_name, protein_pdbqt_path,
        ligand_id, ligand_name, ligand_pdbqt_path, gridSettings, pocket_id
      } = combination;

      const safeGridSettings = gridSettings || {
        center: { x: 0, y: 0, z: 0 }, size: { x: 20, y: 20, z: 20 }
      };

      if (!safeGridSettings.center || !safeGridSettings.size) {
        parentPort.postMessage({
          type: 'progress',
          combinationId,
          progress: 100,
          step: 'failed',
          message: `Invalid gridSettings for ${protein_name} and ${ligand_name}`,
          error_message: 'Invalid grid settings'
        });
        return;
      }

      const runTempDir = path.join(dockingTempBase, `docking_${combinationId}`);
      if (!fs.existsSync(runTempDir)) fs.mkdirSync(runTempDir, { recursive: true });

      const logFilePath = path.join(runTempDir, 'vina_log.txt');
      const outputFilePath = path.join(runTempDir, `${ligand_name}_docked.pdbqt`);

      try {
        const vinaCommand = [
          vinaPath,
          '--receptor', path.resolve(protein_pdbqt_path).replace(/\\/g, '/'),
          '--ligand', path.resolve(ligand_pdbqt_path).replace(/\\/g, '/'),
          '--out', path.resolve(outputFilePath).replace(/\\/g, '/'),
          '--log', path.resolve(logFilePath).replace(/\\/g, '/'),
          '--center_x', safeGridSettings.center.x,
          '--center_y', safeGridSettings.center.y,
          '--center_z', safeGridSettings.center.z,
          '--size_x', safeGridSettings.size.x,
          '--size_y', safeGridSettings.size.y,
          '--size_z', safeGridSettings.size.z,
          '--exhaustiveness', docking_settings.exhaustiveness || 8,
          '--num_modes', docking_settings.num_modes || 9
        ];

        await runVinaAndHandle(vinaCommand, runTempDir, logFilePath, outputFilePath, {
          id: protein_id, name: protein_name,
          prepared_pdbqt_path: path.resolve(protein_pdbqt_path).replace(/\\/g, '/')
        }, {
          id: ligand_id, name: ligand_name
        }, combinationId, pocket_id);

      } catch (error) {
        parentPort.postMessage({
          type: 'progress',
          combinationId,
          progress: 100,
          step: 'failed',
          message: `Docking failed for ${protein_name} and ${ligand_name}: ${error.message}`,
          error_message: error.message
        });
      } finally {
        if (fs.existsSync(runTempDir)) {
          fs.rmSync(runTempDir, { recursive: true, force: true });
        }
      }
    });

    await Promise.all(dockingPromises);
    parentPort.postMessage({ status: 'success', message: 'All docking combinations processed.' });

  } catch (error) {
    parentPort.postMessage({ status: 'error', message: error.message });
  }
}

const { jobId, combinations, docking_settings } = workerData;
runDocking(jobId, combinations, docking_settings);