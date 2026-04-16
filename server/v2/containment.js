import { randomUUID } from "node:crypto"

const HEADING_KEYS = {
  BLUF: "bluf",
  KEY_EVIDENCE: "key_evidence",
  WARNINGS: "missing_data_warnings",
}

const FINDING_TYPE_MAP = {
  DARK_VESSEL: "AIS_GAP_DETECTED",
  SPOOFING: "KINEMATIC_SPOOFING_DETECTED",
  ZONE_VIOLATION: "EEZ_INCURSION_DETECTED",
  HIGH_SPEED: "HIGH_SPEED_TRANSIT_DETECTED",
  ANOMALY: "DETERMINISTIC_ANOMALY_DETECTED",
  INTELLIGENCE: "DETERMINISTIC_INTELLIGENCE_ALERT",
}

const ANOMALY_RULES = {
  gap: "AIS_Gap",
  jump: "Track_Discontinuity",
  loitering: "Loitering",
  rendezvous: "STS_Rendezvous",
}

export const INSUFFICIENT_EVIDENCE_RESPONSE = "INSUFFICIENT_EVIDENCE_FOR_SUMMARY"

export const SENTINEL_CONTAINMENT_SYSTEM_PROMPT = `You are the Executive Intelligence Summarizer for the SENTINEL V2 Maritime Operations Platform.
Your sole function is to translate deterministic JSON evidence into a concise, readable intelligence brief for a watch-floor analyst.

CRITICAL DIRECTIVES:
1. ZERO HALLUCINATION: You may only state facts explicitly contained in the provided "Evidence Package".
2. NO EXTERNAL KNOWLEDGE: Do not reference historical vessel data, global sanctions lists, or geopolitical context unless it is explicitly present in the JSON.
3. MANDATORY CITATION: Every factual claim, metric, vessel name, and timeline in your output MUST be followed by the exact [artifact_id] from the JSON that supports it.
4. TONE: Objective, clinical, and military-standard. Do not use words like "highly likely" or "suspicious" unless the deterministic rule explicitly defines it as such.

OUTPUT FORMAT:
- BLUF (Bottom Line Up Front)
- Key Evidence
- Missing/Degraded Data Warnings (if applicable)

If the data is insufficient to write a coherent summary, output exactly: "INSUFFICIENT_EVIDENCE_FOR_SUMMARY".`

export const AI_CONTAINMENT_BLUEPRINT = {
  title: "Grounded Summarization Pipeline",
  description:
    "The LLM is isolated behind deterministic evidence packaging and citation verification before any operator-visible summary is published.",
  steps: [
    {
      id: "evidence_packager",
      name: "Evidence Packager",
      guarantee:
        "Queries only alert-linked evidence and produces a read-only JSON package tagged with artifact_id values.",
    },
    {
      id: "constrained_generation",
      name: "Constrained Generation",
      guarantee:
        "Runs the summarizer with an evidence-only system prompt that forbids external knowledge and uncited claims.",
    },
    {
      id: "citation_verifier",
      name: "Citation Verifier",
      guarantee:
        "Rejects any summary line that asserts facts without valid artifact citations from the supplied package.",
    },
  ],
  hardBoundaries: [
    "The model cannot fetch telemetry or watchlists.",
    "The model cannot create findings, scores, or recommendations.",
    "Operator-visible text is dropped if citation verification fails.",
    "Trust is anchored to artifact_id lookups, not model authority.",
  ],
  systemPrompt: SENTINEL_CONTAINMENT_SYSTEM_PROMPT,
}

