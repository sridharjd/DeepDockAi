import React from 'react';

const PoseDetailsDrawer = ({ combination, onClose }) => {
  if (!combination) return null;
  return (
    <div className="fixed inset-0 bg-black bg-opacity-30 flex justify-end z-50">
      <div className="w-[400px] bg-white h-full shadow-lg p-6 overflow-y-auto">
        <button className="mb-4 text-gray-500" onClick={onClose}>Close</button>
        <h4 className="font-bold mb-2">
          {combination.protein_name} vs {combination.ligand_name} {combination.pocket_id && <span>({combination.pocket_id})</span>}
        </h4>
        <div className="mb-2">Status: {combination.status}</div>
        <div className="mb-2">Best Affinity: {combination.binding_affinity}</div>
        <div className="mb-2">Poses:</div>
        <ul>
          {combination.poses?.map(pose => (
            <li key={pose.rank} className="mb-1">
              <span>Rank {pose.rank}: {pose.binding_affinity} kcal/mol</span>
              {pose.pose_file_path && (
                <a
                  href={`/api/download?path=${encodeURIComponent(pose.pose_file_path)}`}
                  className="ml-2 text-blue-600 underline"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Download
                </a>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

export default PoseDetailsDrawer; 