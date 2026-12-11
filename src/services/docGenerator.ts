import { resolveApiCredentials, buildGeminiUrlAndHeaders } from './apiKeyService';
import { extractTopologyFromXml } from './architectureAuditor';

const DOC_GENERATOR_INSTRUCTIONS = `You are a Principal Technical Writer and Cloud Architect.
Generate a comprehensive, publication-ready System Architecture Specification (Markdown) based on the provided draw.io XML diagram.

Include the following structured sections:
# System Architecture Specification: [System Title]

## 1. Executive Summary & Overview
High-level overview of the system, its primary purpose, and architectural paradigm (e.g. event-driven microservices, serverless, tiered web application).

## 2. Component Inventory & Dictionary
A clean markdown table of all components with Columns:
| Component | Type | Responsibility / Role |

## 3. Data Flow & Communication Lifecycle
Step-by-step description of how requests or events enter the system, traverse services, and persist or egress.

## 4. Reliability, High Availability & Scaling Strategy
Resilience patterns, caching layers, queue buffers, and redundancy mechanisms in the design.

## 5. Security & Threat Modeling Considerations
Network perimeter defenses, identity boundaries, encryption in-transit/at-rest, and recommendations.

## 6. Architecture Decision Records (ADR Summary)
Key architectural choices reflected in this design and their rationales.

Return ONLY pure, professional Markdown text.`;

export async function generateTechSpecDocument(
  xml: string,
  apiKey?: string
): Promise<string> {
  const { key: keyToUse, proxyUrl, hasCredentials } = await resolveApiCredentials(apiKey);

  if (hasCredentials) {
    const candidateModels = [
      'gemini-3-flash-preview',
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash',
    ];

    for (const model of candidateModels) {
      try {
        const { url, headers } = buildGeminiUrlAndHeaders(model, keyToUse, proxyUrl);
        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: DOC_GENERATOR_INSTRUCTIONS },
                  { text: `Diagram XML:\n${xml.slice(0, 15000)}` },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.2,
            },
          }),
        });

        if (!response.ok) {
          continue;
        }

        const data = await response.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw && raw.trim().length > 50) {
          return raw;
        }
      } catch (err) {
        console.warn(`DocGen Gemini model ${model} error:`, err);
      }
    }
  }

  // Graceful Local Deterministic Tech Spec Generator
  return generateDeterministicTechSpec(xml);
}

/**
 * Deterministic Fallback Generator when Gemini API is offline or unconfigured
 */
function generateDeterministicTechSpec(xml: string): string {
  const topology = extractTopologyFromXml(xml);
  const nonContainers = topology.nodes.filter((n) => !n.isContainer);

  const title = topology.nodes.length > 0 ? 'Enterprise Cloud Architecture Specification' : 'System Architecture Specification';

  return `# System Architecture Specification: ${title}

## 1. Executive Summary & Overview
This document provides the formal architecture specification for the system topology modeled in vish.al. 
The system comprises **${nonContainers.length} distinct service components** interacting across **${topology.edges.length} explicit communication channels**.

## 2. Component Inventory & Dictionary
| Component | Classification | Architectural Role |
| :--- | :--- | :--- |
${nonContainers
  .map(
    (n) =>
      `| **${n.label}** | \`${n.type}\` | ${
        n.type === 'perimeter'
          ? 'Perimeter Ingress & Security Gatekeeper'
          : n.type === 'gateway'
          ? 'API Routing, Rate Limiting & Auth Validation'
          : n.type === 'service'
          ? 'Core Business Logic & Processing Workload'
          : n.type === 'database'
          ? 'Stateful Persistence & Transaction Store'
          : n.type === 'queue'
          ? 'Asynchronous Event Buffer & Decoupling Rail'
          : 'Infrastructure Component'
      } |`
  )
  .join('\n')}

## 3. Data Flow & Communication Lifecycle
${
  topology.edges.length > 0
    ? topology.edges
        .map((e, idx) => {
          const src = topology.nodes.find((n) => n.id === e.source)?.label || e.source;
          const tgt = topology.nodes.find((n) => n.id === e.target)?.label || e.target;
          return `${idx + 1}. **${src}** ➔ **${tgt}** ${e.label ? `(\`${e.label}\`)` : '(Standard Inter-service Transport)'}`;
        })
        .join('\n')
    : '*No active directional edges detected in canvas.*'
}

## 4. Reliability, High Availability & Scaling Strategy
* **Redundancy & Multi-AZ**: High-criticality stateful and processing components must maintain cross-zone replication.
* **Asynchronous Decoupling**: Message queues and streaming buffers absorb peak ingress without saturating downstream persistence layers.
* **Graceful Degradation**: Upstream endpoints must implement circuit breaking and exponential backoff retry policies.

## 5. Security & Threat Modeling Considerations
* **Perimeter Defense**: Public client requests must traverse edge WAF inspection and API Gateway authentication prior to reaching core services.
* **Zero-Trust Network Segmentation**: Internal service-to-service communication must enforce mTLS 1.3 and principle-of-least-privilege IAM policies.
* **Data-at-Rest & In-Transit Encryption**: All relational and document storage engines must enforce AES-256 KMS key encryption.

## 6. Architecture Decision Records (ADR Summary)
* **ADR-001: Cloud-Native Microservices Paradigm**: Decomposes domain capabilities into autonomously scalable, independently deployable services.
* **ADR-002: Event-Driven Asynchronous Ingestion**: Buffers high-throughput streaming events to preserve persistent storage latency bounds.
`;
}

