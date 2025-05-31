
const express = require('express');
const router = express.Router();
const authenticateToken = require('../middleware/auth');

// Fetch FASTA sequence from RCSB PDB (server-side to avoid CORS)
router.get('/fetch-fasta/:pdbId', authenticateToken, async (req, res) => {
  try {
    const { pdbId } = req.params;
    
    if (!pdbId || pdbId.length !== 4) {
      return res.status(400).json({ error: 'Invalid PDB ID format' });
    }

    // Fetch FASTA sequence from RCSB
    const response = await fetch(`https://www.rcsb.org/fasta/entry/${pdbId.toLowerCase()}`);
    
    if (!response.ok) {
      throw new Error(`Failed to fetch FASTA for PDB ID ${pdbId}`);
    }

    const fastaText = await response.text();
    
    if (!fastaText || fastaText.includes('Not Found')) {
      return res.status(404).json({ error: `No FASTA sequence found for PDB ID ${pdbId}` });
    }

    // Parse FASTA to extract sequence
    const lines = fastaText.split('\n');
    const sequence = lines.slice(1).join('').replace(/\s/g, '');

    res.json({
      pdb_id: pdbId.toUpperCase(),
      sequence: sequence,
      fasta: fastaText
    });

  } catch (error) {
    console.error('FASTA fetch error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch FASTA sequence',
      details: error.message 
    });
  }
});

module.exports = router;
