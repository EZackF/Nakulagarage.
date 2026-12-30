// Vercel Serverless Function handler
// NOTE: dibundle oleh esbuild (lihat package.json build) ke dist/api.mjs
import { app, installStorefrontNotFound } from '../app.ts';

installStorefrontNotFound();

export default app;
