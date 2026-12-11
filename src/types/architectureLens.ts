export type LensDomain =
  | 'system'
  | 'data'
  | 'runtime'
  | 'infra'
  | 'security'
  | 'ops';

export type LensId =
  // 1. System & Code Architecture
  | 'c4_context'
  | 'c4_container'
  | 'c4_component'
  | 'domain_model'
  // 2. Data & Storage
  | 'dfd'
  | 'erd_schema'
  | 'dynamodb_patterns'
  | 'data_lineage'
  // 3. Runtime Behavior & Integration
  | 'sequence'
  | 'event_driven'
  | 'state_machine'
  | 'api_map'
  | 'user_flow'
  // 4. Infrastructure & Deployment
  | 'cloud_topology'
  | 'network_routing'
  | 'cicd_pipeline'
  | 'dr_failover'
  // 5. Security & Compliance
  | 'threat_model'
  | 'auth_flow'
  // 6. Operations & Resilience
  | 'observability'
  | 'blast_radius';

export interface LensDefinition {
  id: LensId;
  name: string;
  domain: LensDomain;
  domainLabel: string;
  phase: 'Phase 1: Kickoff' | 'Phase 2: Build' | 'Phase 3: Infra & Security' | 'Phase 4: Operations';
  description: string;
  standard: string;
  status: 'active' | 'implemented' | 'ready' | 'planned';
  icon: string;
}

export interface LensGenerationResult {
  lensId: LensId;
  title: string;
  summary: string;
  drawioXml: string;
  mermaidCode: string;
  stats: {
    nodeCount: number;
    edgeCount: number;
    boundaryCount?: number;
    durationMs?: number;
  };
  details?: Record<string, unknown>;
}
