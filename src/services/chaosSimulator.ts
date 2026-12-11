import { extractTopologyFromXml, ParsedTopologyNode } from './architectureAuditor';

export interface ImpactedNodeDetail {
  id: string;
  label: string;
  type: string;
  severity: 'Critical' | 'Severe' | 'Moderate';
  impactCategory: 'Direct Upstream Dependency' | 'Cascading Ripple Failure' | 'Downstream Consumer Starvation' | 'Direct Callee Unreachable';
  reason: string;
  hopDistance: number;
}

export interface ResilientNodeDetail {
  id: string;
  label: string;
  type: string;
  reason: string;
}

export interface BlastRadiusResult {
  failedNode: ParsedTopologyNode;
  failedNodes: string[]; // IDs
  degradedNodes: string[]; // IDs
  resilientNodes: string[]; // IDs
  impactedDetails: ImpactedNodeDetail[]; // Detailed list of what is impacted & why
  resilientDetails: ResilientNodeDetail[]; // Detailed list of what is safe & why
  rootCauseAnalysis: string; // Explains WHY the failure cascades
  mitigationSteps: string[]; // Actionable recommendations
  impactPercentage: number;
  criticality: 'Low' | 'Moderate' | 'Critical';
  summary: string;
  mitigationTip: string;
}

