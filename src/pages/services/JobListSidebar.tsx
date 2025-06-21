import React from 'react';

const JobListSidebar = ({ jobs, selectedJobId, onSelectJob, isLoading }) => (
  <aside className="w-72 bg-white border-r p-4">
    <h2 className="font-bold mb-4">Docking Jobs</h2>
    {isLoading ? (
      <div>Loading...</div>
    ) : (
      <ul>
        {jobs?.map(job => (
          <li
            key={job.id}
            className={`p-2 rounded cursor-pointer ${selectedJobId === job.id ? 'bg-blue-100' : ''}`}
            onClick={() => onSelectJob(job.id)}
          >
            <div className="font-medium">{job.name}</div>
            <div className="text-xs text-gray-500">{job.status}</div>
          </li>
        ))}
      </ul>
    )}
  </aside>
);

export default JobListSidebar; 