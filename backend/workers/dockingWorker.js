const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const os = require('os');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

if (isMainThread) {
  throw new Error('This file should only be run as a Worker thread');
}

function logProgress(step, progress, message) {
  console.log(`[${step}] ${progress}% - ${message}`);
  parentPort.postMessage({
    type: 'progress',
    step,
    progress,
    message
  });
}

async function runCommand(command, args, input = null) {
  return new Promise((resolve, reject) => {
    console.log(`Running command: ${command} ${args.join(' ')}`);
    const process = spawn(command, args);
    
    let stdout = '';
    let stderr = '';
    
    if (input) {
      console.log('Writing input to stdin:', input);
      process.stdin.write(input);
      process.stdin.end();
    }
    
    process.stdout.on('data', (data) => {
      const output = data.toString();
      console.log(`stdout: ${output}`);
      stdout += output;
    });
    
    process.stderr.on('data', (data) => {
      const output = data.toString();
      console.error(`stderr: ${output}`);
      stderr += output;
    });
    
    process.on('close', (code) => {
      console.log(`Command exited with code ${code}`);
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`Command failed with code ${code}: ${stderr}`));
      }
    });
    
    process.on('error', (error) => {
      console.error('Command error:', error);
      reject(error);
    });
  });
}

async function runDocking(jobId, combinations, docking_settings) {
  try {
    // Create temp directory for this job
    const tempDir = path.join(process.cwd(), 'temp', jobId);
    await fs.mkdir(tempDir, { recursive: true });

    // Process each combination
    for (const combination of combinations) {
      const { protein, ligands } = combination;
      const combinationId = combination.id; // Use the actual combination ID from the database

      try {
        // Create combination directory
        const combinationDir = path.join(tempDir, combinationId);
        await fs.mkdir(combinationDir, { recursive: true });

        // Write protein file
        const proteinFile = path.join(combinationDir, 'protein.pdbqt');
        const proteinPdbqtContent = await fs.readFile(protein.prepared_pdbqt_path, 'utf8');
        await fs.writeFile(proteinFile, proteinPdbqtContent);
        console.log(`Wrote protein file: ${proteinFile}`);

        // Process each ligand
        for (const ligand of ligands) {
          // Write ligand file
          const ligandFile = path.join(combinationDir, `${ligand.id}.pdbqt`);
          await fs.writeFile(ligandFile, ligand.pdbqt_content);
          console.log(`Wrote ligand file: ${ligandFile}`);

          // Prepare Vina configuration
          const configFile = path.join(combinationDir, 'config.txt');
          const outputFile = path.join(combinationDir, `${ligand.id}_out.pdbqt`);
          const config = {
            receptor: proteinFile,
            ligand: ligandFile,
            out: outputFile,
            center_x: protein.grid_settings?.center_x || 0,
            center_y: protein.grid_settings?.center_y || 0,
            center_z: protein.grid_settings?.center_z || 0,
            size_x: protein.grid_settings?.size_x || 20,
            size_y: protein.grid_settings?.size_y || 20,
            size_z: protein.grid_settings?.size_z || 20,
            exhaustiveness: docking_settings?.exhaustiveness || 8,
            num_modes: docking_settings?.num_modes || 9,
            energy_range: docking_settings?.energy_range || 3
          };

          await fs.writeFile(configFile, Object.entries(config)
            .map(([key, value]) => `${key} = ${value}`)
            .join('\n'));

          // Run Vina
          parentPort.postMessage({
            type: 'progress',
            combinationId,
            progress: 0,
            step: 'docking',
            message: `Starting docking for ${protein.name} vs ${ligand.name}`
          });

          const { stdout, stderr } = await execPromise(
            `vina --config ${configFile}`,
            { maxBuffer: 1024 * 1024 * 10 }
          );

          // Read the output file
          const outputContent = await fs.readFile(outputFile, 'utf8');
          const poses = [];
          const models = outputContent.split('MODEL');
          
          for (let i = 1; i < models.length; i++) {
            const model = models[i];
            const lines = model.split('\n');
            
            // Extract REMARK line with binding affinity
            const remarkLine = lines.find(line => line.startsWith('REMARK VINA RESULT:'));
            if (remarkLine) {
              const parts = remarkLine.trim().split(/\s+/);
              if (parts.length >= 4) {
                // Parse binding affinity and normalize if needed
                let bindingAffinity = parseFloat(parts[3]);
                
                // Check if the value is unusually high (indicating a different scale)
                if (bindingAffinity > 10) {
                  // Convert from kcal/mol to pKi (typical range -10 to 10)
                  bindingAffinity = -Math.log10(Math.exp(bindingAffinity / (1.987204258e-3 * 298.15)));
                }

                const pose = {
                  rank: i,
                  binding_affinity: bindingAffinity,
                  rmsd_lower: parts[4] ? parseFloat(parts[4]) : null,
                  rmsd_upper: parts[5] ? parseFloat(parts[5]) : null,
                  interactions: [],
                  pose_file_path: path.join(combinationDir, `${ligand.id}_pose_${i}.pdbqt`),
                  protein_id: protein.id,
                  ligand_id: ligand.id
                };

                // Extract interactions
                const interactionLines = lines.filter(line => line.startsWith('REMARK INTERACTION:'));
                pose.interactions = interactionLines.map(line => line.split(':')[1].trim());

                // Save pose file
                await fs.writeFile(pose.pose_file_path, model);
                poses.push(pose);
              }
            }
          }

          // Sort poses by binding affinity (lower is better)
          poses.sort((a, b) => a.binding_affinity - b.binding_affinity);

          // Report success
          parentPort.postMessage({
            type: 'progress',
            combinationId,
            progress: 100,
            step: 'completed',
            message: `Completed docking for ${protein.name} vs ${ligand.name}`
          });

          parentPort.postMessage({
            status: 'success',
            combinationId,
            binding_affinity: poses[0]?.binding_affinity,
            poses
          });
        }
      } catch (error) {
        console.error(`Error processing combination ${combinationId}:`, error);
        parentPort.postMessage({
          status: 'error',
          combinationId,
          error: error.message
        });
      }
    }

    // Clean up temp directory
    await fs.rm(tempDir, { recursive: true, force: true });

  } catch (error) {
    console.error('Docking worker error:', error);
    parentPort.postMessage({
      status: 'error',
      error: error.message
    });
  }
}

// Start docking process
runDocking(workerData.jobId, workerData.combinations, workerData.docking_settings);
