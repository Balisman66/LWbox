/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  allowedDevOrigins: [
    'ais-dev-u2k3kjpemj7ohk7gby7wm7-727378145407.us-east1.run.app',
    'ais-pre-u2k3kjpemj7ohk7gby7wm7-727378145407.us-east1.run.app',
    '127.0.0.1',
    'localhost',
  ],
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
