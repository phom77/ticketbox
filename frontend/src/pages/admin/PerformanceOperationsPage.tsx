import { Navigate, useSearchParams } from 'react-router-dom';
import { OperatingPerformance } from './OperatingPerformance';
import { PerformanceDirectory } from './PerformanceDirectory';
import { indexUrl } from './performanceOperationsShared';
import '../organizer/scheduling/scheduling.css';
import './PerformanceOperationsPage.css';

const actions = ['postpone', 'cancel', 'resume'] as const;

export function PerformanceOperationsPage() {
  const [params] = useSearchParams();
  const selection = params.get('performance');
  const query = (params.get('q') ?? '').slice(0, 200);
  const action = actions.find((value) => value === params.get('action'));
  // Schedule requests moved to the review queue; keep old deep links working.
  if (params.get('tab') === 'requests')
    return <Navigate to="/admin/event-review?tab=schedule" replace />;
  if (selection) {
    return (
      <OperatingPerformance
        key={selection}
        id={selection}
        requestId={params.get('request') ?? undefined}
        action={action}
        back={indexUrl(query, 0)}
      />
    );
  }
  return <PerformanceDirectory />;
}
