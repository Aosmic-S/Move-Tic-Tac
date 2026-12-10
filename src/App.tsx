import ClientApp from '../client/App';
import { ErrorBoundary } from '../client/components/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary>
      <ClientApp />
    </ErrorBoundary>
  );
}
