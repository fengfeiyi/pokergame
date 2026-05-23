import { AppProvider, useApp } from './store/gameStore';
import LoginScreen from './components/LoginScreen';
import StartScreen from './components/StartScreen';
import GameTable from './components/GameTable';
import ResultScreen from './components/ResultScreen';
import ErrorBoundary from './components/ErrorBoundary';

function AppContent() {
  const { state } = useApp();

  switch (state.screen) {
    case 'login':
      return <LoginScreen />;
    case 'start':
      return <StartScreen />;
    case 'game':
      return <GameTable />;
    case 'result':
      return <ResultScreen />;
    default:
      return <LoginScreen />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}