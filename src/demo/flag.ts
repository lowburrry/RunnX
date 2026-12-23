/** True only in the separate demo build (npm run build:demo). The normal build has none of the sample data in it. */
export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
