import React from 'react';

const JobSummaryPanel = ({ job }) => (
  <div className="mb-6 p-4 bg-white rounded shadow">
    <div className="flex justify-between items-center">
      <div>
        <h3 className="text-xl font-bold">{job.name}</h3>
        <div className="text-gray-500 text-sm">{job.description}</div>
      </div>
      <div>
        <span className={`px-2 py-1 rounded ${job.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'}`}>
          {job.status}
        </span>
      </div>
    </div>
    <div className="mt-2 text-xs text-gray-400">
      Created: {new Date(job.created_at).toLocaleString()}
    </div>
  </div>
);

export default JobSummaryPanel; 