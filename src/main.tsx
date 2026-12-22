import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ErrorBoundary } from '@/components/errors/ErrorBoundary'
import { AuthProvider } from '@/contexts/AuthContext'
import { startColorScheme } from '@/hooks/useColorScheme'
import { FEATURES } from '@/lib/features'
import { applyTypeSwitches } from '@/lib/typeSwitches'
import { applySharedLook } from '@/lib/sharedLook'
import { applyCalmSurfaces } from '@/lib/calmSurfaces'
import { retireConsoleWorker } from '@/areas/workspace/retireWorker'
import { reloadOnStaleChunk } from '@/lib/reloadOnStaleChunk'
import App from './App.tsx'
import './index.css'

// A tab left open across a deploy asks for page files the new build no
// longer serves; reload such a tab once, so it picks up the new build. No
// switch governs it: what a visitor sees changes only when a file fails to
// load, as src/lib/reloadOnStaleChunk.ts sets out.
reloadOnStaleChunk()

// With the console's offline switch off, a worker left from when it was on is retired, once per load; see
// src/areas/workspace/retireWorker.ts. Not in the accessibility test build, whose console fixture runs the worker with
// the switch off, to test it; test/unit/offline-app.test.ts tests the retiring itself.
if (!FEATURES.consoleOutbox && import.meta.env.MODE !== 'a11y') void retireConsoleWorker()

// The new look's tokens apply only under data-look="new" (src/index.css).
// The head script vite.config.ts adds sets it before the first paint as
// well; setting it here too keeps the page right if that script did not run.
if (FEATURES.newLook) {
  document.documentElement.setAttribute('data-look', 'new')
  startColorScheme()
}

// The type switches' attributes (src/lib/typeSwitches.ts), written before the first render so the first paint is in the
// right type. Neither is written with its switch off.
applyTypeSwitches(document.documentElement, FEATURES, window.location.pathname)

// The shared look's attributes (src/lib/sharedLook.ts), written before the first render for the same reason. None is
// written with its switch off.
applySharedLook(document.documentElement, FEATURES)

// Calmer surfaces' attribute (src/lib/calmSurfaces.ts), written before the first render for the same reason. It is not
// written with the switch off.
applyCalmSurfaces(document.documentElement, FEATURES)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  </StrictMode>,
)