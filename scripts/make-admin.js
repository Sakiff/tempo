import { emailAddress } from '../src/accounts/index.js';
import { createMongoClient } from '../src/db.js';

const email = emailAddress.safeParse(process.argv[2]);
if (!email.success) {
  console.error('Usage: npm run admin:grant -- email@example.com');
  process.exitCode = 1;
} else {
  const mongo = createMongoClient();
  try {
    const result = await mongo.db().collection('users').updateOne(
      { email: email.data },
      { $set: { role: 'admin' } },
    );

    if (result.matchedCount === 0) {
      console.error('Register this email before granting the admin role.');
      process.exitCode = 1;
    } else {
      console.log(`Admin role granted to ${email.data}`);
    }
  } catch (error) {
    console.error(`Could not grant the admin role: ${error.name}`);
    process.exitCode = 1;
  } finally {
    await mongo.close();
  }
}
