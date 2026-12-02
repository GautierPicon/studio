import { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import MobileNotice from './app/MobileNotice';
import { useIsMobile } from './app/hooks/useIsMobile';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/layout.css';
import './styles/timeline.css';
import './styles/mobile.css';

const App = lazy(() => import('./app/App'));

function Root() {
  return useIsMobile() ? <MobileNotice /> : <Suspense fallback={null}><App /></Suspense>;
}

ReactDOM.createRoot(document.getElementById('root')!).render(<Root />);
