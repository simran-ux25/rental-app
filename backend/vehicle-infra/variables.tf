# variables.tf
# ------------
# All inputs for this project live here.
# Their ACTUAL values are set in terraform.tfvars.
#
# RULE: variables without a default are REQUIRED in terraform.tfvars.
#       variables with    a default are optional (you can override them).


# ── Cluster connection ────────────────────────────────────────────────────────

variable "kube_config_path" {
  description = "Path to your kubeconfig file (where kubectl stores cluster credentials)"
  type        = string
  default     = "~/.kube/config"
}

variable "kube_context" {
  description = "Cluster to connect to. Kind = 'kind-vehicle-rental'  Minikube = 'minikube'"
  type        = string
  default     = "kind-vehicle-rental-app"
}

variable "namespace" {
  description = "Kubernetes namespace — think of it as a folder for all your app resources"
  type        = string
  default     = "vehicle-rental"
}


# ── Docker images ─────────────────────────────────────────────────────────────


# ── Secrets (sensitive — won't appear in Terraform logs) ─────────────────────

variable "mysql_root_password" {
  description = "MySQL root password"
  type        = string
  sensitive   = true
}

variable "jwt_secret" {
  description = "Secret key used to sign JWT tokens. Shared by all services."
  type        = string
  sensitive   = true
}

variable "smtp_user" {
  description = "Gmail address used to send notification emails"
  type        = string
  sensitive   = true
}

variable "smtp_pass" {
  description = "Gmail App Password (not your normal Gmail password)"
  type        = string
  sensitive   = true
}


# ── Email config (non-sensitive) ──────────────────────────────────────────────

variable "smtp_host" {
  type    = string
  default = "smtp.gmail.com"
}

variable "smtp_port" {
  type    = number
  default = 587
}

variable "operator_email" {
  type    = string
}


# ── MySQL databases to auto-create on first boot ──────────────────────────────


# ── Replica counts (how many pods per service) ───────────────────────────────


# ── HPA — Horizontal Pod Autoscaler ──────────────────────────────────────────
# HPA watches CPU usage and adds/removes pods automatically.
# Min = never go below this many pods.
# Max = never go above this many pods.

variable "minio_password" {
  type      = string
  sensitive = true
}

variable "grafana_password" {
  type      = string
  sensitive = true
}

variable "public_url" {
  description = "URL users reach the gateway on, used in verification emails"
  type        = string
  default     = "http://localhost"
}
