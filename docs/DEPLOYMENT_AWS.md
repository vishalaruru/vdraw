# 🚀 DATK — AWS Deployment & CI/CD Guide

This guide documents the enterprise cloud infrastructure and continuous deployment pipeline for **DATK (DAZN Architect's Tool Kit)**.

---

## 🏛️ Architecture Overview

DATK is deployed as a high-performance, globally distributed Single Page Application (SPA) on AWS using modern cloud native primitives:

```mermaid
flowchart LR
    subgraph Client["Edge Clients"]
        Browser["Enterprise Browser"]
    end

    subgraph AWS["AWS Cloud (eu-central-1 / Global)"]
        subgraph Edge["CloudFront Global Edge Network"]
            CDN["CloudFront Distribution<br/>TLS 1.3 / HTTPS / HTTP/2<br/>SPA 403/404 Rewrite to index.html"]
            OAC["Origin Access Control (OAC)<br/>SigV4 Signed Origin Requests"]
        end

        subgraph Storage["S3 Storage Layer"]
            S3["Private S3 Bucket<br/>SSE-AES256 Encryption<br/>Public Access 100% Blocked<br/>Bucket Versioning Enabled"]
        end
    end

    Browser -->|HTTPS :443| CDN
    CDN -->|OAC Signed Auth| S3
```

### Security & Operational Guardrails:
1. **Zero Public S3 Access**: All 4 S3 Block Public Access controls are enabled. The S3 bucket policy allows `s3:GetObject` **exclusively** to the CloudFront distribution via AWS Origin Access Control (`AWS:SourceArn` condition).
2. **Global Edge Caching**: Assets (`/assets/*`) are served with 1-year immutable caching (`max-age=31536000, immutable`), while `index.html` is served with `no-cache, no-store, must-revalidate` to guarantee instant propagation of new releases.
3. **Client-Side Routing Resiliency**: CloudFront custom error responses intercept `403` and `404` errors and serve `/index.html` with HTTP `200 OK`, enabling flawless deep-linking in the React SPA.

---

## 📦 Terraform Infrastructure

The complete infrastructure is provisioned as code under [`terraform/`](file:///Users/VishalKumar.Aruru/github/DATK/terraform/):

| File | Purpose |
| :--- | :--- |
| [`versions.tf`](file:///Users/VishalKumar.Aruru/github/DATK/terraform/versions.tf) | Minimum Terraform version (`>= 1.5.0`), AWS provider (`~> 5.0`), and default tags |
| [`variables.tf`](file:///Users/VishalKumar.Aruru/github/DATK/terraform/variables.tf) | Parameter definitions for region, environment, custom domains, and price class |
| [`main.tf`](file:///Users/VishalKumar.Aruru/github/DATK/terraform/main.tf) | S3 bucket, CloudFront distribution, OAC, bucket policies, and optional Route53 records |
| [`outputs.tf`](file:///Users/VishalKumar.Aruru/github/DATK/terraform/outputs.tf) | Outputs `app_url`, `cloudfront_distribution_id`, `s3_bucket_name`, and `s3_bucket_arn` |
| [`terraform.tfvars.example`](file:///Users/VishalKumar.Aruru/github/DATK/terraform/terraform.tfvars.example) | Example variable configuration for production and staging |

### Manual Terraform Commands

```bash
cd terraform

# 1. Initialize providers
terraform init

# 2. Review execution plan
terraform plan

# 3. Apply infrastructure
terraform apply -auto-approve

# 4. Inspect live URLs and IDs
terraform output
```

---

## 🔄 GitHub Actions CI/CD Pipeline

The automated pipeline is defined in [`.github/workflows/deploy.yml`](file:///Users/VishalKumar.Aruru/github/DATK/.github/workflows/deploy.yml).

### Pipeline Stages:
1. **Build & Verify Artifacts**:
   - Compiles TypeScript and runs `npm run build`.
   - Verifies production bundle integrity.
   - Archives `dist/` as a workflow artifact.
2. **Infrastructure Provisioning (`workflow_dispatch`)**:
   - Optional parameter to apply or update Terraform infrastructure directly from GitHub Actions.
3. **Deploy to S3 & CloudFront**:
   - Syncs static assets to the private S3 bucket with optimized cache-control headers.
   - Invalidates CloudFront distribution edge caches (`/*`) for immediate availability.

### Required GitHub Secrets & Variables

Configure these under **GitHub Repository → Settings → Secrets and variables → Actions**:

| Secret Name | Description | Example / Source |
| :--- | :--- | :--- |
| `AWS_S3_BUCKET` | Target S3 bucket name | Output from `terraform output -raw s3_bucket_name` |
| `CLOUDFRONT_DISTRIBUTION_ID` | CloudFront Distribution ID | Output from `terraform output -raw cloudfront_distribution_id` |
| `AWS_REGION` | AWS Deployment Region | `eu-central-1` |
| `AWS_ACCESS_KEY_ID` | CI/CD Deployment User Key | IAM Access Key |
| `AWS_SECRET_ACCESS_KEY` | CI/CD Deployment Secret Key | IAM Secret Key |
| `AWS_ROLE_ARN` *(Recommended alternative)* | IAM Role for GitHub OIDC | `arn:aws:iam::240680620468:role/GitHubActionsDATKDeploy` |

---

## 🌐 Custom Domain Setup (Optional)

To serve DATK under a corporate domain such as `datk.dazn.com`:
1. Provision an SSL/TLS certificate in **`us-east-1`** (N. Virginia is required by CloudFront) via AWS Certificate Manager (ACM).
2. Set the variables in `terraform/terraform.tfvars`:
   ```hcl
   custom_domain       = "datk.dazn.com"
   acm_certificate_arn = "arn:aws:acm:us-east-1:240680620468:certificate/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
   route53_zone_id     = "Z0123456789ABC"
   ```
3. Run `terraform apply`. Terraform will bind the alias to the distribution and configure Route53 A & AAAA alias records automatically.

