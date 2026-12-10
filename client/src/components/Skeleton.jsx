import React from 'react';

export function SkeletonCards({ count = 4 }) {
  return (
    <div className={count === 3 ? 'grid-3' : 'grid-4'} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton skeleton-line-sm" />
          <div className="skeleton" style={{ height: '26px', width: '50%' }} />
          <div className="skeleton skeleton-line" style={{ width: '80%' }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 6, cols = 5 }) {
  return (
    <div className="table-wrapper" aria-busy="true" aria-label="Loading table">
      <table className="data-table">
        <thead>
          <tr>
            {Array.from({ length: cols }, (_, c) => (
              <th key={c}>
                <div className="skeleton skeleton-line-sm" style={{ width: '70%' }} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }, (_, c) => (
                <td key={c}>
                  <div
                    className="skeleton skeleton-line"
                    style={{ width: c === 0 ? '50%' : c === cols - 1 ? '65%' : '85%' }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
