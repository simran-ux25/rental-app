# 1-namespace.tf
# ---------------
# STEP 1: The namespace.
#
# A Kubernetes namespace is like a project folder.
# Every resource you create (pods, services, secrets, etc.)
# goes inside this namespace so they're all grouped together.
#
# Apply just this first to verify your cluster connection works:
#   terraform apply -target=kubernetes_namespace.app


resource "kubernetes_namespace" "app" {
  metadata {
    name = var.namespace
    labels = {
      app = "vehicle-rental"
    }
  }
}
