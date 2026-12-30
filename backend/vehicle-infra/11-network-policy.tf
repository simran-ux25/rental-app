resource "kubernetes_network_policy" "default_deny" {
  metadata {
    name      = "default-deny"
    namespace = kubernetes_namespace.app.metadata[0].name
  }
  spec {
    pod_selector {}
    policy_types = ["Ingress"]
  }
}

resource "kubernetes_network_policy" "gateway" {
  metadata {
    name      = "gateway"
    namespace = kubernetes_namespace.app.metadata[0].name
  }
  spec {
    pod_selector {
      match_expressions {
        key      = "app"
        operator = "In"
        values   = ["gateway"]
      }
    }
    policy_types = ["Ingress"]
    ingress {
      from {
        namespace_selector {
          match_labels = { "kubernetes.io/metadata.name" = "ingress-nginx" }
        }
      }
      from {
        namespace_selector {
          match_labels = { "kubernetes.io/metadata.name" = "monitoring" }
        }
      }
    }
  }
}

resource "kubernetes_network_policy" "services" {
  metadata {
    name      = "services"
    namespace = kubernetes_namespace.app.metadata[0].name
  }
  spec {
    pod_selector {
      match_expressions {
        key      = "tier"
        operator = "In"
        values   = ["app"]
      }
    }
    policy_types = ["Ingress"]
    ingress {
      from {
        pod_selector {
          match_labels = { tier = "app" }
        }
      }
      from {
        namespace_selector {
          match_labels = { "kubernetes.io/metadata.name" = "monitoring" }
        }
      }
    }
  }
}

resource "kubernetes_network_policy" "data_stores" {
  metadata {
    name      = "data-stores"
    namespace = kubernetes_namespace.app.metadata[0].name
  }
  spec {
    pod_selector {
      match_expressions {
        key      = "app"
        operator = "In"
        values   = ["mysql", "redis", "kafka", "zookeeper", "minio"]
      }
    }
    policy_types = ["Ingress"]
    ingress {
      from {
        pod_selector {
          match_labels = { tier = "app" }
        }
      }
      from {
        pod_selector {
          match_labels = { app = "kafka" }
        }
      }
      from {
        pod_selector {
          match_labels = { app = "zookeeper" }
        }
      }
    }
  }
}
