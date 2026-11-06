import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/modules/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#0a122a",
        surface: "#0a122a",
        "surface-dim": "#0a122a",
        "surface-bright": "#313852",
        "surface-container-lowest": "#050d25",
        "surface-container-low": "#131a33",
        "surface-container": "#171e37",
        "surface-container-high": "#212942",
        "surface-container-highest": "#2c344d",
        "on-surface": "#dbe1ff",
        "on-surface-variant": "#c3c6d4",
        outline: "#8d909d",
        "outline-variant": "#434652",
        primary: "#b0c6ff",
        "primary-container": "#0d47a1",
        "on-primary": "#002d6f",
        "on-primary-container": "#a1bbff",
        secondary: "#4edea3",
        "secondary-container": "#00a572",
        "on-secondary": "#003824",
        "on-secondary-container": "#00311f",
        tertiary: "#ffb68b",
        "tertiary-container": "#7c3800",
        "on-tertiary": "#522300",
        "on-tertiary-container": "#ffa771",
        error: "#ffb4ab",
        "error-container": "#93000a",
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
