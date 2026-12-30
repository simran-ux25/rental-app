import { getPool } from '../config/mysql';
import { RowDataPacket } from 'mysql2';

export interface UserRecipient {
  userId: string;
  name:   string;
  email:  string;
}

export async function getUserRecipient(userId: string): Promise<UserRecipient | null> {
  const [rows] = await getPool().execute<RowDataPacket[]>(
    'SELECT id, name, email FROM rental_auth.users WHERE id = ? ',
    [userId]
  );

  if (rows.length === 0) {
    console.warn(`[Recipients] No user found for userId: ${userId}`);
    return null;
  }

  const row = rows[0];
  return { userId: String(row.id), name: row.name, email: row.email };
}
