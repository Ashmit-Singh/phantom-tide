import type { ReactNode } from "react"
import { Component } from "react"
import { useQueryClient } from "@tanstack/react-query"

type Region = "map" | "sidebar" | "brief" | "nav"

interface SentinelErrorBoundaryProps {
  region: Region
  children: ReactNode
}

interface SentinelErrorBoundaryState {
  hasError: boolean
}

class SentinelErrorBoundaryBase extends Component<
  SentinelErrorBoundaryProps & { onRetryBrief: () => void },
  SentinelErrorBoundaryState
> {
  state: SentinelErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error) {
    console.error(`[sentinel:${this.props.region}]`, error)
  }

  private handleRefresh = () => {
    window.location.reload()
  }

  private handleRetryBrief = () => {
    this.setState({ hasError: false })
    this.props.onRetryBrief()
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    if (this.props.region === "map") {
      return (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 text-white">
          <div className="text-center">
            <p className="mb-3 text-sm">Map unavailable - refresh to retry</p>
            <button className="rounded bg-white/10 px-3 py-2 text-sm hover:bg-white/20" onClick={this.handleRefresh}>
              Refresh
            </button>
          </div>
        </div>
      )
    }

    if (this.props.region === "brief") {
      return (
        <div className="flex h-full items-center justify-center p-6">
          <div className="text-center">
            <p className="mb-3 text-sm text-slate-300">Brief generation failed - retry</p>
            <button className="rounded bg-white/10 px-3 py-2 text-sm text-white hover:bg-white/20" onClick={this.handleRetryBrief}>
              Retry
            </button>
          </div>
        </div>
      )
    }

    if (this.props.region === "sidebar") {
      return (
        <div className="flex h-full items-center justify-center border-r border-white/10 bg-[#0a0d14] p-6 text-sm text-slate-400">
          Alert feed offline
        </div>
      )
    }

    return (
      <div className="flex h-12 items-center border-b border-white/10 px-4 text-sm text-slate-300">
        SENTINEL
      </div>
    )
  }
}

export function SentinelErrorBoundary({ region, children }: SentinelErrorBoundaryProps) {
  const queryClient = useQueryClient()

  return (
    <SentinelErrorBoundaryBase
      region={region}
      onRetryBrief={() => {
        queryClient.invalidateQueries({ queryKey: ["intel-brief"] })
      }}
    >
      {children}
    </SentinelErrorBoundaryBase>
  )
}
