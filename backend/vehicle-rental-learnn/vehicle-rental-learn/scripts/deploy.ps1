# Creates the kind cluster, builds and loads the 9 images, then applies Terraform.
$ErrorActionPreference = "Stop"
$tf = Split-Path $PSScriptRoot -Parent
$backend = Resolve-Path (Join-Path $tf "..\..")
function Check { if ($LASTEXITCODE -ne 0) { throw "Previous command failed" } }

if (-not (Test-Path "$tf\terraform.tfvars")) { throw "Copy terraform.tfvars.example to terraform.tfvars and fill it in" }
if (-not ((kind get clusters) -contains "vehicle-rental-app")) { kind create cluster --config "$PSScriptRoot\kind-config.yaml"; Check }

foreach ($s in "gateway","user","inventory","search","booking","operator","location","analytics","notification") {
  docker build -f "$backend\$s-service\dockerfile" -t "$s-service:latest" "$backend\$s-service"; Check
  kind load docker-image "$s-service:latest" --name vehicle-rental-app; Check
}

terraform "-chdir=$tf" init; Check
terraform "-chdir=$tf" apply; Check
