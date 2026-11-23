// Debug script to output stored password hash for a given email
import { all, get, run, transaction } from '@/lib/db';

(async () => {
  const email = "admin@gmail.com"; // adjust if needed
  const user = await get("SELECT email, password FROM users WHERE lower(email) = ?", email);
  if (user) {
    console.log("Email:", user.email);
    console.log("Password hash:", user.password);
  } else {
    console.log("User not found for", email);
  }
})();
