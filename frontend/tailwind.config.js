/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        sh: {
          bg: "#F7F7F3",
          surface: "#FFFFFF",
          nav: "#173C35",
          action: "#176B5B",
          "action-hover": "#125649",
          text: "#242927",
          muted: "#68736F",
          subtle: "#EEF1ED",
          border: "#DFE4E0",
          success: "#247653",
          warning: "#C66A28",
          critical: "#B64040",
          info: "#38678A",
          editor: "#202925",
          "dark-bg": "#161D1B",
          "dark-surface": "#202925",
          "dark-surface-2": "#27332E",
          "dark-text": "#E9EFEB",
          "dark-muted": "#A4B1AA",
          "dark-accent": "#65B69D",
          "dark-border": "#35433D",
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', '"Source Sans 3"', "-apple-system", "BlinkMacSystemFont", '"Segoe UI"', "sans-serif"],
        mono: ['"IBM Plex Mono"', '"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        btn: "6px",
        input: "6px",
        panel: "8px",
        dialog: "10px",
      },
    },
  },
  plugins: [],
};
