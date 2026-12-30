variable "name" {
  type = string
}

variable "namespace" {
  type = string
}

variable "image" {
  type = string
}

variable "port" {
  type = number
}

variable "replicas" {
  type = number
}

variable "env_vars" {
  type    = map(string)
  default = {}
}

variable "enable_hpa" {
  type    = bool
  default = true
}

variable "hpa_min" {
  type    = number
  default = 1
}

variable "hpa_max" {
  type    = number
  default = 5
}

variable "hpa_cpu_target" {
  type    = number
  default = 70
}

variable "secret_env" {
  description = "env var name => key in app-secret"
  type        = map(string)
  default     = {}
}
