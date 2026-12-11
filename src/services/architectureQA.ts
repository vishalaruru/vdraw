import { analyzeArchitectureTopology, NodeFlowExplanation } from './architectureExplainer';
import { resolveApiCredentials, buildGeminiUrlAndHeaders } from './apiKeyService';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  isGuardrailRefusal?: boolean;
  nodeCard?: NodeFlowExplanation;
  pathTrace?: PathTraceResult;
  failureSimulation?: FailureSimulationResult;
}

export interface PathHop {
  from: string;
  to: string;
  protocolOrLabel: string;
  description: string;
}

export interface PathTraceResult {
  source: string;
  target: string;
  found: boolean;
  hops: PathHop[];
  totalHops: number;
  summary: string;
}

export interface FailureSimulationResult {
  failedNode: string;
  impactedNodes: string[];
  totalImpactedCount: number;
  blastRadiusPercentage: number;
  severity: 'CRITICAL' | 'HIGH' | 'MODERATE' | 'LOW';
  directDependents: string[];
  cascadingDependents: string[];
  mitigationAdvice: string;
}

export interface ArchitectureQAResult {
  answer: string;
  isGuardrailRefusal: boolean;
  relatedNodes?: string[];
  inboundFlows?: Array<{ from: string; label: string }>;
  outboundFlows?: Array<{ to: string; label: string }>;
  nodeCard?: NodeFlowExplanation;
  pathTrace?: PathTraceResult;
  failureSimulation?: FailureSimulationResult;
  isAiGenerated: boolean;
}

const GUARDRAIL_REFUSAL_MESSAGE = `⚠️ **Guardrail Notice**: I am strictly bounded to this architecture diagram. I can only answer questions directly related to its components, inbound/outbound connections, data flows, and architectural properties.

Please ask a question about the active architecture (e.g. asking about a specific service's inbound/outbound flows, data propagation paths, or architecture bottlenecks).`;

/**
 * Traces directed data flow path(s) between two named nodes in the topology.
 */
export function tracePathBetweenNodes(
  xml: string,
  sourceLabel: string,
  targetLabel: string
): PathTraceResult {
  const analysis = analyzeArchitectureTopology(xml);

  const srcNode = analysis.nodes.find(
    (n) => n.label.toLowerCase() === sourceLabel.toLowerCase()
  );
  const tgtNode = analysis.nodes.find(
    (n) => n.label.toLowerCase() === targetLabel.toLowerCase()
  );

  if (!srcNode || !tgtNode) {
    return {
      source: sourceLabel,
      target: targetLabel,
      found: false,
      hops: [],
      totalHops: 0,
      summary: `Could not find ${!srcNode ? `source "${sourceLabel}"` : `target "${targetLabel}"`} in the active architecture.`,
    };
  }

  if (srcNode.id === tgtNode.id) {
    return {
      source: srcNode.label,
      target: tgtNode.label,
      found: true,
      hops: [],
      totalHops: 0,
      summary: `Source and target are the same component ("${srcNode.label}").`,
    };
  }

  // BFS / DFS to find path
  const adj = new Map<string, Array<{ targetId: string; label: string }>>();
  analysis.nodes.forEach((n) => adj.set(n.id, []));

  analysis.nodes.forEach((n) => {
    n.outbound.forEach((outb) => {
      adj.get(n.id)?.push({ targetId: outb.nodeId, label: outb.label });
    });
  });

  const nodeLookup = new Map<string, NodeFlowExplanation>();
  analysis.nodes.forEach((n) => nodeLookup.set(n.id, n));

  const queue: Array<{ currId: string; path: Array<{ fromId: string; toId: string; label: string }> }> = [
    { currId: srcNode.id, path: [] },
  ];
  const visited = new Set<string>([srcNode.id]);
  let foundPath: Array<{ fromId: string; toId: string; label: string }> | null = null;

  while (queue.length > 0) {
    const { currId, path } = queue.shift()!;

    if (currId === tgtNode.id) {
      foundPath = path;
      break;
    }

    const neighbors = adj.get(currId) || [];
    for (const edge of neighbors) {
      if (!visited.has(edge.targetId)) {
        visited.add(edge.targetId);
        queue.push({
          currId: edge.targetId,
          path: [...path, { fromId: currId, toId: edge.targetId, label: edge.label }],
        });
      }
    }
  }

  if (!foundPath) {
    return {
      source: srcNode.label,
      target: tgtNode.label,
      found: false,
      hops: [],
      totalHops: 0,
      summary: `No direct or transitive forward data path exists from "${srcNode.label}" to "${tgtNode.label}" in the current architecture.`,
    };
  }

  const hops: PathHop[] = foundPath.map((edge) => {
    const from = nodeLookup.get(edge.fromId)?.label || edge.fromId;
    const to = nodeLookup.get(edge.toId)?.label || edge.toId;
    return {
      from,
      to,
      protocolOrLabel: edge.label || 'Data Transfer',
      description: `Data flows from ${from} to ${to} via ${edge.label || 'direct connector'}.`,
    };
  });

  return {
    source: srcNode.label,
    target: tgtNode.label,
    found: true,
    hops,
    totalHops: hops.length,
    summary: `Identified a ${hops.length}-hop path connecting "${srcNode.label}" to "${tgtNode.label}".`,
  };
}

