#services.tf
module "gateway" {
  source = "./modules/service"

  name      = "gateway"
  namespace = kubernetes_namespace.app.metadata[0].name
  image     = "gateway-service:latest"
  port      = 8080
  replicas  = 1

  hpa_min        = 2
  hpa_max        = 10
  hpa_cpu_target = 60
  depends_on = [
    kubernetes_secret.app,
    kubernetes_stateful_set.mysql,
    kubernetes_stateful_set.redis,
    kubernetes_deployment.kafka,
  ]

  env_vars = {
    GATEWAY_PORT   = "8080"
    REDIS_HOST     = "redis"
    REDIS_PORT     = "6379"


    USER_SERVICE_URL              = "http://user-service:5000"
    VEHICLE_INVENTORY_SERVICE_URL = "http://inventory-service:5001"
    SEARCH_SERVICE_URL            = "http://search-service:5002"
    BOOKING_SERVICE_URL           = "http://booking-service:5003"
    OPERATOR_SERVICE_URL          = "http://operator-service:5004"
    LOCATION_SERVICE_URL          = "http://location-service:5007"
    ANALYTICS_SERVICE_URL         = "http://analytics-service:5005"
    NOTIFICATION_SERVICE_URL      = "http://notification-service:5006"
  }
}


module "user_service" {
  source = "./modules/service"

  name      = "user-service"
  namespace = kubernetes_namespace.app.metadata[0].name
  image     = "user-service:latest"
  port      = 5000
  replicas  = 1

  hpa_min        = 1
  hpa_max        = 4
  hpa_cpu_target = 70
  secret_env = {
    SMTP_USER  = "SMTP_USER"
    SMTP_PASS  = "SMTP_PASS"
    EMAIL_USER = "SMTP_USER"
    JWT_SECRET = "JWT_SECRET"
    DB_PASSWORD = "DB_PASSWORD"
  }
  depends_on = [
    kubernetes_secret.app,
    kubernetes_stateful_set.mysql,
    kubernetes_stateful_set.redis,
    kubernetes_deployment.kafka,
  ]

  env_vars = {
    SMTP_HOST   = var.smtp_host
    SMTP_PORT   = tostring(var.smtp_port)
    BACKEND_URL = var.public_url
    PORT           = "5000"

    DB_HOST     = "mysql"
    DB_PORT     = "3306"
    DB_USER     = "root"
    DB_NAME     = "rental_auth"
  }
}


module "inventory_service" {
  source = "./modules/service"

  name      = "inventory-service"
  namespace = kubernetes_namespace.app.metadata[0].name
  image     = "inventory-service:latest"
  port      = 5001
  replicas  = 1

  hpa_min        = 1
  hpa_max        = 5
  hpa_cpu_target = 70
  secret_env = {
    JWT_SECRET = "JWT_SECRET"
    DB_PASSWORD = "DB_PASSWORD"
  }
  depends_on = [
    kubernetes_secret.app,
    kubernetes_stateful_set.mysql,
    kubernetes_stateful_set.redis,
    kubernetes_deployment.kafka,
  ]

  env_vars = {
    PORT           = "5001"

    DB_HOST     = "mysql"
    DB_PORT     = "3306"
    DB_USER     = "root"
    DB_NAME     = "rental_inventory"

    KAFKA_BROKER = "kafka:9092"
  }
}


module "search_service" {
  source = "./modules/service"

  name      = "search-service"
  namespace = kubernetes_namespace.app.metadata[0].name
  image     = "search-service:latest"
  port      = 5002
  replicas  = 1

  hpa_min        = 2
  hpa_max        = 8
  hpa_cpu_target = 60
  secret_env = {
    DB_PASSWORD = "DB_PASSWORD"
  }
  depends_on = [
    kubernetes_secret.app,
    kubernetes_stateful_set.mysql,
    kubernetes_stateful_set.redis,
    kubernetes_deployment.kafka,
  ]

  env_vars = {
    PORT           = "5002"

    DB_HOST     = "mysql"
    DB_PORT     = "3306"
    DB_USER     = "root"
    DB_NAME     = "rental_inventory"
  }
}


module "booking_service" {
  source = "./modules/service"

  name      = "booking-service"
  namespace = kubernetes_namespace.app.metadata[0].name
  image     = "booking-service:latest"
  port      = 5003
  replicas  = 1

  hpa_min        = 1
  hpa_max        = 5
  hpa_cpu_target = 70
  secret_env = {
    JWT_SECRET = "JWT_SECRET"
    DB_PASSWORD = "DB_PASSWORD"
  }
  depends_on = [
    kubernetes_secret.app,
    kubernetes_stateful_set.mysql,
    kubernetes_stateful_set.redis,
    kubernetes_deployment.kafka,
  ]

