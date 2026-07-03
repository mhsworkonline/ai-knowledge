import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sidebar: "#1E1F2B",
        "sidebar-hover": "#2A2B3A",
        accent: {
          DEFAULT: "#0D9488",
          hover: "#0F766E",
          light: "#CCFBF1",
        },
        canvas: "#F8FAFC",
      },
    },
  },
  plugins: [],
};

export default config;
