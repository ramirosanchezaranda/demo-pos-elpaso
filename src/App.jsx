import './App.css';
import PosMaxikiosco from './components/PosMaxikiosco';
import Historial from './pages/Historial';
import DiagnosticoProductos from './components/DiagnosticoProductos';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { useEffect } from 'react';
import { initializeDatabase } from './services/migrationService';
import { TooltipProvider } from './components/ui/Tooltip';

function App() {
  useEffect(() => {
    // Inicializar base de datos con datos principales
    initializeDatabase().then((result) => {
      console.log('[App] Resultado de inicialización:', result);
    });
  }, []);

  return (
    <TooltipProvider delayDuration={200}>
      <BrowserRouter>
        <div className="min-h-screen bg-background">
          {/* Skip link para accesibilidad */}
          <a href="#main-content" className="skip-link">
            Saltar al contenido principal
          </a>
          
          <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            <div className="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
                  ELPASO MAXIKIOSCO
                </h1>
                <span className="text-xs text-muted-foreground px-2 py-1 bg-muted rounded-full">
                  Sistema POS
                </span>
              </div>
            </div>
          </header>
          
          <main id="main-content" className="flex-1">
            <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
              <div className="bg-card rounded-xl border border-border shadow-sm p-4 sm:p-6">
                <Routes>
                  <Route path="/" element={<PosMaxikiosco />} />
                  <Route path="/historial" element={<Historial />} />
                  <Route path="/diagnostico" element={<DiagnosticoProductos />} />
                </Routes>
              </div>
            </div>
          </main>
        </div>
      </BrowserRouter>
    </TooltipProvider>
  );
}

export default App;
