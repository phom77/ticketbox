import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PerformanceOperationsPage } from './PerformanceOperationsPage';

vi.mock('./PerformanceDirectory', () => ({ PerformanceDirectory: () => <p>directory</p> }));
vi.mock('./OperatingPerformance', () => ({ OperatingPerformance: () => <p>operating</p> }));

function Where() {
  const location = useLocation();
  return <p>{location.pathname + location.search}</p>;
}

describe('PerformanceOperationsPage', () => {
  it('sends the old requests tab to the review queue', () => {
    render(
      <MemoryRouter initialEntries={['/admin/performance-operations?tab=requests']}>
        <Routes>
          <Route path="/admin/performance-operations" element={<PerformanceOperationsPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('/admin/event-review?tab=schedule')).toBeInTheDocument();
  });
});
