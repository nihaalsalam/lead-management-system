import React from 'react';
import { Globe, Share2, Users } from 'lucide-react';

export const STATUS_OPTIONS = ['New', 'Contacted', 'Converted', 'Lost'];
export const SOURCE_OPTIONS = ['Website', 'Social Media', 'Referral'];

export function StatusBadge({ status }) {
  const normalized = (status || 'new').toLowerCase();
  return <span className={`badge badge-${normalized}`}>{status}</span>;
}

export function SourceBadge({ source }) {
  const icon =
    source === 'Website' ? (
      <Globe size={12} />
    ) : source === 'Social Media' ? (
      <Share2 size={12} />
    ) : (
      <Users size={12} />
    );

  return (
    <span className="badge badge-source">
      {icon}
      {source}
    </span>
  );
}
