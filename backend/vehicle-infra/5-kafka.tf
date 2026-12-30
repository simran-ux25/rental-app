# =============================================================================
# ZOOKEEPER SERVICE
# =============================================================================

resource "kubernetes_service" "zookeeper" {
  metadata {
    name      = "zookeeper"
    namespace = kubernetes_namespace.app.metadata[0].name
  }

  spec {
    selector = { app = "zookeeper" }

    port {
      name        = "client"
      port        = 2181
      target_port = 2181
      protocol    = "TCP"
    }

    type = "ClusterIP"
  }
}


# =============================================================================
# ZOOKEEPER DEPLOYMENT
# =============================================================================

resource "kubernetes_deployment" "zookeeper" {
  metadata {
    name      = "zookeeper"
    namespace = kubernetes_namespace.app.metadata[0].name
    labels    = { app = "zookeeper" }
  }

  spec {
    replicas = 1

    selector {
      match_labels = { app = "zookeeper" }
    }

    template {
      metadata {
        labels = { app = "zookeeper" }
      }

      spec {
        container {
          name              = "zookeeper"
          image             = "confluentinc/cp-zookeeper:7.5.0"
          image_pull_policy = "Always"

          port {
            container_port = 2181
          }

          env {
            name  = "ZOOKEEPER_CLIENT_PORT"
            value = "2181"
          }

          env {
            name  = "ZOOKEEPER_TICK_TIME"
            value = "2000"
          }

          readiness_probe {
            tcp_socket {
              port = 2181
            }
            initial_delay_seconds = 10
            period_seconds        = 5
            failure_threshold     = 6
          }
        }
      }
    }
  }
}


# =============================================================================
# KAFKA SERVICE
# =============================================================================

resource "kubernetes_service" "kafka" {
  metadata {
    name      = "kafka"
    namespace = kubernetes_namespace.app.metadata[0].name
  }

  spec {
    selector = { app = "kafka" }

    port {
      name        = "broker"
      port        = 9092
      target_port = 9092
      protocol    = "TCP"
    }

    type = "ClusterIP"
  }
}


# =============================================================================
# KAFKA DEPLOYMENT
# =============================================================================

resource "kubernetes_deployment" "kafka" {
  metadata {
    name      = "kafka"
    namespace = kubernetes_namespace.app.metadata[0].name
    labels    = { app = "kafka" }
  }

  spec {
    replicas = 1

    selector {
      match_labels = { app = "kafka" }
    }

    template {
      metadata {
        labels = { app = "kafka" }
      }

      spec {

        init_container {
          name    = "wait-for-zookeeper"
          image   = "busybox:1.36"
          command = ["sh", "-c", "until nc -z zookeeper 2181; do echo 'Waiting for Zookeeper...'; sleep 2; done"]
        }

        container {
          name              = "kafka"
          image             = "confluentinc/cp-kafka:7.5.0"
          image_pull_policy = "Always"

          port {
            container_port = 9092
          }

          env {
            name  = "KAFKA_BROKER_ID"
            value = "1"
          }

          env {
            name  = "KAFKA_ZOOKEEPER_CONNECT"
            value = "zookeeper:2181"
          }

          env {
            name  = "KAFKA_LISTENERS"
            value = "PLAINTEXT://0.0.0.0:9092"
          }

          env {
            name  = "KAFKA_ADVERTISED_LISTENERS"
            value = "PLAINTEXT://kafka:9092"
          }

          env {
            name  = "KAFKA_LISTENER_SECURITY_PROTOCOL_MAP"
            value = "PLAINTEXT:PLAINTEXT"
          }

          env {
            name  = "KAFKA_INTER_BROKER_LISTENER_NAME"
            value = "PLAINTEXT"
          }

          env {
            name  = "KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR"
            value = "1"
          }

          env {
            name  = "KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR"
            value = "1"
          }

          env {
            name  = "KAFKA_TRANSACTION_STATE_LOG_MIN_ISR"
            value = "1"
          }

          env {
            name  = "KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS"
            value = "0"
          }

          env {
            name  = "KAFKA_AUTO_CREATE_TOPICS_ENABLE"
            value = "true"
          }
        }
      }
    }
  }

  depends_on = [
    kubernetes_deployment.zookeeper,
    kubernetes_service.zookeeper
  ]
}