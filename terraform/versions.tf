terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.5"
    }
  }

  # Uncomment and configure remote S3 backend once state bucket is created
  # backend "s3" {
  #   bucket         = "datk-terraform-state"
  #   key            = "prod/terraform.tfstate"
  #   region         = "eu-central-1"
  #   encrypt        = true
  #   dynamodb_table = "datk-terraform-locks"
  # }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = merge(
      {
        Project     = "DATK"
        Environment = var.environment
        ManagedBy   = "Terraform"
        Repository  = "https://github.com/getndazn/DATK"
      },
      var.tags
    )
  }
}

