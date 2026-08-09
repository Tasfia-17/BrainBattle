import { NextResponse } from 'next/server'

/**
 * /api/portal-token
 *
 * BrainBattle uses Portal in anonymous mode — players don't sign in, so
 * no JWT token endpoint is needed. The Portal client is initialized with
 * only the publishable key (pk_...) and Portal mints a stable anonymous
 * credential for each browser session automatically.
 *
 * This endpoint is a placeholder. If you later want identified users
 * (e.g. persistent scores, private rooms), implement JWT minting here:
 *
 *   import { SignJWT } from 'jose'
 *   const token = await new SignJWT({ sub: userId, name: userName })
 *     .setProtectedHeader({ alg: 'HS256' })
 *     .setExpirationTime('1h')
 *     .sign(secret)
 *   return NextResponse.json({ token })
 *
 * Then pass token={fetchPortalToken} to <PortalProvider> in
 * components/ui/PortalProviderWrapper.tsx.
 */
export async function GET() {
  return NextResponse.json(
    { error: 'BrainBattle uses anonymous mode — no token endpoint needed.' },
    { status: 404 }
  )
}
