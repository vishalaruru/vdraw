import { ExtractedDiagram, ThemePreset } from '../types/diagram';
import { synthesizeDrawioXml } from './diagramSynthesizer';
import { normalizeAndEnhanceDiagram } from './diagramLayoutOptimizer';
import { repairAndParseJson } from './jsonRepair';
import { resolveApiCredentials, buildGeminiUrlAndHeaders } from './apiKeyService';

const PROMPT_ENGINE_INSTRUCTIONS = `You are a Principal Cloud Architecture and Diagram Engineer for draw.io (Vdraw).
Your job is to convert natural language architectural descriptions, flowcharts, or system briefs into pristine, publication-grade enterprise architecture models in pure JSON.

### ENTERPRISE ARCHITECTURE SPATIAL LAYOUT RULES (LEFT-TO-RIGHT WITH HIGHWAY SPINE):
1. STARTING POINTS / UPSTREAM SOURCES (Far Left, x ≈ 40 - 240):
   - Position end-user clients, mobile apps ('actor'), upstream media/partner ingestion ('rounded'/'rectangle'), and content providers on the far left.
   - For example: 'Entertainment Planning', 'Gracenote', 'IMDB', 'Sports Provider' at x ≈ 40-200.

2. PRIMARY HORIZONTAL PROCESSING HIGHWAY / SPINE (Center Left-to-Right Row, y ≈ 360):
   - Lay out the sequential transformation chain along the horizontal center row (y ≈ 350-380) from left to right.
   - x starts around 230 and increments by 160-180px for each successive step:
     e.g., Pre MEL Parser (x: 230, y: 360) ➔ DAZN MEL (x: 400, y: 360) ➔ DCMS (x: 580, y: 360) ➔ OCA (x: 740, y: 360) ➔ DAZN FEEDS (x: 900, y: 360) ➔ Kinesis (x: 1080, y: 360) ➔ Producers (x: 1240, y: 360) ➔ Ingest (x: 1420, y: 360).
   - NEVER collapse the sequential pipeline into a vertical column! They must flow horizontally along y ≈ 360.

3. SUPPORT SERVICES & ORCHESTRATION (Above & Below Center Spine):
   - Place upstream rights & management (e.g. WON, VDP) in the upper tier (y ≈ 60 - 200).
   - Place metadata, entitlements, search indices (e.g. OpenSearch, Entitlement, SAM) directly above or below the spine node they connect to (y ≈ 240 - 280).
   - Place configuration dependencies (e.g. Config, Discovery Config) directly adjacent to the node they configure.

4. PUBLISHING RAILS / FEATURE STACKS (Tidy Vertical Column on the Right, x ≈ 1680):
   - When a diagram contains parallel feature rails, channels, or menu rows (e.g. Rail, Slate, Event, EPG, Favorites, Stats, Search, etc.):
     Stack them vertically in a neat column at x ≈ 1680 with y starting around 240 and incrementing by 45px per item (height: 35, width: 180).

5. TERMINAL CONSUMER / ENDPOINT BRACKET (Far Right, x ≈ 1950 - 2000):
   - Position terminal endpoints ('FE', 'BFF', 'Client App') at the far right as a tall bracket collecting inputs from the publishing rails:
     x ≈ 2000, y ≈ 260, width ≈ 90, height ≈ 680.

6. EVENT STREAMING BACKBONE (Horizontal Bus along the Bottom, y ≈ 1000):
   - Position event buses, Kafka clusters, and data lakes ('Dots Stream', 'Data Stream') as a wide banner across the entire bottom:
     x ≈ 40, y ≈ 1000, width ≈ 1950, height ≈ 60.

7. STRICT CONNECTOR FIDELITY:
   - Carefully connect every source -> target specified in the prompt.
   - All connectors must use 'orthogonal' routing.

8. VISUAL ARCHETYPES:
   - "container" for System Boundaries, Regions, Tiers, VPCs, App Enclosures (e.g. EU Central 1, BACKEND SERVICES, Global Routing, DAZN APP). Coordinate width and height must enclose constituent services.
   - "actor" for Users, Mobile Clients, Web Browsers (width: 100, height: 110)
   - "rounded" for SDKs, API Gateways, Rails (width: 140-180, height: 35-60)
   - "rectangle" for Domain Services, APIs, Configs (width: 140-160, height: 60-65)
   - "cloud" for External Providers, Third Parties, External Streams (width: 160, height: 75)
   - "cylinder" for Databases, search indices (width: 100-120, height: 65-75)

Output strictly valid JSON matching this schema:
{
  "title": "Diagram Title",
  "orientation": "left-to-right",
  "nodes": [
    {
      "id": "node_1",
      "label": "Component Label",
      "shape": "container|rectangle|rounded|cylinder|rhombus|cloud|actor",
      "x": 80,
      "y": 140,
      "width": 150,
      "height": 65,
      "fillColor": "#DAE8FC",
      "strokeColor": "#6C8EBF"
    }
  ],
  "edges": [
    {
      "id": "edge_1",
      "source": "node_1",
      "target": "node_2",
      "label": "Protocol or Action",
      "style": "orthogonal",
      "dashed": true
    }
  ]
}
Do NOT output markdown backticks or conversational filler.`;

