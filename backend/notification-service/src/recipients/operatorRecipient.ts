import { config } from '../config/env';

export interface OperatorRecipient {
  name:  string;
  email: string;
}

// Operator is a fixed ops email from .env until a role is added to the DB.
// When you add an OPERATOR role to rental_auth.users, replace this with
// a DB query: SELECT email FROM rental_auth.users WHERE role = 'OPERATOR'
export function getOperatorRecipient(): OperatorRecipient | null {
  const email = config.email.operatorEmail;

  if (!email) {
    console.warn('[Recipients] OPERATOR_EMAIL not set in env — skipping operator notification');
    return null;
  }

  return { name: 'Operations Team', email };
}
