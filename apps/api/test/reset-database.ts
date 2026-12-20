import type { PrismaService } from '../src/database/prisma.service';

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE events CASCADE`;
}
