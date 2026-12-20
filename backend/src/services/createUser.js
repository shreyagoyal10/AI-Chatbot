require("dotenv").config();

const pool = require("./db");
const { registerUser } = require("./authService");

async function main() {
  const [, , userId, password, ...nameParts] = process.argv;
  const name = nameParts.join(" ").trim();

  if (!userId || !password) {
    console.error("Usage: npm run create-user -- <userId> <password> [name]");
    process.exitCode = 1;
    return;
  }

  try {
    const { user } = await registerUser({ userId, name, password });
    console.log(`User created: ${user.userId} (${user.name})`);
  } catch (error) {
    console.error("Failed to create user:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
