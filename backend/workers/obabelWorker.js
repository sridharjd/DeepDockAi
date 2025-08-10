const { parentPort, workerData } = require('worker_threads');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs').promises;

const { ligandSmiles, outputFormat, ligandId, preparationSettings } = workerData;

async function run() {
  // Define output directory for prepared ligands
  const preparedLigandDir = path.join(process.cwd(), 'prepared_ligand', ligandId);
  await fs.mkdir(preparedLigandDir, { recursive: true });

  const inputSmilesFile = path.join(preparedLigandDir, 'input.smi');
  const outputPdbqtFile = path.join(preparedLigandDir, `output.${outputFormat}`);

  try {
    // Write SMILES string to a temporary file
    await fs.writeFile(inputSmilesFile, ligandSmiles);

    // --- MODIFICATION START ---
    // Get the Open Babel executable path from environment variables
    const obabelPathenv = process.env.OBABEL_PATH_ENV;
    if (!obabelPathenv) {
        throw new Error('Server configuration error: OBABEL_PATH_ENV is not defined in the .env file.');
    }
    // --- MODIFICATION END ---

    // Construct the OpenBabel command. Wrap path in quotes to handle spaces.
    let command = `"${obabelPathenv}" ${inputSmilesFile} -O ${outputPdbqtFile}`;

    if (preparationSettings.assign_charges) {
      command += ' --partialcharge gasteiger';
      if (preparationSettings.ph) {
        command += ` -p ${preparationSettings.ph}`;
      } else {
        command += ' -h'; // Add hydrogens for protonation if pH not specified
      }
    } else if (preparationSettings.add_hydrogens) {
      command += ' -h'; // Just add hydrogens without charge assignment
    }

    if (preparationSettings.generate_conformers) {
      command += ' --gen3d';
      if (preparationSettings.max_conformers) {
        command += ` -n ${preparationSettings.max_conformers}`;
      }
    }

    console.log(`[obabelWorker] Executing command: ${command}`);

    const stdout = execSync(command, { encoding: 'utf8' });
    console.log('[obabelWorker] OpenBabel stdout:', stdout);

    // Read the prepared PDBQT content (or whatever format was requested)
    const preparedLigandContent = await fs.readFile(outputPdbqtFile, 'utf8');

    // Clean up temporary files
    await fs.unlink(inputSmilesFile);

    parentPort.postMessage({ status: 'success', preparedLigandPath: outputPdbqtFile, preparedSmiles: ligandSmiles });

  } catch (error) {
    console.error('[obabelWorker] Error during ligand processing:', error.message);
    // Clean up the prepared ligand directory on error
    try {
        await fs.access(preparedLigandDir);
        await fs.rm(preparedLigandDir, { recursive: true, force: true });
    } catch (cleanupError) {
        console.error(`[obabelWorker] Failed to cleanup directory ${preparedLigandDir}:`, cleanupError);
    }
    parentPort.postMessage({ status: 'error', error: error.message });
  }
}

run();