export function simulateBlastRadius(xml: string, targetNodeId: string): BlastRadiusResult {
  const topology = extractTopologyFromXml(xml);
  const candidates = topology.nodes.filter(
    (n) => !n.isContainer && n.type !== 'container' && n.label.trim().length > 0
  );
  const target =
    candidates.find((n) => n.id === targetNodeId) ||
    topology.nodes.find((n) => n.id === targetNodeId) ||
    candidates[0] ||
    topology.nodes[0];

  if (!target) {
    throw new Error('No target component found in diagram.');
  }

  const nodeMap = new Map<string, ParsedTopologyNode>();
  topology.nodes.forEach((n) => nodeMap.set(n.id, n));

  const failedNodes = [target.id];
  const degradedNodes = new Set<string>();
  const resilientNodes = new Set<string>();
  const impactedDetails: ImpactedNodeDetail[] = [];
  const resilientDetails: ResilientNodeDetail[] = [];

  // Build adjacency graph for incoming and outgoing edges
  const callersOf = new Map<string, string[]>(); // target -> sources (who calls target)
  const calleesOf = new Map<string, string[]>(); // source -> targets (who target calls)

  topology.edges.forEach((e) => {
    if (!callersOf.has(e.target)) callersOf.set(e.target, []);
    callersOf.get(e.target)!.push(e.source);

    if (!calleesOf.has(e.source)) calleesOf.set(e.source, []);
    calleesOf.get(e.source)!.push(e.target);
  });

  // Direct callers of the failed node will degrade unless buffered by queue/circuit-breaker
  const queueNodes = new Set(topology.nodes.filter((n) => n.type === 'queue' || n.type === 'dlq').map((n) => n.id));
  const circuitBreakerNodes = new Set(topology.nodes.filter((n) => n.type === 'circuit_breaker').map((n) => n.id));

  const directCallers = callersOf.get(target.id) || [];

  directCallers.forEach((callerId) => {
    const callerNode = nodeMap.get(callerId);
    const callerLabel = callerNode?.label || callerId;
    const callerType = callerNode?.type || 'service';

    // If separated by a queue or circuit breaker, it's resilient
    if (queueNodes.has(callerId) || circuitBreakerNodes.has(callerId)) {
      resilientNodes.add(callerId);
      resilientDetails.push({
        id: callerId,
        label: callerLabel,
        type: callerType,
        reason: `Decoupled from [${target.label}] via an asynchronous queue buffer or circuit breaker. Absorbs the outage without thread exhaustion or cascading lockup.`,
      });
    } else {
      degradedNodes.add(callerId);
      impactedDetails.push({
        id: callerId,
        label: callerLabel,
        type: callerType,
        severity: 'Critical',
        impactCategory: 'Direct Upstream Dependency',
        hopDistance: 1,
        reason: `Directly invokes [${target.label}] synchronously over HTTP/RPC without a circuit breaker or fallback cache. As requests to [${target.label}] fail or hang, worker thread pools will exhaust, resulting in 504 Gateway Timeouts for all incoming traffic.`,
      });

      // Secondary cascading callers (2 hops away)
      const secondaryCallers = callersOf.get(callerId) || [];
      secondaryCallers.forEach((secId) => {
        if (secId === target.id || degradedNodes.has(secId)) return;
        const secNode = nodeMap.get(secId);
        const secLabel = secNode?.label || secId;
        const secType = secNode?.type || 'service';

        if (!queueNodes.has(secId) && !circuitBreakerNodes.has(secId)) {
          degradedNodes.add(secId);
          impactedDetails.push({
            id: secId,
            label: secLabel,
            type: secType,
            severity: 'Severe',
            impactCategory: 'Cascading Ripple Failure',
            hopDistance: 2,
            reason: `Cascades failure from upstream caller [${callerLabel}]. Because [${callerLabel}] has stalled waiting for [${target.label}], this service's dependent calls fail in turn, creating a multi-tier outage ripple.`,
          });
        } else {
          resilientNodes.add(secId);
          resilientDetails.push({
            id: secId,
            label: secLabel,
            type: secType,
            reason: `Protected from cascading outage by message queue / circuit breaker isolating it from [${callerLabel}].`,
          });
        }
      });
    }
  });

  // Any downstream nodes that target calls will also be unreachable
  const downstream = calleesOf.get(target.id) || [];
  downstream.forEach((dsId) => {
    if (dsId === target.id || degradedNodes.has(dsId)) return;
    const dsNode = nodeMap.get(dsId);
    const dsLabel = dsNode?.label || dsId;
    const dsType = dsNode?.type || 'service';

    degradedNodes.add(dsId);
    impactedDetails.push({
      id: dsId,
      label: dsLabel,
      type: dsType,
      severity: 'Moderate',
      impactCategory: 'Downstream Consumer Starvation',
      hopDistance: 1,
      reason: `Consumes data feeds, state triggers, or write operations from [${target.label}]. Because [${target.label}] has crashed, this downstream component receives zero events and enters a starved or idle state.`,
    });
  });

  // Calculate unimpacted nodes
  topology.nodes.forEach((n) => {
    if (n.id !== target.id && !degradedNodes.has(n.id) && !resilientNodes.has(n.id)) {
      resilientNodes.add(n.id);
      resilientDetails.push({
        id: n.id,
        label: n.label,
        type: n.type,
        reason: `Operates on an independent, non-overlapping architectural path or functional boundary with zero direct coupling to [${target.label}].`,
      });
    }
  });

  const total = topology.nodes.length || 1;
  const impactCount = failedNodes.length + degradedNodes.size;
  const impactPercentage = Math.min(100, Math.round((impactCount / total) * 100));

  let criticality: BlastRadiusResult['criticality'] = 'Low';
  if (impactPercentage > 60 || target.type === 'database' || target.type === 'gateway') {
    criticality = 'Critical';
  } else if (impactPercentage > 30) {
    criticality = 'Moderate';
  }

  // Root cause narrative explaining WHY the blast radius reached this severity
  const directCallerNames = directCallers.map((id) => nodeMap.get(id)?.label || id);
  const downstreamNames = downstream.map((id) => nodeMap.get(id)?.label || id);

  let rootCauseAnalysis = `Target component [${target.label}] (${target.type}) is fully unresponsive. `;
  if (directCallerNames.length > 0) {
    rootCauseAnalysis += `Failure rapidly propagates upstream because ${directCallerNames.length} caller(s) (${directCallerNames.join(', ')}) communicate synchronously with [${target.label}] without circuit breakers or fallback caches, causing connection pool exhaustion. `;
  } else {
    rootCauseAnalysis += `No direct upstream callers are synchronously coupled to this node, limiting immediate ingress disruption. `;
  }

  if (downstreamNames.length > 0) {
    rootCauseAnalysis += `Additionally, ${downstreamNames.length} downstream consumer(s) (${downstreamNames.join(', ')}) are starved of transaction data and state change updates.`;
  }

  const mitigationSteps: string[] = [];
  if (target.type === 'database') {
    mitigationSteps.push(`Configure Multi-AZ automated failover with read-replicas for [${target.label}] to absorb read queries during primary failover.`);
    mitigationSteps.push(`Deploy an in-memory cache-aside tier (e.g. Redis) so callers can serve cached reads during database downtime.`);
    mitigationSteps.push(`Introduce connection pooling via Amazon RDS Proxy or PgBouncer to prevent connection storms.`);
  } else if (target.type === 'service') {
    mitigationSteps.push(`Wrap all client RPC calls to [${target.label}] in Circuit Breakers (Resilience4j / Envoy) with 500ms timeouts and fallback responses.`);
    mitigationSteps.push(`Decouple state mutation calls using an asynchronous message queue (Apache Kafka or AWS SQS) so requests are buffered rather than dropped.`);
    mitigationSteps.push(`Deploy horizontal pod autoscaling (HPA) with anti-affinity across multiple Availability Zones.`);
  } else if (target.type === 'gateway' || target.type === 'perimeter') {
    mitigationSteps.push(`Configure Multi-Region DNS failover via AWS Route 53 with automated health-check probes.`);
    mitigationSteps.push(`Deploy a backup CloudFront / Cloudflare origin routing fallback to serve static maintenance responses.`);
  } else {
    mitigationSteps.push(`Deploy active-passive standby instances with automated health monitoring.`);
    mitigationSteps.push(`Implement Dead Letter Queues (DLQ) to preserve in-flight messages during component outage.`);
  }

  const mitigationTip = mitigationSteps[0] || 'Add redundant Multi-AZ standby replicas and automated failover.';

  return {
    failedNode: target,
    failedNodes,
    degradedNodes: Array.from(degradedNodes),
    resilientNodes: Array.from(resilientNodes),
    impactedDetails,
    resilientDetails,
    rootCauseAnalysis,
    mitigationSteps,
    impactPercentage,
    criticality,
    summary: `Injecting outage into [${target.label}] causes a ${criticality.toUpperCase()} blast radius affecting ${impactPercentage}% of architecture components (${failedNodes.length} failed, ${degradedNodes.size} degraded, ${resilientNodes.size} resilient).`,
    mitigationTip,
  };
}