/**
 * Simulates a component failure to compute cascading downstream blast radius.
 */
export function simulateComponentFailure(
  xml: string,
  nodeLabel: string
): FailureSimulationResult {
  const analysis = analyzeArchitectureTopology(xml);

  const targetNode = analysis.nodes.find(
    (n) => n.label.toLowerCase() === nodeLabel.toLowerCase()
  );

  if (!targetNode) {
    return {
      failedNode: nodeLabel,
      impactedNodes: [],
      totalImpactedCount: 0,
      blastRadiusPercentage: 0,
      severity: 'LOW',
      directDependents: [],
      cascadingDependents: [],
      mitigationAdvice: `Component "${nodeLabel}" is not present in the diagram.`,
    };
  }

  // BFS downstream traversal
  const adj = new Map<string, string[]>();
  analysis.nodes.forEach((n) => adj.set(n.id, []));
  analysis.nodes.forEach((n) => {
    n.outbound.forEach((outb) => {
      adj.get(n.id)?.push(outb.nodeId);
    });
  });

  const nodeLookup = new Map<string, string>();
  analysis.nodes.forEach((n) => nodeLookup.set(n.id, n.label));

  const directDependents = targetNode.outbound.map((o) => o.nodeLabel);
  const visited = new Set<string>([targetNode.id]);
  const queue = [...(adj.get(targetNode.id) || [])];
  const allImpacted = new Set<string>();

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (!visited.has(curr)) {
      visited.add(curr);
      allImpacted.add(curr);
      const nextHops = adj.get(curr) || [];
      queue.push(...nextHops);
    }
  }

  const impactedNodeLabels = Array.from(allImpacted).map((id) => nodeLookup.get(id) || id);
  const cascadingDependents = impactedNodeLabels.filter((lbl) => !directDependents.includes(lbl));

  const totalNodes = Math.max(analysis.nodes.length, 1);
  const blastRadiusPercentage = Math.round((impactedNodeLabels.length / totalNodes) * 100);

  let severity: FailureSimulationResult['severity'] = 'LOW';
  if (blastRadiusPercentage >= 50) severity = 'CRITICAL';
  else if (blastRadiusPercentage >= 25) severity = 'HIGH';
  else if (blastRadiusPercentage > 0) severity = 'MODERATE';

  let mitigationAdvice = 'Component is isolated; failure will not cascade to downstream services.';
  if (severity === 'CRITICAL') {
    mitigationAdvice = `Critical Single Point of Failure (SPOF)! Outage disrupts ${blastRadiusPercentage}% of the entire architecture. Recommend introducing multi-AZ active-active redundancy, a circuit breaker, or asynchronous queue buffering.`;
  } else if (severity === 'HIGH') {
    mitigationAdvice = `High architectural impact. Downstream services (${directDependents.slice(0, 3).join(', ')}) will experience timeouts. Implement cache fallbacks or dead-letter queue buffering.`;
  } else if (severity === 'MODERATE') {
    mitigationAdvice = `Moderate failure blast radius limited to ${impactedNodeLabels.length} downstream components. Ensure timeout thresholds and client retry limits are configured.`;
  }

  return {
    failedNode: targetNode.label,
    impactedNodes: impactedNodeLabels,
    totalImpactedCount: impactedNodeLabels.length,
    blastRadiusPercentage,
    severity,
    directDependents,
    cascadingDependents,
    mitigationAdvice,
  };
}

