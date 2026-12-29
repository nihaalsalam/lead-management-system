import React from 'react';

export default function StatCard({ label, value, icon: Icon, tone = 'blue', helper }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {Icon && (
          <div className={`stat-icon ${tone}`}>
            <Icon size={17} />
          </div>
        )}
      </div>
      <div className="stat-value">{value}</div>
      {helper && <div className="stat-helper">{helper}</div>}
    </div>
  );
}
