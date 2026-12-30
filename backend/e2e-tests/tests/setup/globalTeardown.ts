import dotenv from "dotenv";
import mysql from "mysql2/promise";

dotenv.config({ path: ".env.test" });

export default async function globalTeardown(): Promise<void> {
  console.log("\n🧹 [Global Teardown] Cleaning up test data...\n");

  const authPool = mysql.createPool({
    host:            process.env.AUTH_DB_HOST     || "127.0.0.1",
    port:            Number(process.env.AUTH_DB_PORT) || 3306,
    database:        process.env.AUTH_DB_NAME     || "rental_auth",
    user:            process.env.AUTH_DB_USER     || "root",
    password:        process.env.AUTH_DB_PASSWORD || "",
    connectionLimit: 2,
  });

  try {
    const [result] = await authPool.execute<mysql.ResultSetHeader>(
      `DELETE FROM users WHERE email LIKE '%@e2e.dev'`
    );
    console.log(`  🗑️  Removed ${result.affectedRows} test user(s) from rental_auth`);
  } catch (err: any) {
    console.warn(`  ⚠️  Teardown warning: ${err.message}`);
  } finally {
    await authPool.end();
  }

  console.log("\n✅ [Global Teardown] Done.\n");
}