/**
 * Generates smart, contextual starter questions based on the active diagram topology.
 */
export function getSuggestedQuestions(xml: string): string[] {
  const analysis = analyzeArchitectureTopology(xml);
  const questions: string[] = [];

  if (analysis.nodes.length === 0) {
    return [
      'What are the main components in this architecture?',
      'How does data flow through this system?',
    ];
  }

  // 1. Inbound/Outbound question for a key hub or service
  const hub = analysis.nodes.find((n) => n.inDegree > 1 && n.outDegree > 1) || analysis.nodes[0];
  if (hub) {
    questions.push(`What are the inbound and outbound connections for "${hub.label}"?`);
  }

  // 2. Data flow question from entry to terminal
  if (analysis.entryPoints.length > 0 && analysis.terminalSinks.length > 0) {
    questions.push(
      `How does data flow from "${analysis.entryPoints[0]}" to "${analysis.terminalSinks[0]}"?`
    );
  } else if (analysis.nodes.length >= 2) {
    questions.push(`Explain the end-to-end data flow across the primary pipeline.`);
  }

  // 3. Blast radius question
  if (hub) {
    questions.push(`What happens if "${hub.label}" fails? (Blast Radius)`);
  }

  // 4. Database / persistence question
  const db = analysis.nodes.find((n) => n.type === 'database');
  if (db) {
    questions.push(`What components read from or write to "${db.label}"?`);
  }

  // 5. Ingestion / Entrypoint question
  if (analysis.entryPoints.length > 0) {
    questions.push(`What are the primary traffic entrypoints and how are they handled?`);
  }

  return questions.slice(0, 5);
}

/**
 * Checks whether a question is off-topic using keyword and entity heuristic matching
 * against the architecture topology.
 */
function isQuestionOffTopicHeuristic(question: string, nodes: NodeFlowExplanation[]): boolean {
  const q = question.toLowerCase().trim();

  // Architecture generic keywords that are always in-scope
  const archKeywords = [
    'architecture', 'diagram', 'node', 'component', 'flow', 'data flow',
    'inbound', 'outbound', 'connection', 'edge', 'source', 'target',
    'ingress', 'egress', 'entrypoint', 'sink', 'service', 'database',
    'queue', 'cache', 'latency', 'sla', 'bottleneck', 'protocol', 'api',
    'traffic', 'step', 'pipeline', 'hops', 'failover', 'resilience', 'system',
    'explain', 'how does', 'what is', 'connect', 'spof', 'producer', 'consumer',
    'trace', 'path', 'failure', 'outage', 'blast radius', 'break', 'impact',
  ];

  const hasArchKeyword = archKeywords.some((k) => q.includes(k));

  // Check if any component name is mentioned
  const mentionsComponent = nodes.some((n) => {
    const labelLower = n.label.toLowerCase();
    return labelLower.length >= 3 && q.includes(labelLower);
  });

  if (mentionsComponent || hasArchKeyword) {
    return false;
  }

  // Obvious off-topic triggers
  const offTopicPatterns = [
    /\b(poem|recipe|bake|cook|weather|president|capital of|movie|song|joke|game|sports team)\b/i,
    /\b(how are you|who made you|who are you|tell me a story|write a code in python for)\b/i,
    /\b(stock price|translate to french|meaning of life|girlfriend|boyfriend)\b/i,
  ];

  if (offTopicPatterns.some((p) => p.test(q))) {
    return true;
  }

  // If question is very short and has no arch terms
  if (q.split(/\s+/).length < 4 && !mentionsComponent && !hasArchKeyword) {
    return true;
  }

  return false;
}

