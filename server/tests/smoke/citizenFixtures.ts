/**
 * Test-data helper for client/scripts/citizen-e2e.mjs. ISOLATED DATA ONLY:
 * it forces MONGODB_DB_NAME=civictrack_smoke and CLOUDINARY_FOLDER=
 * civictrack-smoke, and refuses to run if the connection reports any other
 * database. The real `civictrack` database is never touched.
 *
 *   tsx tests/smoke/citizenFixtures.ts wipe
 *   tsx tests/smoke/citizenFixtures.ts seed <citizenEmail> <count>
 *   tsx tests/smoke/citizenFixtures.ts advance <complaintId>   (pending -> in_progress + assign + remark)
 *   tsx tests/smoke/citizenFixtures.ts reject <complaintId>
 *   tsx tests/smoke/citizenFixtures.ts image-exists <publicIdSuffix>
 *   tsx tests/smoke/citizenFixtures.ts create-admin <email> <password>
 *   tsx tests/smoke/citizenFixtures.ts create-citizen <email> <password> [name]
 *   tsx tests/smoke/citizenFixtures.ts force-resolve <complaintId>   (another admin closes it)
 */
process.env.MONGODB_DB_NAME = 'civictrack_smoke';
process.env.CLOUDINARY_FOLDER = 'civictrack-smoke';

const SMOKE_DB = 'civictrack_smoke';
const SMOKE_PREFIX = 'civictrack-smoke/';

const { default: mongoose } = await import('mongoose');
const { connectDatabase, disconnectDatabase } = await import('../../src/config/db.js');
const { getCloudinary } = await import('../../src/config/cloudinary.js');
const { User } = await import('../../src/models/User.js');
const { Complaint } = await import('../../src/models/Complaint.js');
const service = await import('../../src/services/complaint.service.js');

const [command, arg1, arg2, arg3] = process.argv.slice(2);

async function smokeAdmin() {
  const email = 'fixture-admin@example.test';
  const existing = await User.findOne({ email }).lean();
  const user =
    existing ??
    (await User.create({
      name: 'Fixture Admin',
      email,
      password: 'Fixture-pass-123',
      role: 'admin',
    }));
  return { id: user._id.toString(), name: user.name, email, role: 'admin' as const };
}

async function main() {
  await connectDatabase();
  if (mongoose.connection.name !== SMOKE_DB) {
    throw new Error(`Refusing to run against database "${mongoose.connection.name}"`);
  }

  switch (command) {
    case 'wipe': {
      await mongoose.connection.dropDatabase();
      const cloudinary = getCloudinary();
      if (cloudinary) await cloudinary.api.delete_resources_by_prefix(SMOKE_PREFIX);
      console.log(`[fixtures] wiped database ${SMOKE_DB} and Cloudinary prefix ${SMOKE_PREFIX}`);
      break;
    }
    case 'create-admin': {
      // An admin that exists only in the smoke database (never the real seeded admin).
      await User.create({ name: 'Priya Admin', email: arg1, password: arg2, role: 'admin' });
      console.log(`[fixtures] created admin ${arg1}`);
      break;
    }
    case 'force-resolve': {
      // Simulates another admin acting "behind the back" of the browser under test.
      const admin = await smokeAdmin();
      const current = await Complaint.findOne({ complaintId: arg1 }).select('status').lean();
      if (current?.status === 'pending') {
        await service.updateStatus(admin, arg1!, { status: 'in_progress' });
      }
      await service.updateStatus(admin, arg1!, {
        status: 'resolved',
        remarks: 'Closed by another admin.',
      });
      console.log(`[fixtures] force-resolved ${arg1}`);
      break;
    }
    case 'create-citizen': {
      // arg1 = email, arg2 = password. Bypasses the sign-up rate limiter so
      // repeated test runs don't exhaust it; the UI flow is tested separately.
      await User.create({
        name: arg3 ?? 'Bilal E2E',
        email: arg1,
        password: arg2,
        role: 'citizen',
      });
      console.log(`[fixtures] created citizen ${arg1}`);
      break;
    }
    case 'seed': {
      const citizen = await User.findOne({ email: arg1?.toLowerCase() }).lean();
      if (!citizen || citizen.role !== 'citizen') throw new Error('citizen not found');
      const count = Number(arg2 ?? 0);
      const categories = [
        'garbage',
        'streetlight',
        'drainage',
        'road_damage',
        'water_leakage',
      ] as const;
      for (let i = 0; i < count; i++) {
        await service.createComplaint(
          { id: citizen._id.toString(), name: citizen.name, email: citizen.email, role: 'citizen' },
          {
            title: `Seeded test complaint ${String(i + 1).padStart(2, '0')}`,
            description: 'Seeded by the citizen e2e fixtures to exercise pagination and filters.',
            category: categories[i % categories.length]!,
            address: `${i + 1} Fixture Lane, Test Ward`,
          },
        );
      }
      console.log(`[fixtures] seeded ${count} complaints`);
      break;
    }
    case 'advance': {
      const admin = await smokeAdmin();
      await service.updateStatus(admin, arg1!, {
        status: 'in_progress',
        remarks: 'Crew scheduled to inspect the site this week.',
      });
      await service.assignDepartment(admin, arg1!, 'roads_infrastructure');
      console.log(`[fixtures] advanced ${arg1}`);
      break;
    }
    case 'reject': {
      const admin = await smokeAdmin();
      await service.updateStatus(admin, arg1!, {
        status: 'rejected',
        remarks: 'Duplicate of an existing report for the same location.',
      });
      console.log(`[fixtures] rejected ${arg1}`);
      break;
    }
    case 'image-exists': {
      const cloudinary = getCloudinary();
      try {
        await cloudinary!.api.resource(`${SMOKE_PREFIX}complaints/${arg1}`);
        console.log('[fixtures] image-exists yes');
      } catch {
        console.log('[fixtures] image-exists no');
      }
      break;
    }
    case 'count': {
      console.log(`[fixtures] complaints ${await Complaint.countDocuments()}`);
      break;
    }
    default:
      throw new Error(`unknown command ${command}`);
  }
}

main()
  .catch((err: unknown) => {
    console.error('[fixtures] failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDatabase().catch(() => undefined));
