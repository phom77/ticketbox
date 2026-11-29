import { Navigate, useSearchParams } from 'react-router-dom';
import { OperatingPerformance } from './OperatingPerformance';
import { PerformanceDirectory } from './PerformanceDirectory';
import { indexUrl } from './performanceOperationsShared';
import '../organizer/scheduling/scheduling.css';
import './PerformanceOperationsPage.css';

export function PerformanceOperationsPage() {
  const [params] = useSearchParams();
  const selection = params.get('performance');
  const query = (params.get('q') ?? '').slice(0, 200);
  const page = Math.max(0, Number.parseInt(params.get('page') ?? '1', 10) - 1 || 0);
  // Schedule requests moved to the review queue; keep old deep links working.
  if (params.get('tab') === 'requests')
    return <Navigate to="/admin/event-review?tab=schedule" replace />;
  if (selection) {
    return (
      <OperatingPerformance
        key={selection}
        id={selection}
        requestId={params.get('request') ?? undefined}
        back={indexUrl(query, page)}
      />
    );
  }
  return <PerformanceDirectory key={query + ':' + page} query={query} page={page} />;
}
