/*
 * Liveness, plus an honest word on the recording backend.
 *
 * The status is 200 whenever this process answers: Docker's healthcheck and the
 * MCP server's "is Sketchbook up" both read it that way, and the studio renders
 * without any backend. The body says what the backend has — each dependency
 * `ok`, `down` or `off` — so a self-hosted machine can tell "the app runs" from
 * "recording works" (before 2026-12-08 it said `{ status: 200 }` and nothing
 * else, docs/memory/deployment.md). `/api/recordings/health` stays the queue's
 * own check, and the one that boots the worker. Never an error message: the
 * route is public (docs/memory/security.md).
 */
export const dynamic = "force-dynamic";

type Check = "ok" | "down" | "off";

const PROBE_TIMEOUT_MS = 2000;

function withTimeout<T>( promise: Promise<T> ): Promise<T> {
  return Promise.race( [
    promise,
    new Promise<never>( (
      _, reject
    ) => setTimeout(
      () => reject( new Error( "timeout" ) ),
      PROBE_TIMEOUT_MS
    ) )
  ] );
}

async function probe(
  enabled: boolean, check: () => Promise<unknown>
): Promise<Check> {
  if ( !enabled ) {
    return "off";
  }

  try {
    await withTimeout( check() );

    return "ok";
  } catch {
    return "down";
  }
}

export async function GET() {
  const recording = process.env.BACKEND_RECORDING === "true";
  const notifications = process.env.NOTIFICATIONS === "true";
  const usesDatabase = recording || notifications;

  // Imported only when the backend is on, so a front-only server never loads
  // a database driver, a Redis client or the S3 SDK to answer a ping.
  const [
    database,
    redis,
    storage
  ] = await Promise.all( [
    probe(
      usesDatabase,
      async() => {
        const {
          prisma
        } = await import( "@/lib/connections/prisma" );

        return prisma.$queryRaw`SELECT 1`;
      }
    ),
    probe(
      recording,
      async() => {
        const {
          default: Redis
        } = await import( "@/lib/connections/redis" );

        return Redis.getInstance().ping();
      }
    ),
    probe(
      recording,
      // ensureBucket, not a bare HeadBucket: a fresh store has no bucket until
      // the first write makes it, and that is not "down".
      async() => {
        const {
          ensureBucket
        } = await import( "@/lib/connections/s3" );

        return ensureBucket();
      }
    )
  ] );

  const checks = {
    database,
    redis,
    storage
  };

  return Response.json( {
    status: 200,
    backend: {
      recording,
      notifications,
      ready: Object.values( checks ).every( ( check ) => check !== "down" ),
      ...checks
    }
  } );
}
