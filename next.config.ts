import type { NextConfig } from "next";

// Every page reads the session cookie and live data, so the app renders on
// request; Cache Components is left off to keep that model simple.
const nextConfig: NextConfig = {};

export default nextConfig;
