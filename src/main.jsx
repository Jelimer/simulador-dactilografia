import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import storageService from './services/storage/storageService.js'

try {
  storageService.runMigrations();
} catch {
  // Silencioso: no bloquear el arranque si localStorage falla o está restringido
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary fallbackTitle="Error crítico en el Simulador de Dactilografía" fallbackMessage="Ocurrió un error inesperado al iniciar la aplicación. Por favor recargue la página. Sus datos y configuración guardados se encuentran a salvo.">
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

