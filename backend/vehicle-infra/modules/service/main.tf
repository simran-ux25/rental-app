#main.tf 
resource "kubernetes_deployment" "this" {
  metadata {
    name      = var.name
    namespace = var.namespace

    labels = {
      app = var.name
    }
  }

  spec {
    replicas = var.replicas

    strategy {
      type = "RollingUpdate"
      rolling_update {
        max_surge       = "1"
        max_unavailable = "0"
      }
    }

    selector {
      match_labels = {
        app = var.name
      }
    }

    template {
      metadata {
        labels = {
          app  = var.name
          tier = "app"
        }
        annotations = {
          "prometheus.io/scrape" = "true"
          "prometheus.io/port"   = tostring(var.port)
        }
      }

      spec {
        automount_service_account_token = false
        container {
          name  = var.name
          image = var.image

          image_pull_policy = "Never"

           resources {
    requests = {
      cpu    = "100m"
      memory = "128Mi"
    }

    limits = {
      cpu    = "500m"
      memory = "512Mi"
    }
  }

          port {
            container_port = var.port
          }

          readiness_probe {
            http_get {
              path = "/health"
              port = var.port
            }
            initial_delay_seconds = 5
            period_seconds        = 10
          }

          liveness_probe {
            http_get {
              path = "/health"
              port = var.port
            }
            initial_delay_seconds = 30
            period_seconds        = 20
          }

          dynamic "env" {
            for_each = var.secret_env
            content {
              name = env.key
              value_from {
                secret_key_ref {
                  name = "app-secret"
                  key  = env.value
                }
              }
            }
          }

          dynamic "env" {
            for_each = var.env_vars

            content {
              name  = env.key
              value = tostring(env.value)
            }
          }
        }
      }
    }
  }
}

resource "kubernetes_service" "this" {
  metadata {
    name      = var.name
    namespace = var.namespace
  }

  spec {
    selector = {
      app = var.name
    }

    port {
      port        = var.port
      target_port = var.port
    }

    type = "ClusterIP"
  }
}
