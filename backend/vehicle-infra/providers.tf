# providers.tf
# -----------
# Tells Terraform WHICH tool to use and HOW to connect to it.
# The Kubernetes provider lets Terraform create resources inside your cluster.
#
# kube_context is the cluster name from terraform.tfvars:
#   Kind      → "kind-vehicle-rental"
#   Minikube  → "minikube"

provider "kubernetes" {
  config_path    = var.kube_config_path
  config_context = var.kube_context
}


# Helm provider
# Used by Terraform to install Helm charts into the cluster.

provider "helm" {
  kubernetes {
    config_path    = var.kube_config_path
    config_context = var.kube_context
  }
}