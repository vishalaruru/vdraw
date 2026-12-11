# DATK — DAZN Architect's Tool Kit
**Enterprise Cloud Architecture Studio & Intelligent Engineering Workbench**

---

| **Attribute** | **Details** |
| :--- | :--- |
| **Document Status** | 🟢 **APPROVED / LIVE PRODUCTION** |
| **Primary Domain / URL** | [https://datk.acc.dazn-stage.com](https://datk.acc.dazn-stage.com) |
| **GitHub Repository** | [https://github.com/getndazn/DATK](https://github.com/getndazn/DATK) |
| **AWS Account** | `240680620468` (Global Edge / `eu-central-1`) |
| **Target Audience** | Enterprise Architects, Solutions Architects, Principal Engineers, Security Champions, Engineering Leads |
| **Owner / Maintainer** | Core Architecture & Engineering Productivity |
| **Last Updated** | November 2026 |

---

## 1. Executive Summary & Vision

Traditional architecture diagramming tools (e.g., standard Draw.io, Lucidchart, Miro) are **passive vector canvases**. They capture boxes and arrows, but lack semantic understanding: they cannot calculate whether an architecture meets its four-nines SLA target, cannot detect missing perimeter authentication or unencrypted VPC hops, and cannot translate diagrams into infrastructure code.

**DATK (DAZN Architect's Tool Kit)** transforms diagramming into an **active, intelligent engineering workbench**. Built on top of an enterprise-grade Draw.io canvas wrapped in a modern React/TypeScript studio, DATK analyzes diagrams in real time to deliver:

1. **Reliability & Availability Mathematics**: Automatic calculation of serial/parallel composite availability ($A = \prod A_i$) and tail latency ($P50/P95/P99$).
2. **Automated Security & SOLID Linting**: Instant detection of Zero-Trust violations, missing WAFs, single points of failure (SPOF), and circular service dependencies, paired with one-click **Surgical Auto-Fix**.
3. **AI-Powered Architecture Synthesis**: Whiteboard sketch-to-diagram recognition, conversational XML copilot, and bi-directional prompt engineering via Google Gemini.
4. **Resilience & Chaos Simulation**: Interactive Chaos Monkey blast-radius simulator and animated SVG traffic packet visualizer.
5. **Code & IaC Interoperability**: Bi-directional parsing and export between visual graphs and Terraform, Kubernetes, Docker Compose, and SQL/Prisma schemas.
6. **Stakeholder Collaboration**: Exporting self-contained, interactive HTML blueprints complete with search, dark mode, pan/zoom, and component inspection drawers.

---

## 2. Live Environments & Cloud Infrastructure

DATK is deployed globally via AWS CloudFront with Origin Access Control (OAC) to a private, encrypted S3 bucket.

### 2.1 Infrastructure Endpoints

| Resource | Value / Identifier | Notes |
| :--- | :--- | :--- |
| **Production URL** | `https://datk.acc.dazn-stage.com` | Route 53 ALIAS record to CloudFront |
| **CloudFront Distribution** | `E398LI450UY0NV` | Global Edge Network, TLS 1.3, HTTP/2 |
| **S3 Origin Bucket** | `datk-prod-app-3vg3aw94` | Private, SSE-AES256, 100% Block Public Access |
| **Route 53 Hosted Zone** | `ZA5DYW9SIVMEW` | Domain: `acc.dazn-stage.com` |
| **ACM TLS Certificate** | `arn:aws:acm:us-east-1:240680620468:certificate/a5369908-fd22-4e11-b6b2-f7bb967d1921` | Wildcard: `*.acc.dazn-stage.com` |
| **CI/CD IAM Role** | `arn:aws:iam::240680620468:role/automation-gha-ci` | GitHub OIDC federation with repository scoping |

### 2.2 Cloud Architecture Diagram

```
                     ┌────────────────────────────────────────────────────────┐
                     │                  Enterprise Browser                    │
                     └───────────────────────────┬────────────────────────────┘
                                                 │ HTTPS :443 (TLS 1.3)
                                                 ▼
                     ┌────────────────────────────────────────────────────────┐
                     │          Route 53 DNS (ZA5DYW9SIVMEW)                  │
                     │          datk.acc.dazn-stage.com                       │
                     └───────────────────────────┬────────────────────────────┘
                                                 │ Alias Target
                                                 ▼
                     ┌────────────────────────────────────────────────────────┐
                     │      CloudFront CDN Edge Network (E398LI450UY0NV)      │
                     │  - Custom SSL / ACM Wildcard Certificate               │
                     │  - SPA 403 / 404 Rewrite to /index.html                │
                     │  - Cache: /assets/* (1yr immutable) | index.html (0s)  │
                     └───────────────────────────┬────────────────────────────┘
                                                 │ Origin Access Control (OAC)
                                                 │ Signed SigV4 Requests
                                                 ▼
                     ┌────────────────────────────────────────────────────────┐
                     │             Private S3 Origin Bucket                   │
                     │            (datk-prod-app-3vg3aw94)                    │
                     │  - All Public Access Blocked                           │
                     │  - Default Encryption: AES-256                         │
                     │  - Static Single Page Application Bundle (dist/)       │
                     └────────────────────────────────────────────────────────┘
```

---

## 3. Key Feature Suites & Capabilities

DATK organizes its toolchain into intuitive, pastel-themed menu suites in the studio header:

### 3.1 🧠 AI Architecture Suite (Amber Pastel)
* **Sketch / Image to Architecture**: Upload whiteboard sketches, paper diagrams, or screenshots. The multimodal vision model parses boxes, text, and arrows into native editable Draw.io XML shapes.
* **Conversational Copilot**: Inline chat allowing architects to instruct: *"Add an AWS Redis ElastiCache cluster between API and Aurora"*, *"Insert API Gateway with WAF"*, or *"Rename ECS to EKS"*.
* **Surgical Edit Engine**: Edits the live XML graph in place—preserving existing layout coordinates, node sizes, and styling without redrawing the canvas.
* **Architecture → AI Prompt (Reverse Prompting)**: Reverse-engineers any canvas diagram into an RFC-grade engineering specification, structured natural language prompt, and Mermaid diagram.

### 3.2 ⚡ Reliability, SLA & Chaos Engineering (Teal Pastel)
* **Composite SLA Calculator**: Computes serial ($A = \prod A_i$) and parallel availability, showing real-time monthly allowable downtime and highlighting weak links.
* **Tail Latency Profiler**: Simulates cumulative P50, P95, and P99 latency down critical execution paths.
* **Chaos Monkey Blast Radius**: Select any node to simulate a simulated outage. Downstream dependencies turn crimson, quantifying consumer impact.
* **Traffic Flow Simulation**: Injects animated SVG pulse strokes along connector paths to visualize live request propagation.

### 3.3 🛡️ Security & Architecture Linters (Rose Pastel)
* **Security & SOLID Auditor**: Evaluates diagrams against Zero-Trust boundaries, perimeter defense (WAF/Shield), DB public exposure, and single points of failure.
* **Surgical Auto-Fix**: Automatically injects missing remediation components (e.g., AWS WAF, Shield, NatGateway, KMS) directly in-place without disturbing the rest of the diagram.
* **STRIDE Threat Modeler**: Automated threat model generation evaluating Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, and Elevation of Privilege across identified trust boundaries.

### 3.4 📐 IaC & Technical Documentation (Indigo Pastel)
* **Reverse IaC Engine**: Paste Terraform (`.tf`), Kubernetes manifests (`.yaml`), or Docker Compose configs to automatically generate visual cloud diagrams.
* **Export to Terraform**: Converts visual diagram shapes and topologies into starter Terraform HCL modules.
* **ADR (Architecture Decision Record) Generator**: Creates Markdown and Confluence-compatible ADRs from canvas diagrams.
* **SQL / Prisma to ERD**: Paste SQL DDL or Prisma schemas to generate entity relationship diagrams.

### 3.5 🎨 Studio Ergonomics & Layout (Zinc / Slate Pastel)
* **Deterministic Layout Beautifier**: Auto-aligns peer services, normalizes grid spacing, and routes connectors around obstacles.
* **Icon Beautifier**: Replaces plain rectangles with authentic multi-cloud stencils (AWS, GCP, Azure, Kubernetes, and popular developer tools).
* **Multi-Tab Workspaces**: Work on multiple architectures simultaneously with local auto-save and tab renaming.
* **Command Palette (`⌘K` / `Ctrl+K`)**: Rapid keyboard navigation across all studio tools, templates, and actions.

### 3.6 📦 Standalone Interactive HTML Export
* Generates zero-dependency, self-contained single-file HTML documents.
* Embedded features: Full pan/zoom canvas, dark mode toggle, node search with glowing amber highlight overlays, and a metadata inspector drawer.
* Shareable with leadership and engineering teams without requiring Draw.io or any external software.

### 3.7 📝 Architecture Review & Workshop Studio (Gold / Violet Pastel)
* **Interactive Sticky Notes**: Drop color-coded review notes (Classic Yellow, Mint Green, Sky Blue, Lavender Purple, Warm Peach, Soft Rose) directly on top of the active canvas to tag nodes with feedback, discussion points, or risks. Notes dynamically adapt their container dimensions and enforce strict CSS word-breaking (`word-break: break-word`, `overflow-wrap: anywhere`, and zero-width break insertion) to prevent text from overflowing or clipping. Notes are injected non-destructively into the diagram `<root>` and persist seamlessly across Draw.io, PNG, SVG, and Standalone Interactive HTML exports.
* **Excalidraw-Inspired Freehand Drawing & Laser Pointer**: An interactive vector annotation overlay over the canvas. Includes a precision Pen, semi-transparent Highlighter, and real-time fading Laser Pointer for guided walkthroughs. Drawings persist on the canvas and support a dedicated Selection Tool (`V`) with bounding-box transformation handles, drag-to-move, and selective deletion (`Delete`/`Backspace`). Includes full keyboard shortcuts (`V`, `P`, `H`, `K`, `Esc`).
* **Time-Boxed Review Timer & 10s Audio Countdown**: Configurable meeting timer with one-click presets (`5m`, `10m`, `15m`, `25m`, `45m`) and custom duration inputs (`1m` to `59m`). Features an urgent pulsing header badge and automatically plays an accelerated 10-second countdown audio cue at `t=10s` onwards, concluding with a time's-up chime.

---

## 4. Technology Stack & Software Architecture

| Layer | Technologies |
| :--- | :--- |
| **Frontend Framework** | React 18, TypeScript 5, Vite 5 |
| **Styling & Icons** | Tailwind CSS 3, Lucide React Icons |
| **Diagramming Engine** | Draw.io Embedded (`https://embed.diagrams.net`) via postMessage Protocol |
| **AI / Multimodal** | Google Gemini API (gemini-2.5-flash / gemini-2.5-pro) |
| **IaC / Deployment** | Terraform 1.5+, AWS Provider ~> 5.0, GitHub Actions CI/CD |
| **Hosting & CDN** | AWS S3, CloudFront OAC, Route 53, ACM |

### Diagram Integration Protocol (Draw.io Iframe Bridge)

```
┌─────────────────────────────────┐                 ┌──────────────────────────────────┐
│      DATK React Studio Host     │                 │   Draw.io Sandbox (iframe)       │
│                                 │                 │   embed.diagrams.net             │
│  - State Management             │                 │                                  │
│  - AI & Mathematical Linters    │                 │  - Canvas Rendering              │
│  - UI Navigation & Modals       │                 │  - Vector Shape Library          │
└───────────────┬─────────────────┘                 └──────────────────┬───────────────┘
                │                                                      │
                │ 1. postMessage: {"action": "load", "xml": "..."}     │
                │─────────────────────────────────────────────────────>│
                │                                                      │
                │ 2. postMessage: {"event": "export", "data": "..."}   │
                │<─────────────────────────────────────────────────────│
                │                                                      │
                │ 3. postMessage: {"action": "merge", "xml": "..."}    │
                │─────────────────────────────────────────────────────>│
```

---

## 5. CI/CD & Deployment Workflow

Deployment is fully automated via GitHub Actions on every push or merge to the `main` branch.

### 5.1 Pipeline Steps ([`.github/workflows/deploy.yml`](https://github.com/getndazn/DATK/blob/main/.github/workflows/deploy.yml))

1. **Checkout & Dependency Cache**: Clones repository, installs locked npm dependencies.
2. **TypeScript & Production Build**: Runs `npm run build` to generate compiled static assets in `dist/`.
3. **AWS Authentication via GitHub OIDC**: Assumes IAM role `arn:aws:iam::240680620468:role/automation-gha-ci` without static credentials.
4. **S3 Asset Synchronization**:
   - `dist/assets/*` synced with `--cache-control "public, max-age=31536000, immutable"`
   - `dist/index.html` synced with `--cache-control "no-cache, no-store, must-revalidate"`
5. **CloudFront Invalidation**: Creates invalidation `/*` on distribution `E398LI450UY0NV` for instant worldwide propagation.

---

## 6. Local Development & Getting Started

### 6.1 Prerequisites
* Node.js 18.x or 20.x
* npm 9.x or higher

### 6.2 Setup Instructions

```bash
# 1. Clone repository
git clone https://github.com/getndazn/DATK.git
cd DATK

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Set your Gemini API key in .env:
# VITE_GEMINI_API_KEY=your_key_here

# 4. Start local development server
npm run dev
# Studio running at: http://localhost:5173
```

### 6.3 Building for Production

```bash
npm run build
# Compiled bundle output in dist/
```

---

## 7. Security, Privacy & Data Governance

1. **Canvas Data Privacy**: All diagrams, notes, and architectural metadata remain inside the user's browser memory and local storage. No diagrams are uploaded to external databases.
2. **AI Processing**: Diagram XML is sent to Google Gemini **only** when an explicit AI action is triggered (e.g., Copilot chat, Sketch-to-diagram, Reverse Prompt). No telemetry or proprietary architectural data is shared with external services.
3. **S3 Storage Lockdown**: The S3 bucket has public access completely blocked. Only CloudFront with valid OAC signatures can fetch static files.

---

## 8. Useful Links & Documentation

* **Functional Documentation & Visual Guide**: [DATK - Functional Documentation & Visual Guide](https://livesport.atlassian.net/wiki/spaces/~71202000402f27c2b541e290fa154350700737/pages/11504092175/DATK+-+Functional+Documentation+Visual+Guide)
* **Live Application**: [https://datk.acc.dazn-stage.com](https://datk.acc.dazn-stage.com)
* **GitHub Repository**: [getndazn/DATK](https://github.com/getndazn/DATK)
* **Architecture Internals**: [`docs/ARCHITECTURE_INTERNALS.md`](https://github.com/getndazn/DATK/blob/main/docs/ARCHITECTURE_INTERNALS.md)
* **Contributing Guidelines**: [`docs/CONTRIBUTING.md`](https://github.com/getndazn/DATK/blob/main/docs/CONTRIBUTING.md)
* **AWS Deployment Guide**: [`docs/DEPLOYMENT_AWS.md`](https://github.com/getndazn/DATK/blob/main/docs/DEPLOYMENT_AWS.md)

