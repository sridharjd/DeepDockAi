import React from 'react';

const AnalysisToolbar = ({ job }) => {
  const allAffinities = job.combinations?.map(c => c.binding_affinity).filter(Number.isFinite);
  const best = allAffinities && allAffinities.length > 0 ? Math.min(...allAffinities) : null;
  const worst = allAffinities && allAffinities.length > 0 ? Math.max(...allAffinities) : null;

  return (
    <div className="mb-4 flex gap-4 items-center">
      {allAffinities && allAffinities.length === 1 ? (
        <div>
          Best Affinity: <span className="font-bold text-green-700">{best !== null ? best : 'N/A'}</span>
        </div>
      ) : (
        <>
          <div>Best Affinity: <span className="font-bold text-green-700">{best !== null ? best : 'N/A'}</span></div>
          <div>Worst Affinity: <span className="font-bold text-red-700">{worst !== null ? worst : 'N/A'}</span></div>
        </>
      )}
      {/* Add export, filter, or chart buttons here */}
    </div>
  );
};

export default AnalysisToolbar; 