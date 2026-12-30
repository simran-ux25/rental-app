resource "kubernetes_service" "minio" {
  metadata {
    name      = "minio"
    namespace = kubernetes_namespace.app.metadata[0].name
  }

  spec {
    selector = {
      app = "minio"
    }

    port {
      name        = "api"
      port        = 9000
      target_port = 9000
    }

    port {
      name        = "console"
      port        = 9001
      target_port = 9001
    }

    type = "ClusterIP"
  }
}


resource "kubernetes_stateful_set" "minio" {
  metadata {
    name      = "minio"
    namespace = kubernetes_namespace.app.metadata[0].name
  }

  spec {
    service_name = "minio"

    replicas = 1

    selector {
      match_labels = {
        app = "minio"
      }
    }

    template {
      metadata {
        labels = {
          app = "minio"
        }
      }

      spec {
        container {
          name  = "minio"
          image = "minio/minio:RELEASE.2025-04-22T22-12-26Z"

          args = [
            "server",
            "/data",
            "--console-address",
            ":9001"
          ]

          port {
            container_port = 9000
          }

          port {
            container_port = 9001
          }

          env {
            name  = "MINIO_ROOT_USER"
            value = "admin"
          }

          env {
            name  = "MINIO_ROOT_PASSWORD"
            value_from {
              secret_key_ref {
                name = "app-secret"
                key  = "MINIO_PASSWORD"
              }
            }
          }

          volume_mount {
            name       = "minio-storage"
            mount_path = "/data"
          }
        }
      }
    }

    volume_claim_template {
      metadata {
        name = "minio-storage"
      }

      spec {
        access_modes = ["ReadWriteOnce"]

        resources {
          requests = {
            storage = "2Gi"
          }
        }
      }
    }
  }
}