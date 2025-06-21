const express = require('express');
const axios = require('axios');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// Fetch FASTA sequence from RCSB PDB
router.get('/fetch-fasta/:pdbId', authenticateToken, async (req, res) => {
  try {
    const { pdbId } = req.params;
    
    if (!pdbId || pdbId.length !== 4) {
      return res.status(400).json({ error: 'Invalid PDB ID format' });
    }

    // Fetch FASTA from RCSB PDB
    const url = `https://data.rcsb.org/rest/v1/core/entry/${pdbId}/sequence`;
    const response = await axios.get(url);
    
    if (response.status !== 200) {
      return res.status(404).json({ error: `PDB ID ${pdbId} not found` });
    }

    const data = response.data;
    if (!data || !data.entity_poly_seq) {
      return res.status(404).json({ error: `No sequence found for PDB ID ${pdbId}` });
    }

    // Extract sequence from the response
    let sequence = '';
    if (data.entity_poly_seq && data.entity_poly_seq.length > 0) {
      // Get the first entity's sequence
      const firstEntity = data.entity_poly_seq[0];
      if (firstEntity && firstEntity.mon_id) {
        sequence = firstEntity.mon_id.join('');
      }
    }

    if (!sequence) {
      return res.status(404).json({ error: `No valid sequence found for PDB ID ${pdbId}` });
    }

    res.json({
      pdb_id: pdbId,
      sequence: sequence
    });

  } catch (error) {
    console.error('Error fetching FASTA:', error);
    if (error.response && error.response.status === 404) {
      res.status(404).json({ error: `PDB ID ${req.params.pdbId} not found` });
    } else {
      res.status(500).json({ error: 'Failed to fetch FASTA sequence' });
    }
  }
});

module.exports = router; 