import mongoose from 'mongoose'
import { HttpError } from '../services/incidentService.js'

export function notFound(_req, res) {
  res.status(404).json({ success: false, error: { message: 'Endpoint not found' } })
}

export function errorHandler(error, _req, res, _next) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({
      success: false,
      error: { message: error.message, ...(error.details ? { details: error.details } : {}) },
    })
  }
  if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
    return res.status(400).json({ success: false, error: { message: error.message } })
  }
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ success: false, error: { message: 'Invalid JSON body' } })
  }
  console.error(error)
  return res.status(500).json({ success: false, error: { message: 'Internal server error' } })
}
