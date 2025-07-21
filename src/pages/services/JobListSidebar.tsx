import React, { useState } from 'react';
import { apiClient } from '@/lib/api';

const JobListSidebar = ({ jobs, selectedJobId, onSelectJob, isLoading, onJobDeleted }) => {
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (jobId, e) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this docking job?')) return;
    setDeletingId(jobId);
    try {
      await apiClient.deleteDockingJob(jobId);
      if (onJobDeleted) onJobDeleted(jobId);
    } catch (err) {
      alert('Failed to delete job: ' + (err?.message || 'Unknown error'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <aside className="w-72 bg-white border-r p-4">
      <h2 className="font-bold mb-4">Docking Jobs</h2>
      {isLoading ? (
        <div>Loading...</div>
      ) : (
        <ul>
          {jobs?.map(job => (
            <li
              key={job.id}
              className={`p-2 rounded cursor-pointer flex items-center justify-between ${selectedJobId === job.id ? 'bg-blue-100' : ''}`}
              onClick={() => onSelectJob(job.id)}
            >
              <div>
                <div className="font-medium">{job.name}</div>
                <div className="text-xs text-gray-500">{job.status}</div>
              </div>
              <button
                className="ml-2 text-red-500 hover:text-red-700 disabled:opacity-50"
                title="Delete job"
                disabled={deletingId === job.id}
                onClick={e => handleDelete(job.id, e)}
              >
                🗑️
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
};

export default JobListSidebar; 