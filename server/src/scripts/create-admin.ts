import 'dotenv/config';
import { db } from '../db';
import { registrationInput } from '../controllers/auth.controller';
import { hashPassword } from '../services/passwords';

async function main() {
  const candidate = registrationInput.safeParse({
    name: process.env.ADMIN_BOOTSTRAP_NAME,
    email: process.env.ADMIN_BOOTSTRAP_EMAIL,
    password: process.env.ADMIN_BOOTSTRAP_PASSWORD,
  });
  if (!candidate.success) throw new Error('Set valid administrator bootstrap inputs');
  const { email, name, password } = candidate.data;
  const passwordHash = await hashPassword(password);

  await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { name, email, passwordHash, role: 'ADMIN' },
      select: { id: true },
    });
    await tx.auditLog.create({ data: { action: 'admin.bootstrapped', entityType: 'User', entityId: user.id } });
  });
  console.log('Administrator account created.');
}

main().catch((error: Error) => {
  console.error({ message: 'Administrator creation failed', errorType: error.name });
  process.exitCode = 1;
}).finally(() => db.$disconnect());
