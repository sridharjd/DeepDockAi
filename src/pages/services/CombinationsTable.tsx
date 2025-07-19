import React, { useState, useRef, useEffect } from 'react';

const EyeIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="inline h-5 w-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M1.458 12C2.732 7.943 6.523 5 12 5c5.477 0 9.268 2.943 10.542 7-.7 2.157-2.12 4.01-4.042 5.292M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
);

const DownloadIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="inline h-5 w-5 text-green-700" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" /></svg>
);

const CombinationsTable = ({ combinations, onSelectCombination }) => {
  const [openMenuId, setOpenMenuId] = useState(null);
  const menuRefs = useRef({});

  useEffect(() => {
    function handleClickOutside(event) {
      if (openMenuId && menuRefs.current[openMenuId] && !menuRefs.current[openMenuId].contains(event.target)) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenuId]);

  const getCombinedFileName = (comb) => `combined_complex_${comb.id}${comb.pocket_id ? `_${comb.pocket_id}` : ''}.pdbqt`;
  const getCombinedFilePath = (comb) => `/backend/docking_results/${comb.job_id}/${getCombinedFileName(comb)}`;
  const getCombinedPdbPath = (comb) => `/api/download/pdb/${comb.id}${comb.pocket_id ? `/${comb.pocket_id}` : ''}`;

  return (
    <div className="bg-white rounded shadow p-4">
      <h4 className="font-semibold mb-2">Combinations</h4>
      <table className="w-full text-sm table-fixed border-separate border-spacing-y-1">
        <thead>
          <tr className="bg-gray-100">
            <th className="px-3 py-2 text-left font-semibold">Protein</th>
            <th className="px-3 py-2 text-left font-semibold">Ligand</th>
            <th className="px-3 py-2 text-left font-semibold">Pocket</th>
            <th className="px-3 py-2 text-left font-semibold">Status</th>
            <th className="px-3 py-2 text-left font-semibold">Best Affinity</th>
            <th className="px-3 py-2 text-left font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody>
          {combinations?.map(comb => (
            <tr key={comb.id} className="hover:bg-blue-50 border-b">
              <td className="px-3 py-2 align-middle">{comb.protein_name}</td>
              <td className="px-3 py-2 align-middle">{comb.ligand_name}</td>
              <td className="px-3 py-2 align-middle">{comb.pocket_id || '-'}</td>
              <td className="px-3 py-2 align-middle">{comb.status}</td>
              <td className="px-3 py-2 align-middle">
                {comb.binding_affinity !== undefined
                  ? `${Number(comb.binding_affinity).toFixed(2)}`
                  : 'N/A'}
              </td>
              <td className="px-3 py-2 align-middle flex gap-2 items-center">
                <button className="text-blue-600 underline" onClick={e => { e.stopPropagation(); onSelectCombination(comb); }} title="Visualize 3D">
                  <EyeIcon />
                </button>
                <div className="relative" ref={el => (menuRefs.current[comb.id] = el)}>
                  <button
                    className="text-green-700 underline"
                    title="Download"
                    onClick={e => {
                      e.stopPropagation();
                      setOpenMenuId(openMenuId === comb.id ? null : comb.id);
                    }}
                  >
                    <DownloadIcon />
                  </button>
                  {openMenuId === comb.id && (
                    <div
                      className="absolute left-0 mt-1 bg-white border rounded shadow z-10 min-w-[120px]"
                    >
                      <a
                        href={`/backend/docking_results/${comb.job_id}/combined_complex_${comb.id}${comb.pocket_id ? `_${comb.pocket_id}` : ''}.pdb`}
                        download={`combined_complex_${comb.id}${comb.pocket_id ? `_${comb.pocket_id}` : ''}.pdb`}
                        className="block px-3 py-2 text-sm hover:bg-gray-100"
                        onClick={e => { e.stopPropagation(); setOpenMenuId(null); }}
                      >
                        Download PDB
                      </a>
                    </div>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default CombinationsTable; 