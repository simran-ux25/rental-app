#monitoring.tf
resource "helm_release" "metrics_server" {
  name       = "metrics-server"
  namespace  = "kube-system"
  repository = "https://kubernetes-sigs.github.io/metrics-server/"
  chart      = "metrics-server"
  version    = "3.12.2"

  # needed on kind/minikube, which use self-signed kubelet certificates
  values = [yamlencode({ args = ["--kubelet-insecure-tls"] })]
}

resource "helm_release" "kube_prometheus_stack" {
  name             = "kube-prometheus-stack"
  namespace        = "monitoring"
  create_namespace = true
  repository       = "https://prometheus-community.github.io/helm-charts"
  chart            = "kube-prometheus-stack"
  version          = "78.2.1"

  values = [yamlencode({
    grafana = { enabled = false } # Grafana is installed separately below
    fullnameOverride = "kps"
    prometheus = {
      prometheusSpec = {
        additionalScrapeConfigs = [{
          job_name              = "app-pods"
          kubernetes_sd_configs = [{ role = "pod" }]
          relabel_configs = [
            { source_labels = ["__meta_kubernetes_pod_annotation_prometheus_io_scrape"], action = "keep", regex = "true" },
            { source_labels = ["__address__", "__meta_kubernetes_pod_annotation_prometheus_io_port"], action = "replace", regex = "([^:]+)(?::\\d+)?;(\\d+)", replacement = "$1:$2", target_label = "__address__" },
            { source_labels = ["__meta_kubernetes_pod_label_app"], target_label = "app" }
          ]
        }]
      }
    }
  })]
}

resource "helm_release" "loki" {
  name             = "loki"
  namespace        = "monitoring"
  create_namespace = true

  repository = "https://grafana.github.io/helm-charts"
  chart      = "loki"

  version = "6.30.1"

  values = [
  yamlencode({
    deploymentMode = "SingleBinary"

    loki = {
      auth_enabled = false

      commonConfig = {
        replication_factor = 1
      }

      storage = {
        type = "filesystem"
      }

      useTestSchema = true
    }

    singleBinary = {
      replicas = 1
    }

    read = {
      replicas = 0
    }

    write = {
      replicas = 0
    }

    backend = {
      replicas = 0
    }

    chunksCache = {
      enabled = false
    }

    resultsCache = {
      enabled = false
    }
  })
]
}

resource "helm_release" "promtail" {
  name      = "promtail"
  namespace = "monitoring"

  repository = "https://grafana.github.io/helm-charts"
  chart      = "promtail"

  version = "6.17.0"

  values = [
    yamlencode({
      config = {
        clients = [
          {
            url = "http://loki-gateway/loki/api/v1/push"
          }
        ]
      }
    })
  ]

  depends_on = [
    helm_release.loki
  ]
}


resource "helm_release" "grafana" {
  name             = "grafana"
  namespace        = "monitoring"
  create_namespace = true

  repository = "https://grafana.github.io/helm-charts"
  chart      = "grafana"

  version = "9.3.6"

  values = [
    yamlencode({
      adminUser     = "admin"
      adminPassword = var.grafana_password

      datasources = {
        "datasources.yaml" = {
          apiVersion = 1
          datasources = [
            { name = "Prometheus", uid = "prometheus", type = "prometheus", access = "proxy", url = "http://kps-prometheus.monitoring:9090", isDefault = true },
            { name = "Loki", uid = "loki", type = "loki", access = "proxy", url = "http://loki-gateway.monitoring" }
          ]
        }
      }

      dashboardProviders = {
        "providers.yaml" = {
          apiVersion = 1
          providers  = [{ name = "default", type = "file", options = { path = "/var/lib/grafana/dashboards/default" } }]
        }
      }
      dashboards = { default = { ridex = { json = file("${path.module}/dashboard.json") } } }

      persistence = {
        enabled = false
      }

      resources = {
        requests = {
          cpu    = "100m"
          memory = "128Mi"
        }

        limits = {
          cpu    = "300m"
          memory = "256Mi"
        }
      }
    })
  ]
}