/**
 * Finds the closest matching component names in the topology when an exact match isn't found.
 */
function findClosestComponentSuggestions(query: string, nodes: NodeFlowExplanation[]): string[] {
  const q = query.toLowerCase();
  const scored = nodes.map((n) => {
    const l = n.label.toLowerCase();
    let score = 0;
    if (q.includes(l) || l.includes(q)) score += 5;
    const words = q.split(/\s+/);
    words.forEach((w) => {
      if (w.length >= 3 && l.includes(w)) score += 2;
    });
    return { label: n.label, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((s) => s.label);
}

/**
 * Main Ask Architecture Q&A engine with smart guardrails, path tracing,
 * blast radius simulation, and interactive component cards.
 */
export async function askArchitecture(
  xml: string,
  question: string,
  history: ChatMessage[] = [],
  apiKey?: string
): Promise<ArchitectureQAResult> {
  const analysis = analyzeArchitectureTopology(xml);

  if (analysis.nodes.length === 0) {
    return {
      answer: 'The canvas currently contains no architectural components. Please create or import an architecture diagram first.',
      isGuardrailRefusal: false,
      isAiGenerated: false,
    };
  }

  // 1. Check for Path Tracing intent: "Trace from A to B" or "How does data flow from A to B"
  const pathRegex = /(?:trace|flow|path|route|connect).*(?:from|between)\s+["']?([^"'\n]+?)["']?\s+(?:to|and)\s+["']?([^"'\n?]+?)["']?(?:\?|$)/i;
  const pathMatch = pathRegex.exec(question);

  if (pathMatch) {
    const candidateA = pathMatch[1].trim();
    const candidateB = pathMatch[2].trim();
    const trace = tracePathBetweenNodes(xml, candidateA, candidateB);
    if (trace.found) {
      const hopList = trace.hops
        .map((h, i) => `**Step ${i + 1}:** \`${h.from}\` ➔ \`${h.to}\` (\`${h.protocolOrLabel}\`)\n   - ${h.description}`)
        .join('\n\n');

      return {
        answer: `### 🗺️ Data Flow Path: **${trace.source}** ➔ **${trace.target}**

${trace.summary}

${hopList}

**Path Length:** ${trace.totalHops} hops. All intermediate components participate in this directed communication pipeline.`,
        isGuardrailRefusal: false,
        pathTrace: trace,
        isAiGenerated: false,
      };
    }
  }

  // 2. Check for What-If / Outage intent: "What happens if X fails?" / "blast radius of X"
  const failureRegex = /(?:what happens if|blast radius|outage|failure of|if)\s+["']?([^"'\n]+?)["']?\s+(?:fails|crashes|goes down|dies|breaks|fails\?|\?|$)/i;
  const failureMatch = failureRegex.exec(question);

  if (failureMatch) {
    const targetCandidate = failureMatch[1].trim();
    const sim = simulateComponentFailure(xml, targetCandidate);
    if (sim.impactedNodes.length > 0 || sim.failedNode) {
      const severityEmoji = sim.severity === 'CRITICAL' ? '🔴' : sim.severity === 'HIGH' ? '🟠' : '🟡';

      return {
        answer: `### 💥 Failure & Blast Radius Simulation: **${sim.failedNode}**

${severityEmoji} **Severity Level: ${sim.severity}** (Impacts **${sim.blastRadiusPercentage}%** of the architecture)

#### 📉 Affected Downstream Components (${sim.totalImpactedCount}):
${sim.directDependents.length > 0 ? `- **Direct Downstream Dependents:** ${sim.directDependents.map((d) => `\`${d}\``).join(', ')}` : '- _No direct downstream dependents (Terminal Node)_'}
${sim.cascadingDependents.length > 0 ? `- **Cascading Dependents:** ${sim.cascadingDependents.map((d) => `\`${d}\``).join(', ')}` : ''}

#### 🛡️ Architectural Resilience Recommendation:
${sim.mitigationAdvice}`,
        isGuardrailRefusal: false,
        failureSimulation: sim,
        isAiGenerated: false,
      };
    }
  }

  // 3. Pre-flight heuristic guardrail check
  if (isQuestionOffTopicHeuristic(question, analysis.nodes)) {
    return {
      answer: GUARDRAIL_REFUSAL_MESSAGE,
      isGuardrailRefusal: true,
      isAiGenerated: false,
    };
  }

  // 4. Check for targeted component inquiries
  const matchedNode = analysis.nodes.find((n) => {
    const l = n.label.toLowerCase();
    const q = question.toLowerCase();
    return q.includes(l) || (l.length >= 4 && l.split(' ').some((word) => word.length >= 4 && q.includes(word)));
  });

  // If question mentions a specific entity not in the diagram, provide smart suggestions
  if (!matchedNode && !question.toLowerCase().includes('architecture') && !question.toLowerCase().includes('data flow')) {
    const suggestions = findClosestComponentSuggestions(question, analysis.nodes);
    if (suggestions.length > 0) {
      const bestMatch = analysis.nodes.find((n) => n.label === suggestions[0]);
      if (bestMatch && question.toLowerCase().split(/\s+/).length <= 6) {
        const fallback = generateDeterministicAnswer(question, analysis, bestMatch);
        return {
          answer: `*Note: Showing analysis for closest matched component **"${bestMatch.label}"** (Did you mean: ${suggestions.join(', ')}?)*\n\n${fallback}`,
          isGuardrailRefusal: false,
          nodeCard: bestMatch,
          relatedNodes: [bestMatch.label],
          inboundFlows: bestMatch.inbound.map((i) => ({ from: i.nodeLabel, label: i.label })),
          outboundFlows: bestMatch.outbound.map((o) => ({ to: o.nodeLabel, label: o.label })),
          isAiGenerated: false,
        };
      }
    }
  }

  // Prepare deterministic fallback answer
  const deterministicFallback = generateDeterministicAnswer(question, analysis, matchedNode);

  // Check Gemini API key / Proxy
  let keyToUse = '';
  let proxyUrl = '';
  try {
    const creds = await resolveApiCredentials(apiKey);
    keyToUse = creds.key;
    proxyUrl = creds.proxyUrl;
  } catch {
    return {
      answer: deterministicFallback,
      isGuardrailRefusal: false,
      nodeCard: matchedNode,
      relatedNodes: matchedNode ? [matchedNode.label] : undefined,
      inboundFlows: matchedNode?.inbound.map((i) => ({ from: i.nodeLabel, label: i.label })),
      outboundFlows: matchedNode?.outbound.map((o) => ({ to: o.nodeLabel, label: o.label })),
      isAiGenerated: false,
    };
  }

  // If no credentials or proxy, immediately return deterministic answer with zero delay
  if (!keyToUse.trim() && !proxyUrl) {
    return {
      answer: deterministicFallback,
      isGuardrailRefusal: false,
      nodeCard: matchedNode,
      relatedNodes: matchedNode ? [matchedNode.label] : undefined,
      inboundFlows: matchedNode?.inbound.map((i) => ({ from: i.nodeLabel, label: i.label })),
      outboundFlows: matchedNode?.outbound.map((o) => ({ to: o.nodeLabel, label: o.label })),
      isAiGenerated: false,
    };
  }

  const candidateModels = [
    'gemini-flash-lite-latest',
    'gemini-3-flash-preview',
    'gemini-3.5-flash',
  ];

  // Build compact topology directory for Gemini context
  const topologyContext = {
    totalComponents: analysis.nodes.length,
    components: analysis.nodes.map((n) => ({
      name: n.label,
      type: n.type,
      role: n.role,
      inboundSources: n.inbound.map((i) => `${i.nodeLabel} [via ${i.label}]`),
      outboundTargets: n.outbound.map((o) => `${o.nodeLabel} [via ${o.label}]`),
      blastRadius: n.blastRadius,
    })),
    dataFlowSteps: analysis.dataFlowSteps.map((s) => `${s.step}. ${s.from} ➔ ${s.to} (${s.protocolOrLabel}): ${s.description}`),
    entryPoints: analysis.entryPoints,
    terminalSinks: analysis.terminalSinks,
    criticalPath: analysis.criticalPath,
  };

  const systemInstruction = `You are the DATK Architecture Guardian & AI Specialist.
Your SOLE and EXCLUSIVE purpose is to explain and answer questions about the following cloud software architecture diagram:

=== ARCHITECTURE TOPOLOGY SPECIFICATION ===
${JSON.stringify(topologyContext, null, 2)}
==========================================

STRICT GUARDRAIL RULES (NON-NEGOTIABLE):
1. SCOPE RESTRICTION: You MUST ONLY answer questions directly pertaining to this architecture diagram, its components, its inbound and outbound connections, its communication protocols, and its data flows.
2. STRICT GUARDRAIL REFUSAL: If the user asks ANY question that is outside this architecture (e.g. general chit-chat, world knowledge, trivia, politics, recipes, poems, generic coding exercises, or unrelated technologies not in this diagram), you MUST IMMEDIATELY refuse with this exact phrase:
   "${GUARDRAIL_REFUSAL_MESSAGE}"
3. INBOUND & OUTBOUND DETAIL: When asked about ANY component:
   - State what the component is and its primary purpose.
   - List ALL INBOUND connections: who sends data to it, via what protocol or label.
   - List ALL OUTBOUND connections: where it routes data, via what protocol or label.
   - Explain how data flows through it (data transformation/relay).
4. DATA FLOW EXPLANATIONS: When asked about data flow, trace the exact hops from source to destination step-by-step using the provided topology dataFlowSteps.
5. NON-EXISTENT COMPONENTS: If the user mentions a component that does NOT exist in this topology, explicitly clarify that it is not present in the current architecture and suggest the closest relevant components that DO exist.
6. FORMATTING: Use clean GitHub-flavored Markdown with bold terms, bullet points, and code spans for clarity.`;

  const contents = [
    {
      role: 'user',
      parts: [{ text: systemInstruction + `\n\nUser Question: ${question}` }],
    },
  ];

  if (history.length > 0) {
    const recent = history.slice(-6);
    contents.length = 0;
    contents.push({
      role: 'user',
      parts: [{ text: systemInstruction }],
    });
    contents.push({
      role: 'model',
      parts: [{ text: 'Understood. I am restricted solely to this architecture diagram and will enforce strict guardrails.' }],
    });
    recent.forEach((m) => {
      contents.push({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }],
      });
    });
    contents.push({
      role: 'user',
      parts: [{ text: question }],
    });
  }

  for (const model of candidateModels) {
    try {
      const { url, headers } = buildGeminiUrlAndHeaders(model, keyToUse, proxyUrl);
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contents,
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 2048,
          },
          signal: AbortSignal.timeout(30000),
        }),
      });

      if (!response.ok) continue;

      const data = await response.json();
      const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (content) {
        const isRefusal = content.includes('Guardrail Notice') || content.includes('strictly bounded');
        return {
          answer: content.trim(),
          isGuardrailRefusal: isRefusal,
          nodeCard: matchedNode,
          relatedNodes: matchedNode ? [matchedNode.label] : undefined,
          inboundFlows: matchedNode?.inbound.map((i) => ({ from: i.nodeLabel, label: i.label })),
          outboundFlows: matchedNode?.outbound.map((o) => ({ to: o.nodeLabel, label: o.label })),
          isAiGenerated: true,
        };
      }
    } catch {
      // Continue to next model or fallback
    }
  }

  return {
    answer: deterministicFallback,
    isGuardrailRefusal: false,
    nodeCard: matchedNode,
    relatedNodes: matchedNode ? [matchedNode.label] : undefined,
    inboundFlows: matchedNode?.inbound.map((i) => ({ from: i.nodeLabel, label: i.label })),
    outboundFlows: matchedNode?.outbound.map((o) => ({ to: o.nodeLabel, label: o.label })),
    isAiGenerated: false,
  };
}