export async function generateDiagramFromPrompt(
  prompt: string,
  theme: ThemePreset = 'modern-indigo',
  apiKey?: string
): Promise<{ diagram: ExtractedDiagram; xml: string }> {
  const { key: keyToUse, proxyUrl, hasCredentials } = await resolveApiCredentials(apiKey);

  if (hasCredentials) {
    const candidateModels = [
      'gemini-flash-lite-latest',
      'gemini-3-flash-preview',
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
                  { text: PROMPT_ENGINE_INSTRUCTIONS },
                  { text: `User Architecture Prompt:\n${prompt}` },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              maxOutputTokens: 16384,
            },
          }),
          signal: AbortSignal.timeout(60000),
        });

        if (!response.ok) {
          continue;
        }

        const data = await response.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!raw) continue;

        const parsed: ExtractedDiagram = repairAndParseJson<ExtractedDiagram>(raw);

        // Determine orientation preference from prompt
        const isLtr = !prompt.toLowerCase().includes('top-to-bottom');
        const enhancedDiagram = normalizeAndEnhanceDiagram(parsed, {
          orientation: isLtr ? 'left-to-right' : 'top-to-bottom',
          alignTiers: false, // PRESERVE the model's generated spatial layout without forcing a 1-column dump!
          applyHarmonizedColors: true,
        });

        const xml = synthesizeDrawioXml(enhancedDiagram, theme);
        return {
          diagram: enhancedDiagram,
          xml,
        };
      } catch (err) {
        console.warn(`Prompt AI model ${model} error:`, err);
      }
    }
  }

  // Graceful Local Deterministic Diagram Generator
  return generateDeterministicDiagramFromPrompt(prompt, theme);
}

/**
 * Deterministic Fallback Generator for prompts when Gemini AI is offline or unconfigured
 */
function generateDeterministicDiagramFromPrompt(
  prompt: string,
  theme: ThemePreset
): { diagram: ExtractedDiagram; xml: string } {
  const clean = prompt.trim();
  // Extract potential component tokens from prompt
  const tokens = clean
    .split(/(?:-->|->|➔|=>|connects to|calls|routes to|\n|\band\b|,)/i)
    .map((t) => t.trim().replace(/^[-*•0-9.)\s]+/, '').replace(/["']/g, ''))
    .filter((t) => t.length >= 2 && !/^(the|a|an|to|is|with|for|via)$/i.test(t));

  const uniqueLabels = Array.from(new Set(tokens.length > 0 ? tokens : ['Web Client', 'API Gateway', 'Core Service', 'Database']));

  const nodes = uniqueLabels.map((label, idx) => {
    const isActor = /\b(user|client|browser|mobile|app|customer)\b/i.test(label);
    const isDb = /\b(db|database|sql|postgres|mysql|dynamo|mongo|redis|s3|storage)\b/i.test(label);
    const isQueue = /\b(queue|kafka|sqs|event|bus|topic|stream)\b/i.test(label);
    const isGateway = /\b(gateway|waf|proxy|ingress|alb|load balancer|router)\b/i.test(label);

    const shape = isActor ? 'actor' : isDb ? 'cylinder' : isQueue ? 'rounded' : isGateway ? 'rounded' : 'rectangle';

    return {
      id: `node_${idx + 1}`,
      label,
      shape: shape as any,
      x: 80 + idx * 220,
      y: isDb ? 400 : isQueue ? 400 : 260,
      width: isActor ? 80 : 150,
      height: isActor ? 90 : 70,
    };
  });

  const edges = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    edges.push({
      id: `edge_${i + 1}`,
      source: nodes[i].id,
      target: nodes[i + 1].id,
      label: 'HTTPS / TLS',
    });
  }

  const diagram: ExtractedDiagram = {
    title: clean.slice(0, 40) || 'Synthesized Architecture',
    nodes,
    edges,
  };

  const enhanced = normalizeAndEnhanceDiagram(diagram, {
    orientation: 'left-to-right',
    alignTiers: false,
    applyHarmonizedColors: true,
  });

  const xml = synthesizeDrawioXml(enhanced, theme);
  return { diagram: enhanced, xml };
}
