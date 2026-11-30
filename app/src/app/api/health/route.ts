export function GET(): Response {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  return Response.json({
    ok: true,
    versao: sha ? sha.slice(0, 7) : "dev",
    ambiente: process.env.VERCEL_ENV || "local",
  });
}
