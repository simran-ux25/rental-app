# NGINX Ingress Controller, bound to host ports 80/443 of the kind node
resource "helm_release" "ingress_nginx" {
  name             = "ingress-nginx"
  namespace        = "ingress-nginx"
  create_namespace = true
  repository       = "https://kubernetes.github.io/ingress-nginx"
  chart            = "ingress-nginx"
  version          = "4.11.5"
  values = [yamlencode({
    controller = {
      hostPort = { enabled = true }
      service  = { type = "ClusterIP" }
    }
  })]
}

resource "kubernetes_ingress_v1" "app" {
  metadata {
    name      = "vehicle-rental-ingress"
    namespace = kubernetes_namespace.app.metadata[0].name
    annotations = {
      # keep quiet WebSocket connections open
      "nginx.ingress.kubernetes.io/proxy-read-timeout" = "3600"
      "nginx.ingress.kubernetes.io/proxy-send-timeout" = "3600"
    }
  }
  spec {
    ingress_class_name = "nginx"
    rule {
      http {
        path {
          path      = "/"
          path_type = "Prefix"
          backend {
            service {
              name = "gateway"
              port {
                number = 8080
              }
            }
          }
        }
      }
    }
  }
  depends_on = [helm_release.ingress_nginx]
}
