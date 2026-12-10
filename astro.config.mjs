import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [],
  vite: {
    resolve: {
      alias: {
        "@": "/src",
      },
    },
  },
});
