variable "aws_region" {
  description = "The AWS region to deploy the infrastructure into"
  type        = string
  default     = "eu-central-1"
}

variable "environment" {
  description = "Deployment environment name (e.g. prod, staging, dev)"
  type        = string
  default     = "prod"
}

variable "project_name" {
  description = "Name of the project used in resource naming and tags"
  type        = string
  default     = "datk"
}

variable "custom_domain" {
  description = "Optional custom domain name for the application (e.g. datk.dazn.com). Leave empty to use CloudFront default domain."
  type        = string
  default     = ""
}

variable "route53_zone_id" {
  description = "Optional Route53 Hosted Zone ID if deploying to a custom domain with automatic DNS records"
  type        = string
  default     = ""
}

variable "acm_certificate_arn" {
  description = "Optional ACM certificate ARN in us-east-1 for CloudFront when using a custom domain. Required if custom_domain is provided."
  type        = string
  default     = ""
}

variable "price_class" {
  description = "CloudFront distribution price class (PriceClass_100 = NA & Europe, PriceClass_200 = Most regions, PriceClass_All = Global)"
  type        = string
  default     = "PriceClass_100"
}

variable "tags" {
  description = "Additional tags to assign to all resources"
  type        = map(string)
  default     = {}
}

