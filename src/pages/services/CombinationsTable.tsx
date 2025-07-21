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
  const [filters, setFilters] = useState({
    protein: '',
    ligand: '',
    pocket: '',
    status: '',
    affinityMin: '',
    affinityMax: '',
  });
  const [sort, setSort] = useState({ column: null, direction: null }); // {column: 'protein', direction: 'asc' | 'desc' | null}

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

  // Filtering logic
  const filteredCombinations = combinations?.filter(comb => {
    const proteinMatch = comb.protein_name?.toLowerCase().includes(filters.protein.toLowerCase());
    const ligandMatch = comb.ligand_name?.toLowerCase().includes(filters.ligand.toLowerCase());
    const pocketMatch = (comb.pocket_id ? comb.pocket_id.toString() : '').toLowerCase().includes(filters.pocket.toLowerCase());
    const statusMatch = comb.status?.toLowerCase().includes(filters.status.toLowerCase());
    const affinity = Number(comb.binding_affinity);
    const min = filters.affinityMin !== '' ? Number(filters.affinityMin) : -Infinity;
    const max = filters.affinityMax !== '' ? Number(filters.affinityMax) : Infinity;
    const affinityMatch = isNaN(affinity) ? true : (affinity >= min && affinity <= max);
    return proteinMatch && ligandMatch && pocketMatch && statusMatch && affinityMatch;
  });

  // Sorting logic
  const sortedCombinations = React.useMemo(() => {
    if (!filteredCombinations) return [];
    if (!sort.column || !sort.direction) return filteredCombinations;
    const sorted = [...filteredCombinations].sort((a, b) => {
      let aValue, bValue;
      switch (sort.column) {
        case 'protein':
          aValue = a.protein_name || '';
          bValue = b.protein_name || '';
          break;
        case 'ligand':
          aValue = a.ligand_name || '';
          bValue = b.ligand_name || '';
          break;
        case 'pocket':
          aValue = a.pocket_id ? a.pocket_id.toString() : '';
          bValue = b.pocket_id ? b.pocket_id.toString() : '';
          break;
        case 'status':
          aValue = a.status || '';
          bValue = b.status || '';
          break;
        case 'affinity':
          aValue = Number(a.binding_affinity);
          bValue = Number(b.binding_affinity);
          if (isNaN(aValue)) aValue = Infinity;
          if (isNaN(bValue)) bValue = Infinity;
          break;
        default:
          aValue = '';
          bValue = '';
      }
      if (aValue < bValue) return sort.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return sort.direction === 'asc' ? 1 : -1;
      return 0;
    });
    return sorted;
  }, [filteredCombinations, sort]);

  // Sort button helper
  const renderSortButton = (col) => (
    <button
      type="button"
      className="ml-1 text-xs text-gray-500 hover:text-black"
      onClick={e => {
        e.stopPropagation();
        setSort(prev => {
          if (prev.column !== col) return { column: col, direction: 'asc' };
          if (prev.direction === 'asc') return { column: col, direction: 'desc' };
          if (prev.direction === 'desc') return { column: null, direction: null };
          return { column: col, direction: 'asc' };
        });
      }}
      title="Sort"
    >
      {sort.column === col ? (sort.direction === 'asc' ? '▲' : sort.direction === 'desc' ? '▼' : '') : '⇅'}
    </button>
  );

  return (
    <div className="bg-white rounded shadow p-4">
      <h4 className="font-semibold mb-2">Combinations</h4>
      <table className="w-full text-sm table-fixed border-separate border-spacing-y-1">
        <thead>
          <tr className="bg-gray-100">
            <th className="px-3 py-2 text-left font-semibold">
              Protein
              {renderSortButton('protein')}
            </th>
            <th className="px-3 py-2 text-left font-semibold">
              Ligand
              {renderSortButton('ligand')}
            </th>
            <th className="px-3 py-2 text-left font-semibold">
              Pocket
              {renderSortButton('pocket')}
            </th>
            <th className="px-3 py-2 text-left font-semibold">
              Status
              {renderSortButton('status')}
            </th>
            <th className="px-3 py-2 text-left font-semibold">
              Best Affinity
              {renderSortButton('affinity')}
            </th>
            <th className="px-3 py-2 text-left font-semibold">Actions</th>
          </tr>
          <tr>
            <th className="px-3 py-1">
              <input
                className="w-full border rounded px-2 py-1 text-xs"
                placeholder="Filter by Protein"
                value={filters.protein}
                onChange={e => setFilters(f => ({ ...f, protein: e.target.value }))}
              />
            </th>
            <th className="px-3 py-1">
              <input
                className="w-full border rounded px-2 py-1 text-xs"
                placeholder="Filter by Ligand"
                value={filters.ligand}
                onChange={e => setFilters(f => ({ ...f, ligand: e.target.value }))}
              />
            </th>
            <th className="px-3 py-1">
              <input
                className="w-full border rounded px-2 py-1 text-xs"
                placeholder="Filter by Pocket"
                value={filters.pocket}
                onChange={e => setFilters(f => ({ ...f, pocket: e.target.value }))}
              />
            </th>
            <th className="px-3 py-1">
              <input
                className="w-full border rounded px-2 py-1 text-xs"
                placeholder="Filter by Status"
                value={filters.status}
                onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}
              />
            </th>
            <th className="px-3 py-1">
              <div className="flex gap-1">
                <input
                  className="w-1/2 border rounded px-2 py-1 text-xs"
                  type="number"
                  placeholder="Min"
                  value={filters.affinityMin}
                  onChange={e => setFilters(f => ({ ...f, affinityMin: e.target.value }))}
                />
                <input
                  className="w-1/2 border rounded px-2 py-1 text-xs"
                  type="number"
                  placeholder="Max"
                  value={filters.affinityMax}
                  onChange={e => setFilters(f => ({ ...f, affinityMax: e.target.value }))}
                />
              </div>
            </th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {sortedCombinations?.map(comb => (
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
                <button 
                  className="text-blue-600 underline disabled:text-gray-400 disabled:no-underline disabled:cursor-not-allowed"
                  onClick={e => { e.stopPropagation(); onSelectCombination(comb); }} 
                  title="Visualize 3D"
                  disabled={comb.status !== 'completed'}
                >
                  <EyeIcon />
                </button>
                <div className="relative" ref={el => (menuRefs.current[comb.id] = el)}>
                  <button
                    className="text-green-700 underline disabled:text-gray-400 disabled:no-underline disabled:cursor-not-allowed"
                    title="Download"
                    onClick={e => {
                      e.stopPropagation();
                      setOpenMenuId(openMenuId === comb.id ? null : comb.id);
                    }}
                    disabled={comb.status !== 'completed'}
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