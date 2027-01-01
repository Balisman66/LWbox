/** @type {import('next').NextConfig} */
const nextConfig = {
  output: process.env.NEXT_EXPORT === '1' ? 'export' : 'standalone',
  allowedDevOrigins: [
    'ais-dev-5dma645h3vakzdv3wuxczn-71569585493.us-west1.run.app',
    'ais-pre-5dma645h3vakzdv3wuxczn-71569585493.us-west1.run.app',
    'ais-dev-ml2jukwsrydjiyngr2bkeg-618313858021.us-west1.run.app',
    'ais-pre-ml2jukwsrydjiyngr2bkeg-618313858021.us-west1.run.app',
    'ais-dev-uppqkhkhoymhekbv5xstn5-157520734398.us-west2.run.app',
    'ais-pre-uppqkhkhoymhekbv5xstn5-157520734398.us-west2.run.app',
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
