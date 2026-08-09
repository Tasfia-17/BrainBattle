/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["ws"],
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
}
export default nextConfig
