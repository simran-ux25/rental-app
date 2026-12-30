import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

export const pool = mysql.createPool({
  host:             process.env.DB_HOST!,       // ← add !
  port:             Number(process.env.DB_PORT) || 3306,
  user:             process.env.DB_USER!,       // ← add !
  password:         process.env.DB_PASSWORD!,   // ← add !
  database:         process.env.DB_NAME!,   // ← add !
  waitForConnections: true,
  connectionLimit:  10,
});