import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // DLS логотипінен: navy #213A7A, blue #2F62D9
        navy: { DEFAULT: "#213A7A", 50: "#EEF2FA", 100: "#D9E1F2", 700: "#1A2F63", 800: "#14244D", 900: "#0E1A38" },
        brand: {
          DEFAULT: "#2F62D9", 50: "#F0F5FF", 100: "#DEE8FD", 200: "#BFD2FB", 300: "#93B3F6",
          400: "#5F8BEB", 500: "#2F62D9", 600: "#2550BB", 700: "#1F4296", 800: "#1D3A7A", 900: "#1B3264",
        },
        ink: { DEFAULT: "#0F1B33", soft: "#475569", faint: "#94A3B8" },
        line: "#E5EAF3",
        canvas: "#F7F9FD",
      },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"], mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"] },
      borderRadius: { xl: "14px", "2xl": "18px" },
      boxShadow: {
        card: "0 1px 2px rgba(15,27,51,.04), 0 1px 1px rgba(15,27,51,.03)",
        lift: "0 10px 30px -12px rgba(33,58,122,.25)",
      },
      transitionTimingFunction: { out: "cubic-bezier(.22,1,.36,1)" },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { from: { backgroundPosition: "-200% 0" }, to: { backgroundPosition: "200% 0" } },
        pulseRing: { "0%": { boxShadow: "0 0 0 0 rgba(47,98,217,.35)" }, "100%": { boxShadow: "0 0 0 10px rgba(47,98,217,0)" } },
      },
      animation: {
        "fade-up": "fade-up .45s cubic-bezier(.22,1,.36,1) both",
        shimmer: "shimmer 1.6s linear infinite",
        "pulse-ring": "pulseRing 1.6s cubic-bezier(.22,1,.36,1) infinite",
      },
    },
  },
  plugins: [],
};
export default config;
