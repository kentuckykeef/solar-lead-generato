import './globals.css'

export const metadata = {
  title: 'Solar Lead Generator',
  description: 'Generate solar installation cold call leads from Companies House data',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
