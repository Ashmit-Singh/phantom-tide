// ─── Reconciliation Store ──────────────────────────────────────────────────
// Tracks Engine 1 vs Engine 2 reconciliation results, agreement history,
// and per-vessel raw vs reconciled score timelines for the Analytics tab.

import { create } from "zustand"
import type { ReconciliationOutput } from "@/types/dual-engine"

interface AgreementPoint {
  timestamp: number
  agreement: number // 0–100 percentage
}

interface RawVsReconciledPoint {
  timestamp: number
  raw: number
  reconciled: number
}

interface ReconciliationState {
  /** Latest reconciliation output per vessel. */
  reconciliationByMmsi: Record<string, ReconciliationOutput>

  /** Rolling agreement rate history for the Analytics chart. */
  agreementHistory: AgreementPoint[]

  /** Per-vessel raw vs reconciled score timeline. */
  rawVsReconciled: Record<string, RawVsReconciledPoint[]>

  // ─── Actions ─────────────────────────────────────────────────────────

  setReconciliation: (mmsi: string, result: ReconciliationOutput) => void
  pushAgreementPoint: (agreement: number) => void
  pushRawVsReconciled: (
    mmsi: string,
    raw: number,
    reconciled: number,
  ) => void
  clearAll: () => void
}

const MAX_AGREEMENT_HISTORY = 500
const MAX_RVR_PER_VESSEL = 200

export const useReconciliationStore = create<ReconciliationState>(
  (set) => ({
    reconciliationByMmsi: {},
    agreementHistory: [],
    rawVsReconciled: {},

    setReconciliation: (mmsi, result) =>
      set((state) => ({
        reconciliationByMmsi: {
          ...state.reconciliationByMmsi,
          [mmsi]: result,
        },
      })),

    pushAgreementPoint: (agreement) =>
      set((state) => ({
        agreementHistory: [
          ...state.agreementHistory,
          { timestamp: Date.now(), agreement },
        ].slice(-MAX_AGREEMENT_HISTORY),
      })),

    pushRawVsReconciled: (mmsi, raw, reconciled) =>
      set((state) => {
        const prev = state.rawVsReconciled[mmsi] || []
        return {
          rawVsReconciled: {
            ...state.rawVsReconciled,
            [mmsi]: [
              ...prev,
              { timestamp: Date.now(), raw, reconciled },
            ].slice(-MAX_RVR_PER_VESSEL),
          },
        }
      }),

    clearAll: () =>
      set({
        reconciliationByMmsi: {},
        agreementHistory: [],
        rawVsReconciled: {},
      }),
  }),
)

// ─── Selectors ─────────────────────────────────────────────────────────────

export const selectReconciliation = (mmsi: string) =>
  (state: ReconciliationState) => state.reconciliationByMmsi[mmsi]

export const selectAgreementHistory = (state: ReconciliationState) =>
  state.agreementHistory

export const selectRawVsReconciled = (mmsi: string) =>
  (state: ReconciliationState) => state.rawVsReconciled[mmsi] || []
