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
        background: "#F8FAFC",
        surface: "#F8FAFC",
        "surface-dim": "#F1F5F9",
        "surface-bright": "#FFFFFF",
        "surface-container-lowest": "#FFFFFF",
        "surface-container-low": "#FFFFFF",
        "surface-container": "#F8FAFC",
        "surface-container-high": "#F1F5F9",
        "surface-container-highest": "#E5E7EB",
        "on-surface": "#111827",
        "on-surface-variant": "#64748B",
        outline: "#94A3B8",
        "outline-variant": "#E5E7EB",
        primary: "#42834B",
        "primary-container": "#E8F3E9",
        "on-primary": "#FFFFFF",
        "on-primary-container": "#285A30",
        secondary: "#42834B",
        "secondary-container": "#E8F3E9",
        "on-secondary": "#FFFFFF",
        "on-secondary-container": "#285A30",
        tertiary: "#B45309",
        "tertiary-container": "#FEF3C7",
        "on-tertiary": "#FFFFFF",
        "on-tertiary-container": "#92400E",
        error: "#DC2626",
        "error-container": "#FEE2E2",
        "on-error": "#FFFFFF",
        "on-error-container": "#991B1B",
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
