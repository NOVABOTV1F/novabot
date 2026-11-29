import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        background: "#0D0D0D",
        surface: "#161616",
        "surface-light": "#1E1E1E",
        primary: "#7B61FF",
        "primary-dark": "#5A45D6",
        accent: "#4FC3F7",
        "user-bubble": "#2A2A3A",
        "ai-bubble": "#1A1A24",
      },
    },
  },
  plugins: [],
};
export default config;
