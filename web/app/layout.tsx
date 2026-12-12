import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Festival Scavenger Hunt",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
