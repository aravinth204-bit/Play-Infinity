import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      // Runs the Vercel functions in api/ during local development
      name: 'local-api',
      configureServer(server) {
        for (const name of ['search', 'suggest', 'mix']) {
          server.middlewares.use(`/api/${name}`, async (req, res) => {
            const { default: handler } = await import(`./api/${name}.js`)
            req.query = Object.fromEntries(new URL(req.url, 'http://localhost').searchParams)
            res.status = (code) => { res.statusCode = code; return res }
            res.json = (data) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)) }
            await handler(req, res)
          })
        }
      }
    }
  ],
})
