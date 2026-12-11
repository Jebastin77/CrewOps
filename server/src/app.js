import express from 'express'
import routes from './routes/incidentRoutes.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'

const app = express()

app.use(express.json({ limit: '100kb' }))
app.get('/api/health', (_req, res) => res.json({ success: true, data: { status: 'ok' } }))
app.use('/api', routes)
app.use(notFound)
app.use(errorHandler)

export default app
