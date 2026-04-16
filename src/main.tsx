import { StrictMode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createRoot } from "react-dom/client"
import * as Sentry from "@sentry/react"
import App from "./App"
import "./index.css"

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.MODE,
  tracesSampleRate: 0.1,
  beforeSend(event) {
    if (event.extra) {
      delete event.extra.mmsi
      delete event.extra.lat
      delete event.extra.lng
    }
    return event
  },
})

const queryClient = new QueryClient()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Sentry.ErrorBoundary fallback={<p className="p-4 text-sm text-slate-300">Application error. Refresh to recover.</p>}>
        <App />
      </Sentry.ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
)
