
const express = require('express');
const mysql = require('mysql2/promise');
const { v4: uuidv4 } = require('uuid');
const authenticateToken = require('../middleware/auth');

module.exports = (rdkit) => {
  const router = express.Router();
  
  const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'newpass123',
    database: process.env.DB_NAME || 'moldock_pro',
    port: process.env.DB_PORT || 3306,
  };

  // Get all ligands for authenticated user
  router.get('/', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const [rows] = await pool.execute(
        'SELECT * FROM ligands WHERE created_by = ? ORDER BY created_at DESC',
        [req.user.id]
      );
      await pool.end();
      res.json(rows);
    } catch (error) {
      console.error('Get ligands error:', error);
      res.status(500).json({ error: 'Failed to fetch ligands' });
    }
  });

  // Create new ligand (without file columns)
  router.post('/', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const ligandId = uuidv4();
      
      const {
        name,
        pubchem_id = null,
        smiles_string = null,
        prepared_smiles = null,
        molecular_formula = null,
        molecular_weight = null,
        logp = null,
        hbd = null,
        hba = null,
        rotatable_bonds = null,
        tpsa = null,
        lipinski_compliant = false,
        description = null,
        preparation_status = 'pending',
        preparation_settings = {}
      } = req.body;

      const [result] = await pool.execute(
        `INSERT INTO ligands (
          id, name, pubchem_id, smiles_string, prepared_smiles, molecular_formula,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
          description, preparation_status, preparation_settings, selected, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          ligandId, name, pubchem_id, smiles_string, prepared_smiles, molecular_formula,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
          description, preparation_status, JSON.stringify(preparation_settings), false, req.user.id
        ]
      );

      await pool.end();
      res.status(201).json({ id: ligandId, message: 'Ligand created successfully' });
    } catch (error) {
      console.error('Create ligand error:', error);
      res.status(500).json({ error: 'Failed to create ligand' });
    }
  });

  // Update ligand (without file columns)
  router.put('/:id', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const { id } = req.params;
      
      const updateFields = [];
      const updateValues = [];
      
      // Only include defined values to avoid undefined binding
      const allowedFields = [
        'name', 'pubchem_id', 'smiles_string', 'prepared_smiles', 'molecular_formula',
        'molecular_weight', 'logp', 'hbd', 'hba', 'rotatable_bonds', 'tpsa', 
        'lipinski_compliant', 'description', 'preparation_status', 'preparation_settings', 'selected'
      ];
      
      allowedFields.forEach(field => {
        if (req.body[field] !== undefined) {
          updateFields.push(`${field} = ?`);
          if (field === 'preparation_settings') {
            updateValues.push(JSON.stringify(req.body[field]));
          } else {
            updateValues.push(req.body[field]);
          }
        }
      });

      if (updateFields.length === 0) {
        await pool.end();
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      updateFields.push('updated_at = NOW()');
      updateValues.push(id, req.user.id);

      const [result] = await pool.execute(
        `UPDATE ligands SET ${updateFields.join(', ')} WHERE id = ? AND created_by = ?`,
        updateValues
      );

      await pool.end();
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Ligand not found' });
      }

      res.json({ message: 'Ligand updated successfully' });
    } catch (error) {
      console.error('Update ligand error:', error);
      res.status(500).json({ error: 'Failed to update ligand' });
    }
  });

  // Delete ligand
  router.delete('/:id', authenticateToken, async (req, res) => {
    try {
      const pool = mysql.createPool(dbConfig);
      const { id } = req.params;

      const [result] = await pool.execute(
        'DELETE FROM ligands WHERE id = ? AND created_by = ?',
        [id, req.user.id]
      );

      await pool.end();
      
      if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'Ligand not found' });
      }

      res.json({ message: 'Ligand deleted successfully' });
    } catch (error) {
      console.error('Delete ligand error:', error);
      res.status(500).json({ error: 'Failed to delete ligand' });
    }
  });

  // Fetch ligand from PubChem
  router.post('/fetch-pubchem', authenticateToken, async (req, res) => {
    try {
      const { cid, name } = req.body;
      
      if (!cid) {
        return res.status(400).json({ error: 'PubChem CID is required' });
      }

      // Fetch compound data from PubChem
      const response = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/MolecularFormula,MolecularWeight,XLogP,HBondDonorCount,HBondAcceptorCount,RotatableBondCount,TPSA/JSON`);
      
      if (!response.ok) {
        throw new Error(`PubChem API error: ${response.status}`);
      }

      const data = await response.json();
      const compound = data.PropertyTable.Properties[0];

      // Fetch SMILES separately
      const smilesResponse = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/CanonicalSMILES/JSON`);
      const smilesData = await smilesResponse.json();
      const smiles = smilesData.PropertyTable.Properties[0].CanonicalSMILES;

      // Calculate Lipinski compliance
      const lipinski_compliant = 
        compound.MolecularWeight <= 500 &&
        compound.XLogP <= 5 &&
        compound.HBondDonorCount <= 5 &&
        compound.HBondAcceptorCount <= 10;

      const ligandData = {
        name: name || `PubChem_${cid}`,
        pubchem_id: cid.toString(),
        smiles_string: smiles,
        molecular_formula: compound.MolecularFormula,
        molecular_weight: compound.MolecularWeight,
        logp: compound.XLogP,
        hbd: compound.HBondDonorCount,
        hba: compound.HBondAcceptorCount,
        rotatable_bonds: compound.RotatableBondCount,
        tpsa: compound.TPSA,
        lipinski_compliant: lipinski_compliant,
        preparation_status: 'completed'
      };

      // Save to database
      const pool = mysql.createPool(dbConfig);
      const ligandId = uuidv4();
      
      await pool.execute(
        `INSERT INTO ligands (
          id, name, pubchem_id, smiles_string, molecular_formula,
          molecular_weight, logp, hbd, hba, rotatable_bonds, tpsa, lipinski_compliant,
          preparation_status, preparation_settings, selected, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          ligandId, ligandData.name, ligandData.pubchem_id, ligandData.smiles_string, ligandData.molecular_formula,
          ligandData.molecular_weight, ligandData.logp, ligandData.hbd, ligandData.hba, 
          ligandData.rotatable_bonds, ligandData.tpsa, ligandData.lipinski_compliant,
          ligandData.preparation_status, JSON.stringify({}), false, req.user.id
        ]
      );

      await pool.end();
      res.status(201).json({ id: ligandId, ...ligandData });
    } catch (error) {
      console.error('PubChem fetch error:', error);
      res.status(500).json({ error: 'Failed to fetch ligand from PubChem' });
    }
  });

  return router;
};