  env_vars = {
    KAFKA_BROKER = "kafka:9092"
    REDIS_HOST     = "redis"
    REDIS_PORT     = "6379"
    PORT           = "5003"

    DB_HOST     = "mysql"
    DB_PORT     = "3306"
    DB_USER     = "root"
    DB_NAME     = "rental_inventory"
  }
}


module "operator_service" {
  source = "./modules/service"

  name      = "operator-service"
  namespace = kubernetes_namespace.app.metadata[0].name
  image     = "operator-service:latest"
  port      = 5004
  replicas  = 1

  hpa_min        = 1
  hpa_max        = 2
  hpa_cpu_target = 80
  secret_env = {
    JWT_SECRET = "JWT_SECRET"
    DB_PASSWORD = "DB_PASSWORD"
    MINIO_SECRET_KEY = "MINIO_PASSWORD"
  }
  depends_on = [
    kubernetes_secret.app,
    kubernetes_stateful_set.mysql,
    kubernetes_stateful_set.redis,
    kubernetes_deployment.kafka,
  ]

  env_vars = {
    PORT           = "5004"

    DB_HOST      = "mysql"
    DB_PORT      = "3306"
    DB_USER      = "root"
    DB_NAME      = "operator_svc"
    KAFKA_BROKER = "kafka:9092"

    MINIO_ENDPOINT = "minio"
    MINIO_PORT     = "9000"
  }
}


module "location_service" {
  source = "./modules/service"

  name      = "location-service"
  namespace = kubernetes_namespace.app.metadata[0].name
  image     = "location-service:latest"
  port      = 5007
  replicas  = 1

  hpa_min        = 1
  hpa_max        = 4
  hpa_cpu_target = 70
  secret_env = {
    JWT_SECRET = "JWT_SECRET"
  }
  depends_on = [
    kubernetes_secret.app,
    kubernetes_stateful_set.mysql,
    kubernetes_stateful_set.redis,
    kubernetes_deployment.kafka,
  ]

  env_vars = {
    PORT           = "5007"

    REDIS_HOST = "redis"
    REDIS_PORT = "6379"

    KAFKA_BROKER = "kafka:9092"
  }
}


module "analytics_service" {
  source = "./modules/service"

  name      = "analytics-service"
  namespace = kubernetes_namespace.app.metadata[0].name
  image     = "analytics-service:latest"
  port      = 5005
  replicas  = 1

  hpa_min        = 1
  hpa_max        = 4
  hpa_cpu_target = 80
  secret_env = {
    JWT_SECRET = "JWT_SECRET"
    MYSQL_PASSWORD = "DB_PASSWORD"
  }
  depends_on = [
    kubernetes_secret.app,
    kubernetes_stateful_set.mysql,
    kubernetes_stateful_set.redis,
    kubernetes_deployment.kafka,
  ]

  env_vars = {
    PORT           = "5005"

    MYSQL_HOST     = "mysql"
    MYSQL_PORT     = "3306"
    MYSQL_USER     = "root"
    MYSQL_DATABASE = "vehicle_tracking"

    REDIS_HOST = "redis"
    REDIS_PORT = "6379"

    KAFKA_BROKER = "kafka:9092"
  }
}


module "notification_service" {
  source = "./modules/service"

  name      = "notification-service"
  namespace = kubernetes_namespace.app.metadata[0].name
  image     = "notification-service:latest"
  port      = 5006
  replicas  = 1

  hpa_min        = 1
  hpa_max        = 3
  hpa_cpu_target = 80
  secret_env = {
    JWT_SECRET = "JWT_SECRET"
    MYSQL_PASSWORD = "DB_PASSWORD"
    SMTP_USER = "SMTP_USER"
    SMTP_PASS = "SMTP_PASS"
  }
  depends_on = [
    kubernetes_secret.app,
    kubernetes_stateful_set.mysql,
    kubernetes_stateful_set.redis,
    kubernetes_deployment.kafka,
  ]

  env_vars = {
    OPERATOR_EMAIL = var.operator_email
    SMTP_HOST = var.smtp_host
    SMTP_PORT = tostring(var.smtp_port)
    PORT           = "5006"
    MYSQL_HOST     = "mysql"
    MYSQL_PORT     = "3306"
    MYSQL_USER     = "root"
    MYSQL_DATABASE = "vehicle_tracking"

    KAFKA_BROKER = "kafka:9092"
  }
}