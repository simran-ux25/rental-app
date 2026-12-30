# Local Kubernetes deployment (kind + Terraform)

Needs Docker Desktop, kind, kubectl and Terraform 1.8+. Ports 80 and 443 must be free.

1. Copy `terraform.tfvars.example` to `terraform.tfvars` and fill it in.
2. Run `powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1`.
3. Check with `kubectl get pods -n vehicle-rental`. The gateway is at http://localhost.
4. Grafana: `kubectl port-forward -n monitoring svc/grafana 3000:80`.

**Databases:** `schema.sql` runs only when MySQL's volume is empty. For an existing volume, apply it by hand
(`kubectl exec -i -n vehicle-rental mysql-0 -- sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD"' < schema.sql`); it will not alter existing tables.

**After code changes:** rerun the script, then `kubectl rollout restart deployment -n vehicle-rental`.

This is a single-node development setup: MySQL, Redis and Kafka have one replica each, Kafka data is not persisted and there are no backups.
