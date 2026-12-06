import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { watch: { ignored: ["**/.foundry/**", "**/dist-preview/**", "**/samples/**", "**/generated_tasks/**", "**/evidence/**"] } },
});
