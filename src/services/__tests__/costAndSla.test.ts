import { describe, it, expect } from 'vitest';
import { classifyInfraScope, calculateDeterministicCost } from '../costEstimator';
import { calculateArchitectureSla, inferComponentSlaProfile } from '../slaLatencyCalculator';
import type { ParsedTopology } from '../architectureAuditor';

describe('costEstimator & slaLatencyCalculator', () => {
  it('classifies infra scopes accurately', () => {
    expect(classifyInfraScope('AWS VPC (10.0.0.0/16)')).toBe('logical_boundary');
    expect(classifyInfraScope('iOS & Android Mobile App')).toBe('client_device');
    expect(classifyInfraScope('Evergent Partner API')).toBe('external_saas');
    expect(classifyInfraScope('ECS Fargate Microservice')).toBe('cloud_infra');
  });

  it('calculates deterministic monthly cloud cost with $0 for boundaries and SaaS', () => {
    const topology: ParsedTopology = {
      nodes: [
        { id: '1', label: 'AWS VPC', type: 'container', isContainer: true },
        { id: '2', label: 'iOS Client', type: 'actor' },
        { id: '3', label: 'Evergent', type: 'external' },
        { id: '4', label: 'ECS Fargate Service', type: 'compute' },
        { id: '5', label: 'Aurora PostgreSQL', type: 'database' },
      ],
      edges: [
        { source: '2', target: '4', label: 'HTTPS' },
        { source: '4', target: '5', label: 'SQL' },
      ],
    };

    const result = calculateDeterministicCost(topology, 'aws', 'eu-west-1', 'prod', 'on_demand');
    expect(result.lineItems.length).toBeGreaterThanOrEqual(5);
    const vpcItem = result.lineItems.find((i) => i.componentName === 'AWS VPC');
    const clientItem = result.lineItems.find((i) => i.componentName === 'iOS Client');
    const saasItem = result.lineItems.find((i) => i.componentName === 'Evergent');
    expect(vpcItem?.monthlyCost).toBe(0);
    expect(clientItem?.monthlyCost).toBe(0);
    expect(saasItem?.monthlyCost).toBe(0);
    expect(result.monthlyTotal).toBeGreaterThan(0);
  });

  it('handles empty topology in SLA calculator', () => {
    const report = calculateArchitectureSla({ nodes: [], edges: [] });
    expect(report.overallCompositeAvailability).toBe(99.99);
    expect(report.meetsTarget4Nines).toBe(true);
    expect(report.criticalPath.pathHops).toHaveLength(0);
  });

  it('infers component SLA profiles and computes critical path latency', () => {
    const dbProfile = inferComponentSlaProfile('DynamoDB Table', 'database');
    expect(dbProfile.latencyP50Ms).toBeGreaterThan(0);
    expect(dbProfile.availabilityPct).toBeGreaterThan(99);

    const report = calculateArchitectureSla({
      nodes: [
        { id: '1', label: 'API Gateway', type: 'gateway' },
        { id: '2', label: 'Offer Microservice', type: 'service' },
        { id: '3', label: 'DynamoDB Store', type: 'database' },
      ],
      edges: [
        { source: '1', target: '2', label: 'gRPC' },
        { source: '2', target: '3', label: 'Query' },
      ],
    });

    expect(report.allComponents).toHaveLength(3);
    expect(report.criticalPath.totalP50Ms).toBeGreaterThan(0);
    expect(report.criticalPath.totalP95Ms).toBeGreaterThanOrEqual(report.criticalPath.totalP50Ms);
    expect(report.overallCompositeAvailability).toBeLessThanOrEqual(100);
  });
});