/**
 * Generates an accurate deterministic answer from graph topology when offline.
 */
function generateDeterministicAnswer(
  question: string,
  analysis: ReturnType<typeof analyzeArchitectureTopology>,
  matchedNode?: NodeFlowExplanation
): string {
  const q = question.toLowerCase();

  // If asking about a specific node
  if (matchedNode) {
    const inb = matchedNode.inbound.length > 0
      ? matchedNode.inbound.map((i) => `- ⬅️ **From ${i.nodeLabel}**: via \`${i.label}\` (${i.protocol || 'Data Flow'})`).join('\n')
      : '_No inbound connections (Ingestion Entrypoint / Source)_';

    const outb = matchedNode.outbound.length > 0
      ? matchedNode.outbound.map((o) => `- ➡️ **To ${o.nodeLabel}**: via \`${o.label}\` (${o.protocol || 'Data Flow'})`).join('\n')
      : '_No outbound connections (Terminal Sink / Final Consumer)_';

    return `### Component Analysis: **${matchedNode.label}**

**Role**: ${matchedNode.role} (${matchedNode.type.toUpperCase()})  
**Purpose**: ${matchedNode.purpose}

#### 📥 Inbound Connections (${matchedNode.inDegree}):
${inb}

#### 📤 Outbound Connections (${matchedNode.outDegree}):
${outb}

#### 🔄 Data Flow & Transformation:
${matchedNode.dataTransformation}

${matchedNode.blastRadius ? `#### 💥 Failure Blast Radius:\n${matchedNode.blastRadius}` : ''}`;
  }

  // If asking about end-to-end data flow
  if (q.includes('flow') || q.includes('path') || q.includes('how does data')) {
    const steps = analysis.dataFlowSteps.slice(0, 8).map((s) => `**Step ${s.step}**: \`${s.from}\` ➔ \`${s.to}\` (${s.protocolOrLabel})\n   - ${s.description}`).join('\n\n');

    return `### Architecture End-to-End Data Flow

The diagram establishes **${analysis.nodes.length} components** interconnected through **${analysis.dataFlowSteps.length} active data flow connectors**.

**Traffic Entrypoints**: ${analysis.entryPoints.join(', ') || 'Client interfaces'}  
**Terminal Sinks**: ${analysis.terminalSinks.join(', ') || 'Storage / player endpoints'}

#### Step-by-Step Flow Highlights:
${steps}

${analysis.criticalPath.length > 1 ? `**Critical Execution Path**: ${analysis.criticalPath.join(' ➔ ')}` : ''}`;
  }

  // If asking about entry points or sinks
  if (q.includes('entry') || q.includes('ingress') || q.includes('start')) {
    return `### Ingress & Entry Points

In this architecture, traffic originates from the following **${analysis.entryPoints.length} entrypoints**:
${analysis.entryPoints.map((ep) => `- 🚀 **${ep}**`).join('\n')}

These components have 0 inbound dependencies in the diagram and feed downstream services directly.`;
  }

  // General architecture overview answer
  return `### Architecture Overview & Interactions

This system consists of **${analysis.nodes.length} components** and **${analysis.dataFlowSteps.length} directional flows**.

- **Ingress Sources**: ${analysis.entryPoints.join(', ') || 'Upstream sources'}
- **Central Hubs**: ${analysis.nodes.filter((n) => n.inDegree + n.outDegree >= 3).map((n) => n.label).join(', ') || 'Core services'}
- **Storage & State**: ${analysis.nodes.filter((n) => n.type === 'database' || n.type === 'cache').map((n) => n.label).join(', ') || 'None identified'}
- **Terminal Sinks**: ${analysis.terminalSinks.join(', ') || 'Downstream consumers'}

You can ask about any specific node (e.g. *"What are the inbound and outbound flows for [Component]?"*) or trace paths between services.`;
}
