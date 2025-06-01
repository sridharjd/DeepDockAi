import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useLigands } from '@/hooks/useLigands';
import { useProteins } from '@/hooks/useProteins';

const DockingSelection = () => {
  console.log('DockingSelection component rendering...');
  const { data: ligands = [] } = useLigands();
  const { data: proteins = [] } = useProteins();
  const [selectedLigands, setSelectedLigands] = useState<any[]>([]);
  const [selectedProteins, setSelectedProteins] = useState<any[]>([]);

  useEffect(() => {
    console.log('DockingSelection useEffect running...');
    console.log('Ligands data in useEffect:', ligands);
    console.log('Proteins data in useEffect:', proteins);

    // Get selected IDs from localStorage
    const selectedLigandIds = JSON.parse(localStorage.getItem('selectedLigandsForDocking') || '[]');
    const selectedProteinIds = JSON.parse(localStorage.getItem('selectedProteinsForDocking') || '[]');

    // Filter ligands and proteins based on selected IDs
    const filteredLigands = ligands.filter(ligand => selectedLigandIds.includes(ligand.id));
    const filteredProteins = proteins.filter(protein => selectedProteinIds.includes(protein.id));

    setSelectedLigands(filteredLigands);
    setSelectedProteins(filteredProteins);

    // Log for debugging
    console.log('Selected Ligand IDs from localStorage:', selectedLigandIds);
    console.log('Selected Protein IDs from localStorage:', selectedProteinIds);
    console.log('Filtered Ligands (for table):', filteredLigands);
    console.log('Filtered Proteins (for table):', filteredProteins);
  }, [ligands, proteins]);

  return (
    <div className="space-y-6">
      {/* Selected Ligands Table */}
      <Card>
        <CardHeader>
          <CardTitle>Selected Ligands ({selectedLigands.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {selectedLigands.length === 0 ? (
            <p className="text-muted-foreground">No ligands selected</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="text-left">Name</th>
                    <th className="text-left">PubChem ID</th>
                    <th className="text-left">Status</th>
                    <th className="text-left">SMILES</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedLigands.map((ligand) => (
                    <tr key={ligand.id}>
                      <td>{ligand.name}</td>
                      <td>{ligand.pubchem_id}</td>
                      <td>
                        <Badge variant={ligand.preparation_status === 'completed' ? 'default' : 'secondary'}>
                          {ligand.preparation_status || 'pending'}
                        </Badge>
                      </td>
                      <td className="font-mono text-sm">{ligand.smiles}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Selected Proteins Table */}
      <Card>
        <CardHeader>
          <CardTitle>Selected Proteins ({selectedProteins.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {selectedProteins.length === 0 ? (
            <p className="text-muted-foreground">No proteins selected</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="text-left">Name</th>
                    <th className="text-left">PDB ID</th>
                    <th className="text-left">Status</th>
                    <th className="text-left">Sequence</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedProteins.map((protein) => (
                    <tr key={protein.id}>
                      <td>{protein.name}</td>
                      <td>{protein.pdb_id}</td>
                      <td>
                        <Badge variant={protein.preparation_status === 'completed' ? 'default' : 'secondary'}>
                          {protein.preparation_status || 'pending'}
                        </Badge>
                      </td>
                      <td className="font-mono text-sm">{protein.sequence?.substring(0, 50)}...</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default DockingSelection; 