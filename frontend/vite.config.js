import { defineConfig } from "vite";

// index.html: giao diện Sprint 2 (src/js/main.js – Hưng/Lâm)
// sprint-1-demo.html: bản tích hợp Sprint 1 (src/sprint1.js – Hoàng), giữ để đối chiếu
export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        sprintDemo: "sprint-1-demo.html",
        connectionCheck: "connection-check.html",
      },
    },
  },
});
