export type TenantMode = "operational" | "demo" | "training" | "test"

const rawTenantMode = import.meta.env.VITE_TENANT_MODE

export const tenantMode: TenantMode =
  rawTenantMode === "operational" || rawTenantMode === "demo" || rawTenantMode === "training" || rawTenantMode === "test"
    ? rawTenantMode
    : "demo"

export const isOperationalTenant = tenantMode === "operational"
export const isDemoTenant = tenantMode === "demo"
export const feedLossTimeoutMs = Number(import.meta.env.VITE_FEED_LOSS_TIMEOUT_MS || "10000")
