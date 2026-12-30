resource "kubernetes_secret" "app" {
  metadata {
    name      = "app-secret"
    namespace = kubernetes_namespace.app.metadata[0].name
  }

  # the provider base64-encodes these itself
  data = {
    DB_PASSWORD    = var.mysql_root_password
    JWT_SECRET     = var.jwt_secret
    SMTP_USER      = var.smtp_user
    SMTP_PASS      = var.smtp_pass
    MINIO_PASSWORD = var.minio_password
  }

  depends_on = [kubernetes_namespace.app]
}