export function applyChaosStyling(xml: string, result: BlastRadiusResult): string {
  const failedSet = new Set(result.failedNodes);
  const degradedSet = new Set(result.degradedNodes);
  const resilientSet = new Set(result.resilientNodes);

  return xml.replace(
    /(<mxCell[^>]*\bid="([^"]+)"[^>]*\bstyle=")([^"]*)(")/g,
    (whole, prefix, id, style, suffix) => {
      // Check if vertex
      if (whole.includes('vertex="1"')) {
        let cleanStyle = style
          .replace(/fillColor=[^;]+;?/g, '')
          .replace(/strokeColor=[^;]+;?/g, '')
          .replace(/strokeWidth=[^;]+;?/g, '');

        if (!cleanStyle.endsWith(';') && cleanStyle.length > 0) cleanStyle += ';';

        if (failedSet.has(id)) {
          // Dark Red / Rose for failed
          return `${prefix}${cleanStyle}fillColor=#fee2e2;strokeColor=#e11d48;strokeWidth=3.5;fontColor=#9f1239;${suffix}`;
        } else if (degradedSet.has(id)) {
          // Amber for degraded cascading
          return `${prefix}${cleanStyle}fillColor=#fef3c7;strokeColor=#d97706;strokeWidth=2.5;fontColor=#92400e;${suffix}`;
        } else if (resilientSet.has(id)) {
          // Green for resilient
          return `${prefix}${cleanStyle}fillColor=#dcfce7;strokeColor=#16a34a;strokeWidth=2;fontColor=#166534;${suffix}`;
        }
      }

      return whole;
    }
  );
}

export function resetChaosStyling(xml: string): string {
  return xml.replace(
    /(<mxCell[^>]*\bvertex="1"[^>]*\bstyle=")([^"]*)(")/g,
    (_whole, prefix, style, suffix) => {
      const cleanStyle = style
        .replace(/fillColor=#(fee2e2|fef3c7|dcfce7);?/g, '')
        .replace(/strokeColor=#(e11d48|d97706|16a34a);?/g, '')
        .replace(/strokeWidth=(3\.5|2\.5|2);?/g, '')
        .replace(/fontColor=#(9f1239|92400e|166534);?/g, '');
      return `${prefix}${cleanStyle}${suffix}`;
    }
  );
}
