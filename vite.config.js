import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import aiHandler from './api/ai.js'

function aiDevMiddleware() {
  return {
    name: 'clearspend-ai-dev-middleware',
    configureServer(server) {
      server.middlewares.use('/api/ai', async (req, res) => {
        const chunks = []
        let bodySize = 0
        try {
          for await (const chunk of req) {
            bodySize += chunk.length
            if (bodySize > 32_768) {
              res.statusCode = 413
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ fallback: true, reason: 'request_too_large' }))
              return
            }
            chunks.push(chunk)
          }
          const bodyText = Buffer.concat(chunks).toString('utf8')
          req.body = bodyText ? JSON.parse(bodyText) : {}
        } catch {
          res.statusCode = 400
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ fallback: true, reason: 'invalid_json' }))
          return
        }
        const response = {
          status(statusCode) {
            res.statusCode = statusCode
            return this
          },
          setHeader(name, value) {
            res.setHeader(name, value)
            return this
          },
          json(value) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(value))
            return this
          },
        }
        await aiHandler(req, response)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), aiDevMiddleware()],
})
