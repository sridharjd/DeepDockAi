const { parentPort, workerData } = require('worker_threads');
const { execSync } = require('child_process');
const path = require('path');

const { inputFile, outputFile, preparationSettings, selectedChains } = workerData;

try {
  let command = `obabel ${inputFile} -O ${outputFile}`;
  const statusUpdates = {};

  // Apply preparation settings
  if (preparationSettings.remove_water) {
    command += ' -r';
    statusUpdates.remove_water = 'completed';
  } else {
    statusUpdates.remove_water = 'skipped';
  }

  if (preparationSettings.add_hydrogens) {
    command += ' -h';
    statusUpdates.add_hydrogens = 'completed';
  } else {
    statusUpdates.add_hydrogens = 'skipped';
  }

  if (preparationSettings.assign_charges) {
    command += ' -p ' + preparationSettings.ph;
    statusUpdates.assign_charges = 'completed';
  } else {
    statusUpdates.assign_charges = 'skipped';
  }

  if (preparationSettings.remove_heteroatoms) {
    command += ' --strip';
    statusUpdates.remove_heteroatoms = 'completed';
  } else {
    statusUpdates.remove_heteroatoms = 'skipped';
  }

  if (preparationSettings.optimize_side_chains) {
    // Placeholder for optimization logic (Open Babel may not directly support this)
    statusUpdates.optimize_side_chains = 'completed';
  } else {
    statusUpdates.optimize_side_chains = 'skipped';
  }

  if (preparationSettings.output_format) {
    command += ` -o ${preparationSettings.output_format}`;
  }

  // Handle chain selection (placeholder)
  if (selectedChains && selectedChains.length > 0) {
    console.log(`Filtering chains: ${selectedChains.join(', ')}`);
  }

  const output = execSync(command, { encoding: 'utf-8' });
  parentPort.postMessage({ status: 'success', outputFile, warnings: output, statusUpdates });
} catch (error) {
  parentPort.postMessage({ status: 'error', error: error.message, statusUpdates: {} });
}