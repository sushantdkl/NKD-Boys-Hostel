/** @type {import('next').NextConfig} */
const nextConfig = {
  /* `next dev` and `next build` both write to `.next` by default, so running a
     build while a dev server is up rewrites the very chunks that server is
     still handing out. The page then loads its HTML but its stylesheet and JS
     404, which renders as raw unstyled markup — and sub-routes can start
     returning 404 from a half-rewritten route manifest.

     Giving development its own directory makes the two independent: a build
     can run at any time without disturbing a running dev server, and neither
     needs a manual `.next` wipe to recover. */
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
};

export default nextConfig;
