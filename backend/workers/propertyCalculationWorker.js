
const { parentPort, workerData } = require('worker_threads');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const { smiles } = workerData;

try {
  const workDir = path.join(__dirname, '../temp');
  if (!fs.existsSync(workDir)) {
    fs.mkdirSync(workDir, { recursive: true });
  }

  const fileId = uuidv4();
  const inputFile = path.join(workDir, `props_${fileId}.smi`);
  const outputFile = path.join(workDir, `props_${fileId}.txt`);

  // Write SMILES to input file
  fs.writeFileSync(inputFile, smiles);

  // Use OpenBabel to calculate molecular properties
  // We'll use the --print option to calculate descriptors
  const command = `obabel ${inputFile} --print "MW logP HBD HBA rotors TPSA"`;

  console.log('Calculating properties with OpenBabel:', command);

  const output = execSync(command, { 
    encoding: 'utf-8',
    timeout: 30000 // 30 second timeout
  });

  // Parse the output
  const lines = output.trim().split('\n');
  let properties = {
    logP: null,
    hbd: null,
    hba: null,
    rotatable_bonds: null,
    tpsa: null,
    molecular_weight: null
  };

  // Look for the property line (usually the last non-empty line)
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line && !line.startsWith('1 molecule')) {
      const values = line.split(/\s+/);
      if (values.length >= 6) {
        properties = {
          molecular_weight: parseFloat(values[0]) || null,
          logP: parseFloat(values[1]) || null,
          hbd: parseInt(values[2]) || null,
          hba: parseInt(values[3]) || null,
          rotatable_bonds: parseInt(values[4]) || null,
          tpsa: parseFloat(values[5]) || null
        };
        break;
      }
    }
  }

  // Clean up temporary files
  try {
    fs.unlinkSync(inputFile);
  } catch (cleanupError) {
    console.warn('Failed to cleanup temporary files:', cleanupError.message);
  }

  parentPort.postMessage({ 
    status: 'success', 
    properties: properties
  });

} catch (error) {
  console.error('Property calculation error:', error.message);
  
  // Try alternative method using basic OpenBabel conversion with descriptor output
  try {
    const workDir = path.join(__dirname, '../temp');
    const fileId = uuidv4();
    const inputFile = path.join(workDir, `alt_props_${fileId}.smi`);
    
    fs.writeFileSync(inputFile, smiles);
    
    // Basic calculation without advanced descriptors
    const basicCommand = `obabel ${inputFile} --print "MW"`;
    const basicOutput = execSync(basicCommand, { encoding: 'utf-8', timeout: 15000 });
    
    const lines = basicOutput.trim().split('\n');
    let mw = null;
    
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (line && !line.startsWith('1 molecule')) {
        const value = parseFloat(line);
        if (!isNaN(value)) {
          mw = value;
          break;
        }
      }
    }
    
    // Clean up
    try {
      fs.unlinkSync(inputFile);
    } catch (cleanupError) {
      console.warn('Failed to cleanup temporary files:', cleanupError.message);
    }
    
    parentPort.postMessage({ 
      status: 'success', 
      properties: {
        molecular_weight: mw,
        logP: null,
        hbd: null,
        hba: null,
        rotatable_bonds: null,
        tpsa: null
      }
    });
    
  } catch (fallbackError) {
    console.error('Fallback property calculation also failed:', fallbackError.message);
    
    parentPort.postMessage({ 
      status: 'error', 
      error: `Property calculation failed: ${error.message}. Fallback also failed: ${fallbackError.message}`
    });
  }
}
