import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { V2_ARCHITECTURE_SUMMARY } from "./architecture.js"
import { AI_CONTAINMENT_BLUEPRINT } from "./containment.js"
import {
  ARTIFACT_KINDS,
  EVENT_SCHEMAS,
  EVENT_TYPES,
  SOURCE_STATES,
  TOPIC_REGISTRY,
  validateEvent,
} from "./contracts.js"
import {
  DETERMINISTIC_CONFIDENCE_MODEL,
  DETERMINISTIC_RULES,
  REPLAY_AND_AUDIT_REQUIREMENTS,
  RULE_ENGINE_BOUNDARIES,
  RULE_ENGINE_RUNTIME,
} from "./rules.js"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export async function readSchemaSql() {
  return readFile(path.join(__dirname, "schema.sql"), "utf8")
}

export function buildBlueprintPayload() {
  return {
    architecture: V2_ARCHITECTURE_SUMMARY,
    containment: AI_CONTAINMENT_BLUEPRINT,
    topics: TOPIC_REGISTRY,
    schemaSubjects: TOPIC_REGISTRY.map(({ topic, schemaSubject }) => ({
      topic,
      schemaSubject,
    })),
    rules: {
      runtime: RULE_ENGINE_RUNTIME,
      boundaries: RULE_ENGINE_BOUNDARIES,
      confidenceModel: DETERMINISTIC_CONFIDENCE_MODEL,
      replayRequirements: REPLAY_AND_AUDIT_REQUIREMENTS,
      definitions: DETERMINISTIC_RULES,
    },
    contracts: {
      sourceStates: SOURCE_STATES,
      artifactKinds: ARTIFACT_KINDS,
      eventTypes: EVENT_TYPES,
      schemas: EVENT_SCHEMAS,
    },
  }
}

export function validateBlueprintEvent(event, tenantContext = {}) {
  return validateEvent(event, tenantContext)
}