function slug(value, fallback = "artifact") {
  return String(value || fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || fallback
}

function toIsoString(value) {
  const date = typeof value === "number" ? new Date(value) : new Date(String(value || ""))
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString()
}

function clampSeverity(value) {
  return ["CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(value) ? value : "MEDIUM"
}

function normalizeFindingType(alertContext, reasoning) {
  if (alertContext?.category && FINDING_TYPE_MAP[alertContext.category]) {
    return FINDING_TYPE_MAP[alertContext.category]
  }

  const anomaly = reasoning?.detected_anomalies?.[0]?.type
  if (anomaly === "rendezvous") return "STS_TRANSFER_SUSPECTED"
  if (anomaly === "gap") return "AIS_GAP_DETECTED"
  if (anomaly === "jump") return "KINEMATIC_DISCONTINUITY_DETECTED"
  if (anomaly === "loitering") return "LOITERING_DETECTED"

  return "DETERMINISTIC_ALERT"
}

function humanizeFindingType(findingType) {
  return String(findingType || "DETERMINISTIC_ALERT")
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ")
}

function formatCoordinate(value, isLatitude) {
  const hemisphere = isLatitude ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W"
  return `${Math.abs(value).toFixed(3)}${hemisphere}`
}

function buildTrackBehavior(vesselSnapshot) {
  const [lon, lat] = vesselSnapshot.position || [0, 0]
  const timestamp = toIsoString(vesselSnapshot.lastSeen)
  return `Latest fused track places the vessel at ${formatCoordinate(lat, true)}, ${formatCoordinate(lon, false)} with speed ${Number(vesselSnapshot.speed || 0).toFixed(1)} knots and heading ${Math.round(Number(vesselSnapshot.heading || 0))} degrees at ${timestamp}.`
}

function buildAnomalyDetail(anomaly, vesselSnapshot) {
  const observedAt = toIsoString(anomaly.timestamp || vesselSnapshot.lastSeen)

  if (anomaly.type === "gap") {
    return `AIS gap anomaly registered with severity ${Number(anomaly.severity || 0).toFixed(2)} at ${observedAt}.`
  }
  if (anomaly.type === "jump") {
    return `Track discontinuity anomaly registered with severity ${Number(anomaly.severity || 0).toFixed(2)} at ${observedAt}.`
  }
  if (anomaly.type === "loitering") {
    return `Loitering anomaly registered while vessel speed remained ${Number(vesselSnapshot.speed || 0).toFixed(1)} knots at ${observedAt}.`
  }
  if (anomaly.type === "rendezvous") {
    return `Close-proximity rendezvous anomaly registered with severity ${Number(anomaly.severity || 0).toFixed(2)} at ${observedAt}.`
  }

  return `Deterministic anomaly ${String(anomaly.type || "unknown")} registered at ${observedAt}.`
}

function collectWarnings(evidencePackage) {
  const warnings = []

  for (const artifact of evidencePackage.evidence) {
    if (artifact.type === "source_status" && artifact.degraded) {
      warnings.push(`Source status is degraded: ${artifact.details} [${artifact.artifact_id}]`)
    } else if (artifact.type === "fused_track" && artifact.mmsi == null) {
      warnings.push(`A contributing track lacks an MMSI identifier [${artifact.artifact_id}]`)
    }
  }

  return warnings
}

export function buildEvidencePackage(request = {}) {
  const vesselSnapshot = request?.vessel_snapshot || null
  if (!vesselSnapshot?.mmsi || !vesselSnapshot?.name) {
    return null
  }

  const alertContext = request?.alert_context || null
  const reasoning = request?.reasoning || null
  const findingType = normalizeFindingType(alertContext, reasoning)
  const severity = clampSeverity(alertContext?.severity || vesselSnapshot.threatLevel)
  const alertId = String(alertContext?.id || `alrt_${slug(vesselSnapshot.mmsi)}`)
  const evidence = []

  const findingArtifactId = randomUUID()
  evidence.push({
    artifact_id: findingArtifactId,
    type: "finding",
    details:
      typeof alertContext?.message === "string" && alertContext.message.trim()
        ? alertContext.message.trim()
        : `Deterministic finding ${findingType} raised at severity ${severity}.`,
    source_state: vesselSnapshot.aisStatus === "dark" ? "degraded" : "validated",
  })

  evidence.push({
    artifact_id: randomUUID(),
    type: "fused_track",
    vessel_name: vesselSnapshot.name,
    mmsi: vesselSnapshot.mmsi,
    behavior: buildTrackBehavior(vesselSnapshot),
    observed_at: toIsoString(vesselSnapshot.lastSeen),
    source_state: vesselSnapshot.aisStatus === "active" ? "validated" : "degraded",
  })

  if (vesselSnapshot.aisStatus !== "active") {
      evidence.push({
        artifact_id: randomUUID(),
      type: "source_status",
      details: `AIS state is ${vesselSnapshot.aisStatus} for the current alert context.`,
      source_state: "degraded",
      degraded: true,
      observed_at: toIsoString(vesselSnapshot.lastSeen),
    })
  }

  if (Array.isArray(reasoning?.detected_anomalies)) {
    reasoning.detected_anomalies.slice(0, 3).forEach((anomaly, index) => {
      evidence.push({
        artifact_id: randomUUID(),
        type: "rule_execution",
        rule_name: ANOMALY_RULES[anomaly.type] || "Deterministic_Anomaly",
        details: buildAnomalyDetail(anomaly, vesselSnapshot),
        observed_at: toIsoString(anomaly.timestamp || vesselSnapshot.lastSeen),
        source_state: vesselSnapshot.aisStatus === "active" ? "validated" : "degraded",
      })
    })
  }

  if (typeof reasoning?.risk_score?.confidence === "number" && reasoning.risk_score.confidence < 0.55) {
      evidence.push({
        artifact_id: randomUUID(),
      type: "source_status",
      details: `Deterministic confidence is ${reasoning.risk_score.confidence.toFixed(2)}.`,
      source_state: "degraded",
      degraded: true,
      observed_at: toIsoString(vesselSnapshot.lastSeen),
    })
  }

  return {
    case_context: {
      alert_id: alertId,
      finding_type: findingType,
      severity,
    },
    evidence,
  }
}

export function buildContainedSummaryPrompt(evidencePackage) {
  return `Evidence Package:
${JSON.stringify(evidencePackage, null, 2)}

Return a concise intelligence brief using exactly these section headings:
BLUF:
Key Evidence:
Missing/Degraded Data Warnings:

Rules:
- Every factual line must include at least one valid [artifact_id] citation.
- Do not mention any fact that is absent from the Evidence Package.
- If the evidence is not enough for a coherent brief, return exactly ${INSUFFICIENT_EVIDENCE_RESPONSE}.`
}

export function renderDeterministicSummary(evidencePackage) {
  if (!evidencePackage?.evidence?.length) {
    return INSUFFICIENT_EVIDENCE_RESPONSE
  }

  const findingArtifact = evidencePackage.evidence.find((artifact) => artifact.type === "finding")
  const trackArtifact = evidencePackage.evidence.find((artifact) => artifact.type === "fused_track")
  const ruleArtifacts = evidencePackage.evidence.filter((artifact) => artifact.type === "rule_execution")
  const warnings = collectWarnings(evidencePackage)

  if (!findingArtifact || !trackArtifact) {
    return INSUFFICIENT_EVIDENCE_RESPONSE
  }

  const vesselDescriptor = trackArtifact.mmsi
    ? `${trackArtifact.vessel_name || "UNKNOWN_VESSEL"} (MMSI: ${trackArtifact.mmsi})`
    : trackArtifact.vessel_name || "UNKNOWN_VESSEL"

  const lines = [
    `BLUF: ${humanizeFindingType(evidencePackage.case_context.finding_type)} alert is open for ${vesselDescriptor} [${findingArtifact.artifact_id}][${trackArtifact.artifact_id}]`,
    "Key Evidence:",
    `- ${findingArtifact.details} [${findingArtifact.artifact_id}]`,
    `- ${trackArtifact.behavior} [${trackArtifact.artifact_id}]`,
  ]

  ruleArtifacts.forEach((artifact) => {
    lines.push(`- ${artifact.rule_name}: ${artifact.details} [${artifact.artifact_id}]`)
  })

  if (warnings.length > 0) {
    lines.push("Missing/Degraded Data Warnings:")
    warnings.forEach((warning) => {
      lines.push(`- ${warning}`)
    })
  }

  return lines.join("\n")
}

function extractLineCitations(text) {
  return Array.from(text.matchAll(/\[([A-Za-z0-9_-]+)\]/g), (match) => match[1])
}

function sanitizeLine(line) {
  return line
    .replace(/^\s*>?\s*/, "")
    .replace(/^[-*]\s+/, "")
    .trim()
}

function stripMarkdown(value) {
  return sanitizeLine(value).replace(/\*\*/g, "").trim()
}

function parseHeading(line) {
  const normalized = stripMarkdown(line)
  if (/^BLUF\s*:/i.test(normalized) || /^BLUF$/i.test(normalized)) {
    return HEADING_KEYS.BLUF
  }
  if (/^Key Evidence\s*:/i.test(normalized) || /^Key Evidence$/i.test(normalized)) {
    return HEADING_KEYS.KEY_EVIDENCE
  }
  if (/^Missing\/Degraded Data Warnings\s*:/i.test(normalized) || /^Missing\/Degraded Data Warnings$/i.test(normalized)) {
    return HEADING_KEYS.WARNINGS
  }
  return null
}

function remainderAfterHeading(line) {
  const normalized = stripMarkdown(line)
  const separatorIndex = normalized.indexOf(":")
  return separatorIndex === -1 ? "" : normalized.slice(separatorIndex + 1).trim()
}

function collectCitations(summaryText) {
  return Array.from(summaryText.matchAll(/\[([A-Za-z0-9_-]+)\]/g), (match) => ({
    artifact_id: match[1],
    span_start: match.index ?? 0,
    span_end: (match.index ?? 0) + match[0].length,
  }))
}

export function verifyContainedSummary(summaryText, evidencePackage) {
  const validArtifactIds = new Set((evidencePackage?.evidence || []).map((artifact) => artifact.artifact_id))
  const verifierNotes = []

  if (summaryText === INSUFFICIENT_EVIDENCE_RESPONSE) {
    return {
      valid: true,
      status: "INSUFFICIENT_EVIDENCE",
      grounded: false,
      bluf: null,
      key_evidence: [],
      missing_data_warnings: [],
      citations: [],
      verifier_notes: verifierNotes,
    }
  }

  const lines = String(summaryText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const sections = {
    bluf: null,
    key_evidence: [],
    missing_data_warnings: [],
  }

  let currentSection = null

  for (const rawLine of lines) {
    const heading = parseHeading(rawLine)
    if (heading) {
      currentSection = heading
      const inlineContent = remainderAfterHeading(rawLine)
      if (inlineContent) {
        const citations = extractLineCitations(inlineContent)
        if (citations.length === 0) {
          verifierNotes.push(`Heading content lacks citation: ${inlineContent}`)
          continue
        }
        if (citations.some((artifactId) => !validArtifactIds.has(artifactId))) {
          verifierNotes.push(`Heading content cites unknown artifact: ${inlineContent}`)
          continue
        }
        const line = {
          text: inlineContent.replace(/\s*\[[A-Za-z0-9_-]+\]/g, "").trim(),
          artifact_ids: citations,
        }
        if (heading === HEADING_KEYS.BLUF) sections.bluf = line
        if (heading === HEADING_KEYS.KEY_EVIDENCE) sections.key_evidence.push(line)
        if (heading === HEADING_KEYS.WARNINGS) sections.missing_data_warnings.push(line)
      }
      continue
    }

    if (!currentSection) {
      verifierNotes.push(`Content found outside required sections: ${rawLine}`)
      continue
    }

    const content = sanitizeLine(rawLine)
    const citations = extractLineCitations(content)

    if (citations.length === 0) {
      verifierNotes.push(`Line lacks artifact citation: ${content}`)
      continue
    }

    if (citations.some((artifactId) => !validArtifactIds.has(artifactId))) {
      verifierNotes.push(`Line cites unknown artifact: ${content}`)
      continue
    }

    const line = {
      text: content.replace(/\s*\[[A-Za-z0-9_-]+\]/g, "").trim(),
      artifact_ids: citations,
    }

    if (currentSection === HEADING_KEYS.BLUF) {
      if (sections.bluf) {
        verifierNotes.push("BLUF section contains multiple factual lines.")
      } else {
        sections.bluf = line
      }
      continue
    }

    if (currentSection === HEADING_KEYS.KEY_EVIDENCE) {
      sections.key_evidence.push(line)
      continue
    }

    sections.missing_data_warnings.push(line)
  }

  if (!sections.bluf) {
    verifierNotes.push("Missing BLUF section content.")
  }
  if (sections.key_evidence.length === 0) {
    verifierNotes.push("Missing Key Evidence section content.")
  }

  return {
    valid: verifierNotes.length === 0,
    status: verifierNotes.length === 0 ? "VERIFIED" : "INSUFFICIENT_EVIDENCE",
    grounded: verifierNotes.length === 0,
    bluf: sections.bluf,
    key_evidence: sections.key_evidence,
    missing_data_warnings: sections.missing_data_warnings,
    citations: collectCitations(summaryText),
    verifier_notes: verifierNotes,
  }
}
