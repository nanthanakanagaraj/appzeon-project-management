import "./globals.css";

export const metadata = {
  title: "APPZEON PM",
  description: "Project & team management platform",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
