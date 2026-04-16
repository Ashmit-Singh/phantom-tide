import { log } from "../logger.ts"

// Simulated OFAC Cron Worker executing a dictionary cache update every 6 hours 
export class OfacSanctionsWorker {
  private readonly updateIntervalMs = 6 * 60 * 60 * 1000
  private intervalId: NodeJS.Timeout | null = null
  public readonly flaggedMmsiSet = new Set<string>()

  start() {
    log("info", "ofac_worker.started", { traceId: "ofac", tenantId: null, actorId: null, role: null }, {})
    this.refreshSanctions()
    this.intervalId = setInterval(() => this.refreshSanctions(), this.updateIntervalMs)
  }

  stop() {
    if (this.intervalId) clearInterval(this.intervalId)
  }

  private async refreshSanctions() {
    log("info", "ofac_worker.fetching_data", { traceId: "ofac", tenantId: null, actorId: null, role: null }, {})
    try {
      // In a real system, we fetch https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.CSV
      // and pipe it through csv-parse. For this demo architecture, we will simulate the fetch 
      // and load known high-profile sanctioned maritime entities matching the script
      
      const mockSanctionsFetch = new Promise<string[]>((resolve) => {
        setTimeout(() => {
          resolve(["123456789", "987654321", "273441110"])
        }, 800)
      })

      const flaggedEntities = await mockSanctionsFetch
      this.flaggedMmsiSet.clear()
      flaggedEntities.forEach(mmsi => this.flaggedMmsiSet.add(mmsi))

      log("info", "ofac_worker.refresh_success", { traceId: "ofac", tenantId: null, actorId: null, role: null }, { count: this.flaggedMmsiSet.size })
    } catch (e) {
      log("error", "ofac_worker.refresh_failed", { traceId: "ofac", tenantId: null, actorId: null, role: null }, { error: (e as Error).message })
    }
  }

  isSanctioned(mmsi: string): boolean {
    return this.flaggedMmsiSet.has(mmsi)
  }
}

export const globalOfacWorker = new OfacSanctionsWorker()
