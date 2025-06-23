const express = require('express');
const axios = require('axios');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Helper function to make API calls with retry logic
async function makeApiCallWithRetry(url, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await axios.get(url, {
        timeout: 10000, // 10 second timeout
        headers: {
          'User-Agent': 'MolecueDock/1.0'
        }
      });
      return response;
    } catch (error) {
      console.log(`Attempt ${attempt} failed for ${url}:`, error.message);
      
      if (attempt === maxRetries) {
        throw error;
      }
      
      // Wait before retrying (exponential backoff)
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }
}

// Fetch FASTA sequence from RCSB PDB
router.get('/fetch-fasta/:pdbId', authenticateToken, async (req, res) => {
  try {
    const { pdbId } = req.params;
    
    if (!pdbId || pdbId.length !== 4) {
      return res.status(400).json({ error: 'Invalid PDB ID format' });
    }

    // First, get the entry info to find polymer entities
    const entryUrl = `https://data.rcsb.org/rest/v1/core/entry/${pdbId}`;
    const entryResponse = await makeApiCallWithRetry(entryUrl);
    
    if (entryResponse.status !== 200) {
      return res.status(404).json({ error: `PDB ID ${pdbId} not found` });
    }

    const entryData = entryResponse.data;
    const polymerEntityIds = entryData.rcsb_entry_container_identifiers?.polymer_entity_ids || [];

    if (polymerEntityIds.length === 0) {
      return res.status(404).json({ error: `No polymer entities found for PDB ID ${pdbId}` });
    }

    // Get sequence from the first polymer entity
    const entityId = polymerEntityIds[0];
    const entityUrl = `https://data.rcsb.org/rest/v1/core/polymer_entity/${pdbId}/${entityId}`;
    const entityResponse = await makeApiCallWithRetry(entityUrl);
    
    if (entityResponse.status !== 200) {
      return res.status(404).json({ error: `Failed to fetch entity data for PDB ID ${pdbId}` });
    }

    const entityData = entityResponse.data;
    const sequence = entityData.entity_poly?.pdbx_seq_one_letter_code;

    if (!sequence) {
      return res.status(404).json({ error: `No sequence found for PDB ID ${pdbId}` });
    }

    res.json({
      pdb_id: pdbId,
      sequence: sequence
    });

  } catch (error) {
    console.error('Error fetching FASTA:', error);
    
    // Handle specific network errors
    if (error.code === 'ECONNRESET' || error.code === 'ENOTFOUND' || error.message.includes('socket hang up')) {
      res.status(503).json({ error: 'Network error - please try again later' });
    } else if (error.response && error.response.status === 404) {
      res.status(404).json({ error: `PDB ID ${req.params.pdbId} not found` });
    } else {
      res.status(500).json({ error: 'Failed to fetch FASTA sequence' });
    }
  }
});

module.exports = router; 