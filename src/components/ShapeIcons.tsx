import React from 'react';
import { ShapeKind } from '../types/whiteboard';

interface ShapeIconProps {
  kind: ShapeKind;
  className?: string;
}

export const ShapeIcon: React.FC<ShapeIconProps> = ({ kind, className = 'w-5 h-5' }) => {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {kind === 'line' && <line x1="4" y1="19" x2="20" y2="5" />}
      {kind === 'parallel' && (
        <>
          <line x1="4" y1="14" x2="18" y2="4" />
          <line x1="6" y1="20" x2="20" y2="10" />
        </>
      )}
      {kind === 'perpendicular' && (
        <>
          <line x1="3" y1="19" x2="21" y2="19" />
          <line x1="12" y1="4" x2="12" y2="19" />
          <polyline points="12,14 17,14 17,19" />
        </>
      )}
      {kind === 'circle' && <circle cx="12" cy="12" r="8" />}
      {kind === 'ellipse' && <ellipse cx="12" cy="12" rx="9" ry="5.5" />}
      {kind === 'triangle' && <polygon points="12,4 21,19 3,19" />}
      {kind === 'square' && <rect x="5" y="5" width="14" height="14" />}
      {kind === 'rect' && <rect x="3" y="6" width="18" height="12" />}
      {kind === 'polygon' && <polygon points="12,3 20,9 17,19 7,19 4,9" />}
      {kind === 'cube' && (
        <>
          <rect x="4" y="8" width="11" height="11" />
          <polyline points="4,8 9,4 20,4 20,15 15,19" />
          <line x1="15" y1="8" x2="20" y2="4" />
          <line x1="9" y1="4" x2="9" y2="15" strokeDasharray="2 2" opacity={0.55} />
          <line x1="4" y1="19" x2="9" y2="15" strokeDasharray="2 2" opacity={0.55} />
          <line x1="9" y1="15" x2="20" y2="15" strokeDasharray="2 2" opacity={0.55} />
        </>
      )}
      {kind === 'cuboid' && (
        <>
          <rect x="3" y="9" width="13" height="10" />
          <polyline points="3,9 8,5 21,5 21,15 16,19" />
          <line x1="16" y1="9" x2="21" y2="5" />
          <line x1="8" y1="5" x2="8" y2="15" strokeDasharray="2 2" opacity={0.55} />
          <line x1="3" y1="19" x2="8" y2="15" strokeDasharray="2 2" opacity={0.55} />
          <line x1="8" y1="15" x2="21" y2="15" strokeDasharray="2 2" opacity={0.55} />
        </>
      )}
      {kind === 'pyramid' && (
        <>
          <line x1="11" y1="3" x2="3" y2="19" />
          <line x1="11" y1="3" x2="15" y2="20" />
          <line x1="11" y1="3" x2="21" y2="16" />
          <line x1="3" y1="19" x2="15" y2="20" />
          <line x1="15" y1="20" x2="21" y2="16" />
          <line x1="11" y1="3" x2="9" y2="15" strokeDasharray="2 2" opacity={0.55} />
          <line x1="3" y1="19" x2="9" y2="15" strokeDasharray="2 2" opacity={0.55} />
          <line x1="9" y1="15" x2="21" y2="16" strokeDasharray="2 2" opacity={0.55} />
        </>
      )}
      {kind === 'prism' && (
        <>
          <polygon points="12,3 5,8 19,7" />
          <line x1="5" y1="8" x2="5" y2="19" />
          <line x1="19" y1="7" x2="19" y2="18" />
          <line x1="5" y1="19" x2="19" y2="18" />
          <line x1="12" y1="3" x2="12" y2="14" strokeDasharray="2 2" opacity={0.55} />
          <line x1="5" y1="19" x2="12" y2="14" strokeDasharray="2 2" opacity={0.55} />
          <line x1="12" y1="14" x2="19" y2="18" strokeDasharray="2 2" opacity={0.55} />
        </>
      )}
      {kind === 'cylinder' && (
        <>
          <ellipse cx="12" cy="6" rx="7" ry="2.8" />
          <line x1="5" y1="6" x2="5" y2="18" />
          <line x1="19" y1="6" x2="19" y2="18" />
          <path d="M 5 18 A 7 2.8 0 0 0 19 18" />
          <path d="M 5 18 A 7 2.8 0 0 1 19 18" strokeDasharray="2 2" opacity={0.55} />
        </>
      )}
    </svg>
  );
};
